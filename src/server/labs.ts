import "server-only";
import { emitEvent } from "./outbox";
import { db } from "./db";
import { ApiError, strArray } from "./http";
import { audit, notify } from "./audit";
import type { CurrentUser } from "./auth";
import { assertCanAccessPatient } from "./auth";
import { refundOnCancel } from "./payments";
import { byLoinc, STANDARD_CODES } from "@/lib/migration/codes";
import { addMinutes, clinicLocalToUtc, clinicToday, dayOfWeek } from "@/lib/time";
import {
  canTransition, flagResult, homeEligible, labOrderNumber, matchToCatalog, orderTotal, patientCanCancel,
  LAB_STATUS_LABEL, type LabMode, type LabStatus,
} from "@/lib/labs";

const isUniqueViolation = (e: unknown) =>
  typeof e === "object" && e !== null && "code" in e && (e as { code: string }).code === "P2002";

// ── who may see / act on an order ─────────────────────────────

export interface LabStaffCtx { userId: string; staffId: string; labId: string; kind: "technician" | "collector" | "manager" }

export async function requireLabStaff(user: CurrentUser): Promise<LabStaffCtx> {
  if (user.role !== "lab") throw new ApiError(403, "Lab staff only");
  const s = await db.labStaff.findUnique({ where: { userId: user.id } });
  if (!s || !s.active) throw new ApiError(403, "No active lab staff profile");
  return { userId: user.id, staffId: s.id, labId: s.labId, kind: s.kind as LabStaffCtx["kind"] };
}

type OrderRow = NonNullable<Awaited<ReturnType<typeof loadOrder>>>;

async function loadOrder(id: string) {
  return db.labOrder.findUnique({
    where: { id },
    include: {
      items: { include: { test: true } },
      events: { orderBy: { createdAt: "asc" } },
      lab: { include: { labSettings: true } },
      collector: { include: { user: { select: { name: true } } } },
      patient: { include: { user: { select: { id: true, name: true, phone: true } } } },
      doctor: { include: { user: { select: { id: true, name: true } } } },
    },
  });
}

/**
 * Patients see their own orders, doctors see orders for patients they care for, lab technicians and
 * managers see their lab's booked orders, collectors see only the visits assigned to them.
 * Admins are kept out of clinical data, as elsewhere in the platform.
 */
export async function assertCanSeeOrder(user: CurrentUser, order: OrderRow): Promise<LabStaffCtx | null> {
  if (user.role === "patient") {
    if (order.patientId !== user.patientId) throw new ApiError(403, "Not your order");
    return null;
  }
  if (user.role === "doctor") {
    if (order.doctorId !== user.doctorId) await assertCanAccessPatient(user, order.patientId);
    return null;
  }
  if (user.role === "lab") {
    const staff = await requireLabStaff(user);
    if (order.labId !== staff.labId || order.status === "requested") throw new ApiError(403, "Not this lab's order");
    if (staff.kind === "collector" && order.collectorId !== staff.staffId) throw new ApiError(403, "Not your visit");
    return staff;
  }
  throw new ApiError(403, "No access to lab orders");
}

/** The view each role gets. Lab staff never see the patient's wider record, only what the visit needs. */
export function presentOrder(order: OrderRow, viewer: "patient" | "doctor" | "lab") {
  const base = {
    id: order.id,
    number: order.number,
    status: order.status as LabStatus,
    statusLabel: LAB_STATUS_LABEL[order.status as LabStatus],
    mode: order.mode as LabMode | null,
    clinicalNotes: viewer === "patient" ? null : order.clinicalNotes,
    patientName: order.patient.user.name,
    doctorName: order.doctor?.user.name ?? null,
    lab: order.lab ? { id: order.lab.id, name: order.lab.name, nameAr: order.lab.nameAr, address: order.lab.labSettings?.address ?? null, phone: order.lab.labSettings?.phone ?? null } : null,
    visitStart: order.visitStart, visitEnd: order.visitEnd,
    collectorName: order.collector?.user.name ?? null,
    area: order.area,
    address: order.address, addressNotes: order.addressNotes, contactPhone: order.contactPhone,
    homeVisitFeeEgp: order.homeVisitFeeEgp, testsTotalEgp: order.testsTotalEgp, totalEgp: order.totalEgp,
    bookedAt: order.bookedAt, collectedAt: order.collectedAt, resultedAt: order.resultedAt,
    cancelledAt: order.cancelledAt, cancelReason: order.cancelReason, createdAt: order.createdAt,
    items: order.items.map((i) => ({
      id: i.id, requestedCode: i.requestedCode, name: i.test?.name ?? i.requestedName, nameAr: i.test?.nameAr ?? null,
      priceEgp: i.priceEgp, sampleType: i.test?.sampleType ?? null, fastingHours: i.test?.fastingHours ?? null,
      value: i.value, valueText: i.valueText, unit: i.unit ?? i.test?.unit ?? null,
      refLow: i.refLow ?? i.test?.refLow ?? null, refHigh: i.refHigh ?? i.test?.refHigh ?? null, flag: i.flag,
    })),
    events: order.events.map((e) => ({ status: e.status, note: e.note, at: e.createdAt })),
  };
  if (viewer === "lab") {
    // the visit needs the address and phone; age and sex help the technician read results
    return { ...base, patientPhone: order.contactPhone ?? order.patient.user.phone, patientSex: order.patient.gender, patientDob: order.patient.dateOfBirth };
  }
  return base;
}

// ── catalog and home-visit slots ──────────────────────────────

export async function listLabs(opts: { area?: string; home?: boolean } = {}) {
  const labs = await db.hospital.findMany({
    where: { type: "lab", status: "active" }, // T-041: only labs that finished onboarding take bookings
    include: { labSettings: true, labTests: { where: { active: true }, orderBy: { name: "asc" } } },
    orderBy: { name: "asc" },
  });
  return labs
    .map((l) => {
      const areas = strArray(l.labSettings?.areas);
      return {
        id: l.id, name: l.name, nameAr: l.nameAr, city: l.city,
        address: l.labSettings?.address ?? null, phone: l.labSettings?.phone ?? null,
        homeVisits: !!l.labSettings?.homeVisits, homeVisitFeeEgp: l.labSettings?.homeVisitFeeEgp ?? 0, areas,
        tests: l.labTests.map((t) => ({ id: t.id, code: t.code, loinc: t.loinc, name: t.name, nameAr: t.nameAr, sampleType: t.sampleType, fastingHours: t.fastingHours, priceEgp: t.priceEgp, turnaroundHours: t.turnaroundHours, homeCollection: t.homeCollection, unit: t.unit, refLow: t.refLow, refHigh: t.refHigh })),
      };
    })
    .filter((l) => (opts.home ? l.homeVisits : true))
    .filter((l) => (opts.area ? l.areas.some((a) => a === opts.area) : true));
}

export interface HomeSlot { time: string; startsAt: string; endsAt: string; free: number; available: boolean }

export async function getHomeSlots(labId: string, date: string): Promise<HomeSlot[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new ApiError(400, "Invalid date");
  const s = await db.labSettings.findUnique({ where: { labId } });
  if (!s || !s.homeVisits) return [];
  const workDays = (Array.isArray(s.workDays) ? s.workDays : []) as number[];
  if (!workDays.includes(dayOfWeek(date))) return [];
  const dayStart = clinicLocalToUtc(date, "00:00");
  const booked = await db.labOrder.findMany({
    where: { labId, mode: "home", status: { notIn: ["cancelled", "requested"] }, visitStart: { gte: dayStart, lt: new Date(dayStart.getTime() + 86400_000) } },
    select: { visitStart: true },
  });
  const count = new Map<number, number>();
  for (const b of booked) if (b.visitStart) count.set(b.visitStart.getTime(), (count.get(b.visitStart.getTime()) ?? 0) + 1);
  const now = Date.now();
  const slots: HomeSlot[] = [];
  for (let t = s.dayStart; addMinutes(t, s.slotMinutes) <= s.dayEnd; t = addMinutes(t, s.slotMinutes)) {
    const start = clinicLocalToUtc(date, t);
    const end = clinicLocalToUtc(date, addMinutes(t, s.slotMinutes));
    const free = Math.max(0, s.visitsPerSlot - (count.get(start.getTime()) ?? 0));
    // a collector needs at least two hours' notice
    slots.push({ time: t, startsAt: start.toISOString(), endsAt: end.toISOString(), free, available: free > 0 && start.getTime() > now + 2 * 3600_000 });
  }
  return slots;
}

// ── lifecycle ─────────────────────────────────────────────────

async function nextNumber(): Promise<string> {
  const n = await db.labOrder.count();
  return labOrderNumber(n + 1);
}

async function logEvent(orderId: string, status: string, byUserId: string | null, note?: string) {
  await db.labOrderEvent.create({ data: { orderId, status, byUserId, note } });
  await announce(orderId, status);
}

/** T-106: tells the lab's systems that an order moved (order number and status only). */
async function announce(orderId: string, status: string) {
  const o = await db.labOrder.findUnique({ where: { id: orderId }, select: { labId: true, number: true, mode: true } });
  if (o?.labId) await emitEvent(o.labId, "lab_order.updated", { number: o.number, status, mode: o.mode });
}

export interface RequestedTest { code: string; name?: string }

/** Resolves requested tests (platform code, LOINC or free text) to a name for display. */
export function describeRequested(t: RequestedTest): { code: string; name: string; loinc: string | null } {
  const std = byLoinc(t.code) ?? STANDARD_CODES.find((c) => c.platformCode === t.code);
  return { code: t.code, name: t.name ?? std?.label ?? t.code, loinc: std?.loinc ?? null };
}

/** A doctor orders tests for a patient they care for, or a patient asks for tests themselves. */
export async function createLabOrder(user: CurrentUser, input: { patientId?: string; tests: RequestedTest[]; appointmentId?: string; clinicalNotes?: string }) {
  if (!input.tests.length) throw new ApiError(400, "Pick at least one test");
  let patientId: string;
  let doctorId: string | null = null;
  if (user.role === "doctor") {
    if (!input.patientId) throw new ApiError(400, "patientId is required");
    await assertCanAccessPatient(user, input.patientId);
    patientId = input.patientId;
    doctorId = user.doctorId;
  } else if (user.role === "patient" && user.patientId) {
    patientId = user.patientId;
  } else throw new ApiError(403, "Only doctors and patients can request tests");

  const items = input.tests.map(describeRequested);
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const order = await db.labOrder.create({
        data: {
          number: await nextNumber(),
          patientId, doctorId, appointmentId: input.appointmentId, clinicalNotes: input.clinicalNotes, createdById: user.id,
          items: { create: items.map((i) => ({ requestedCode: i.loinc ?? i.code, requestedName: i.name })) },
          events: { create: { status: "requested", byUserId: user.id } },
        },
        include: { patient: { include: { user: { select: { id: true } } } } },
      });
      await audit(user.id, "CREATE", "lab_orders", order.id, `${items.length} test(s)`);
      if (doctorId) await notify(order.patient.user.id, "طلب تحاليل جديد", `الدكتور طلب ${items.length} تحليل. اختار المعمل وطريقة سحب العينة (في المعمل أو زيارة منزلية).`, "result");
      return order;
    } catch (e) {
      if (!isUniqueViolation(e)) throw e; // order number taken by a parallel request: try the next one
    }
  }
  throw new ApiError(503, "Could not create the order, please try again");
}

export interface BookInput {
  labId: string;
  mode: LabMode;
  date?: string; // home only, clinic-local
  time?: string;
  address?: string;
  area?: string;
  addressNotes?: string;
  contactPhone?: string;
  addressConsent?: boolean;
}

/** The patient picks a lab and either goes there or books a home sample visit. */
export async function bookLabOrder(user: CurrentUser, orderId: string, b: BookInput) {
  const order = await loadOrder(orderId);
  if (!order) throw new ApiError(404, "Order not found");
  if (user.role !== "patient" || order.patientId !== user.patientId) throw new ApiError(403, "Only the patient can book their tests");
  if (order.status !== "requested") throw new ApiError(409, "This order is already booked");

  const lab = await db.hospital.findFirst({ where: { id: b.labId, type: "lab", status: "active" }, include: { labSettings: true, labTests: true } });
  if (!lab) throw new ApiError(404, "Lab not found");
  const { matched, missing } = matchToCatalog(order.items.map((i) => ({ code: i.requestedCode })), lab.labTests);
  if (missing.length) throw new ApiError(422, "This lab does not do every test in the order", { missing });

  let visitStart: Date | null = null;
  let visitEnd: Date | null = null;
  let fee = 0;
  if (b.mode === "home") {
    const s = lab.labSettings;
    if (!s?.homeVisits) throw new ApiError(422, "This lab does not offer home visits");
    if (!homeEligible(matched.map((m) => m.test))) throw new ApiError(422, "Some tests must be done at the lab");
    if (!b.address || b.address.trim().length < 8) throw new ApiError(400, "Write the full address for the visit");
    const areas = strArray(s.areas);
    if (areas.length && (!b.area || !areas.includes(b.area))) throw new ApiError(422, "The lab does not cover this area", { areas });
    if (!b.addressConsent) throw new ApiError(400, "Agree to share your address and phone with the lab");
    if (!b.date || !b.time) throw new ApiError(400, "Pick a day and time for the visit");
    if (b.date < clinicToday()) throw new ApiError(400, "Pick a future day");
    const slot = (await getHomeSlots(lab.id, b.date)).find((x) => x.time === b.time);
    if (!slot) throw new ApiError(400, "The lab has no home visits at this time");
    if (!slot.available) throw new ApiError(409, "This visit time is full, pick another");
    visitStart = new Date(slot.startsAt);
    visitEnd = new Date(slot.endsAt);
    fee = s.homeVisitFeeEgp;
  }
  const totals = orderTotal(matched.map((m) => m.test.priceEgp), b.mode, fee);

  // Each slot has a fixed number of collector seats; the unique slotKey stops two bookings taking the same seat.
  const seats = b.mode === "home" ? lab.labSettings!.visitsPerSlot : 1;
  for (let seat = 1; seat <= seats; seat++) {
    try {
      await db.$transaction(async (tx) => {
        for (const m of matched) {
          const item = order.items.find((i) => i.requestedCode === m.requestedCode)!;
          await tx.labOrderItem.update({ where: { id: item.id }, data: { testId: m.test.id, priceEgp: m.test.priceEgp } });
        }
        await tx.labOrder.update({
          where: { id: order.id, status: "requested" },
          data: {
            labId: lab.id, mode: b.mode, status: "booked", bookedAt: new Date(),
            visitStart, visitEnd,
            slotKey: b.mode === "home" ? `${lab.id}|${visitStart!.toISOString()}|${seat}` : null,
            address: b.mode === "home" ? b.address!.trim() : null,
            area: b.mode === "home" ? b.area ?? null : null,
            addressNotes: b.mode === "home" ? b.addressNotes ?? null : null,
            contactPhone: b.contactPhone ?? null,
            addressConsent: b.mode === "home" ? true : false,
            homeVisitFeeEgp: totals.fee, testsTotalEgp: totals.tests, totalEgp: totals.total,
          },
        });
        await tx.labOrderEvent.create({ data: { orderId: order.id, status: "booked", byUserId: user.id, note: b.mode === "home" ? "home visit" : "at the lab" } });
      });
      await audit(user.id, "BOOK", "lab_orders", order.id, `${lab.name} · ${b.mode}`);
      await announce(order.id, "booked");
      const staff = await db.labStaff.findMany({ where: { labId: lab.id, active: true, kind: { in: ["manager", "technician"] } }, select: { userId: true } });
      for (const st of staff) await notify(st.userId, b.mode === "home" ? "زيارة منزلية جديدة" : "حجز تحاليل جديد", `${order.number}`, "appointment");
      return (await loadOrder(order.id))!;
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
      if (seat === seats) throw new ApiError(409, "This visit time is full, pick another");
    }
  }
  throw new ApiError(409, "This visit time is full, pick another");
}

export async function assignCollector(user: CurrentUser, orderId: string, collectorId: string) {
  const order = await loadOrder(orderId);
  if (!order) throw new ApiError(404, "Order not found");
  const staff = await assertCanSeeOrder(user, order);
  if (!staff || staff.kind === "collector") throw new ApiError(403, "Only the lab desk can assign collectors");
  if (order.mode !== "home" || !canTransition("home", order.status as LabStatus, "collector_assigned")) {
    throw new ApiError(409, "A collector can only be assigned to a booked home visit");
  }
  const collector = await db.labStaff.findFirst({ where: { id: collectorId, labId: staff.labId, kind: "collector", active: true }, include: { user: true } });
  if (!collector) throw new ApiError(404, "Collector not found in this lab");
  await db.labOrder.update({ where: { id: order.id }, data: { collectorId: collector.id, status: "collector_assigned" } });
  await logEvent(order.id, "collector_assigned", user.id, collector.user.name);
  await audit(user.id, "ASSIGN", "lab_orders", order.id, collector.user.name);
  await notify(collector.userId, "زيارة منزلية متحددة لك", order.number, "appointment");
  await notify(order.patient.user.id, "تم تحديد المندوب", `${collector.user.name} هيجي يسحب العينة في الميعاد المحدد.`, "appointment");
  return (await loadOrder(order.id))!;
}

const STAFF_MOVES: Record<LabStaffCtx["kind"], LabStatus[]> = {
  collector: ["on_the_way", "sample_collected"],
  technician: ["sample_collected", "processing"],
  manager: ["on_the_way", "sample_collected", "processing"],
};

/** Lab staff move an order forward. Results have their own call (enterResults). */
export async function advanceLabOrder(user: CurrentUser, orderId: string, to: LabStatus, note?: string) {
  const order = await loadOrder(orderId);
  if (!order) throw new ApiError(404, "Order not found");
  const staff = await assertCanSeeOrder(user, order);
  if (!staff) throw new ApiError(403, "Lab staff only");
  if (!STAFF_MOVES[staff.kind].includes(to)) throw new ApiError(403, `A ${staff.kind} cannot set ${to}`);
  if (!canTransition(order.mode as LabMode, order.status as LabStatus, to)) throw new ApiError(409, `Cannot go from ${order.status} to ${to}`);
  await db.labOrder.update({
    where: { id: order.id, status: order.status },
    data: { status: to, ...(to === "sample_collected" ? { collectedAt: new Date() } : {}) },
  });
  await logEvent(order.id, to, user.id, note);
  await audit(user.id, "STATUS", "lab_orders", order.id, to);
  const msg: Partial<Record<LabStatus, string>> = {
    on_the_way: "المندوب في الطريق ليك دلوقتي.",
    sample_collected: "تم سحب العينة. هنبلغك أول ما النتيجة تجهز.",
    processing: "العينة في المعمل وجاري التحليل.",
  };
  if (msg[to]) await notify(order.patient.user.id, LAB_STATUS_LABEL[to].ar, `${order.number}: ${msg[to]}`, "result");
  return (await loadOrder(order.id))!;
}

export interface ResultInput { itemId: string; value?: number; valueText?: string; unit?: string }

/**
 * The lab enters results. Numeric results are flagged against the lab's range and saved as verified
 * Observations (LOINC-coded) so they show in the patient's history, charts and the doctor's brief.
 */
export async function enterResults(user: CurrentUser, orderId: string, results: ResultInput[]) {
  const order = await loadOrder(orderId);
  if (!order) throw new ApiError(404, "Order not found");
  const staff = await assertCanSeeOrder(user, order);
  if (!staff || staff.kind === "collector") throw new ApiError(403, "Only lab technicians can enter results");
  if (!canTransition(order.mode as LabMode, order.status as LabStatus, "resulted")) throw new ApiError(409, "Results can be entered once the sample is processing");
  const byId = new Map(order.items.map((i) => [i.id, i]));
  for (const r of results) if (!byId.has(r.itemId)) throw new ApiError(400, "Unknown test in results");
  const missing = order.items.filter((i) => !results.some((r) => r.itemId === i.id && (r.value != null || r.valueText)));
  if (missing.length) throw new ApiError(400, "Enter a result for every test", { missing: missing.map((m) => m.test?.name ?? m.requestedName) });

  const takenAt = order.collectedAt ?? new Date();
  const flags: { name: string; flag: string }[] = [];
  await db.$transaction(async (tx) => {
    for (const r of results) {
      const item = byId.get(r.itemId)!;
      const t = item.test;
      const flag = r.value != null ? flagResult(r.value, t?.refLow, t?.refHigh) : null;
      let observationId: string | null = null;
      if (r.value != null) {
        const std = t?.loinc ? byLoinc(t.loinc) : undefined;
        const obs = await tx.observation.create({
          data: {
            patientId: order.patientId, code: std?.platformCode ?? (t?.code ?? item.requestedCode).toLowerCase(),
            label: t?.name ?? item.requestedName, value: r.value, unit: r.unit ?? t?.unit ?? std?.unit ?? null,
            source: "lab", verified: true, verifiedBy: user.id, takenAt,
            codeSystem: t?.loinc ? "LOINC" : "local", hospitalId: order.labId,
          },
        });
        observationId = obs.id;
      }
      if (flag && flag !== "normal") flags.push({ name: t?.name ?? item.requestedName, flag });
      await tx.labOrderItem.update({
        where: { id: item.id },
        data: { value: r.value ?? null, valueText: r.valueText ?? null, unit: r.unit ?? t?.unit ?? null, refLow: t?.refLow ?? null, refHigh: t?.refHigh ?? null, flag, observationId },
      });
    }
    await tx.labOrder.update({ where: { id: order.id, status: "processing" }, data: { status: "resulted", resultedAt: new Date() } });
    await tx.labOrderEvent.create({ data: { orderId: order.id, status: "resulted", byUserId: user.id } });
  });
  await audit(user.id, "RESULT", "lab_orders", order.id, `${results.length} result(s), ${flags.length} flagged`);
  await announce(order.id, "resulted");
  await notify(order.patient.user.id, "نتيجة التحاليل جاهزة", `${order.number}: النتيجة موجودة في السجل الطبي.`, "result");
  if (order.doctor) {
    const critical = flags.filter((f) => f.flag === "critical");
    await notify(
      order.doctor.user.id,
      critical.length ? "نتيجة حرجة" : "نتيجة تحاليل",
      `${order.patient.user.name} · ${order.number}${flags.length ? ` · ${flags.map((f) => `${f.name}: ${f.flag}`).join(", ")}` : ""}`,
      critical.length ? "alert" : "result"
    );
  }
  return (await loadOrder(order.id))!;
}

export async function cancelLabOrder(user: CurrentUser, orderId: string, reason: string) {
  const order = await loadOrder(orderId);
  if (!order) throw new ApiError(404, "Order not found");
  const staff = await assertCanSeeOrder(user, order);
  const status = order.status as LabStatus;
  if (user.role === "patient" && !patientCanCancel(status)) throw new ApiError(409, "The sample is already being collected; call the lab to cancel");
  if (staff?.kind === "collector") throw new ApiError(403, "Collectors cannot cancel visits");
  if (user.role === "doctor" && order.doctorId !== user.doctorId) throw new ApiError(403, "Only the ordering doctor can cancel");
  if (!canTransition(order.mode as LabMode, status, "cancelled")) throw new ApiError(409, "This order can no longer be cancelled");
  await db.labOrder.update({
    where: { id: order.id },
    data: { status: "cancelled", cancelledAt: new Date(), cancelReason: reason, slotKey: null }, // frees the visit seat
  });
  await logEvent(order.id, "cancelled", user.id, reason);
  await audit(user.id, "CANCEL", "lab_orders", order.id, reason);
  // T-070: give back what the refund rule says, if the order was paid
  await refundOnCancel("lab_order", order.id, user.role === "patient" ? "patient" : user.role === "lab" ? "lab" : "doctor", user.id);
  if (user.role !== "patient") await notify(order.patient.user.id, "تم إلغاء طلب التحاليل", `${order.number}: ${reason}`, "result");
  if (order.collector && order.collector.userId !== user.id) await notify(order.collector.userId, "زيارة اتلغت", order.number, "appointment");
  return (await loadOrder(order.id))!;
}

export async function getLabOrder(user: CurrentUser, id: string) {
  const order = await loadOrder(id);
  if (!order) throw new ApiError(404, "Order not found");
  await assertCanSeeOrder(user, order);
  return presentOrder(order, user.role === "lab" ? "lab" : user.role === "doctor" ? "doctor" : "patient");
}

export async function listLabOrders(user: CurrentUser, filter: { status?: string; patientId?: string; date?: string } = {}) {
  const include = {
    items: { include: { test: true } }, events: { orderBy: { createdAt: "asc" as const } },
    lab: { include: { labSettings: true } }, collector: { include: { user: { select: { name: true } } } },
    patient: { include: { user: { select: { id: true, name: true, phone: true } } } },
    doctor: { include: { user: { select: { id: true, name: true } } } },
  };
  let where: Record<string, unknown>;
  let viewer: "patient" | "doctor" | "lab";
  if (user.role === "patient") {
    where = { patientId: user.patientId! }; viewer = "patient";
  } else if (user.role === "doctor") {
    if (filter.patientId) { await assertCanAccessPatient(user, filter.patientId); where = { patientId: filter.patientId }; }
    else where = { doctorId: user.doctorId! };
    viewer = "doctor";
  } else if (user.role === "lab") {
    const staff = await requireLabStaff(user);
    where = { labId: staff.labId, status: { not: "requested" }, ...(staff.kind === "collector" ? { collectorId: staff.staffId } : {}) };
    viewer = "lab";
  } else throw new ApiError(403, "No access to lab orders");
  if (filter.status) where.status = filter.status;
  if (filter.date) {
    const start = clinicLocalToUtc(filter.date, "00:00");
    where.visitStart = { gte: start, lt: new Date(start.getTime() + 86400_000) };
  }
  const rows = await db.labOrder.findMany({ where, include, orderBy: [{ visitStart: "asc" }, { createdAt: "desc" }], take: 200 });
  return rows.map((o) => presentOrder(o, viewer));
}
