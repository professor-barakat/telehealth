import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import type { CurrentUser } from "@/server/auth";
import {
  createLabOrder, bookLabOrder, assignCollector, advanceLabOrder, enterResults, cancelLabOrder,
  getLabOrder, listLabOrders, getHomeSlots, listLabs,
} from "@/server/labs";
import { dayOfWeek } from "@/lib/time";
import { makeDoctor, makePatient } from "../support/factory";
import { bookAppointment } from "@/server/scheduling";

async function asUser(email: string): Promise<CurrentUser> {
  const u = await db.user.findUniqueOrThrow({ where: { email }, include: { patient: true, doctor: true } });
  return { id: u.id, name: u.name, email: u.email, role: u.role as CurrentUser["role"], patientId: u.patient?.id ?? null, doctorId: u.doctor?.id ?? null };
}
function workDay(offset: number) {
  for (let i = offset; i < offset + 7; i++) {
    const d = new Date(Date.now() + i * 86400_000).toISOString().slice(0, 10);
    if (dayOfWeek(d) !== 5) return d; // demo labs do no home visits on Friday
  }
  throw new Error("no work day");
}

let nileId: string;
let deltaId: string;
let desk: CurrentUser, tech: CurrentUser, hany: CurrentUser, sameh: CurrentUser, deltaDesk: CurrentUser;
let hanyStaffId: string;

async function newPatientWithDoctor() {
  const { user: du } = await makeDoctor();
  const { user: pu, patient } = await makePatient();
  const doctor: CurrentUser = { id: du.id, name: du.name, email: du.email, role: "doctor", patientId: null, doctorId: du.doctor!.id };
  const pt: CurrentUser = { id: pu.id, name: pu.name, email: pu.email, role: "patient", patientId: patient.id, doctorId: null };
  await bookAppointment({ patientId: patient.id, doctorId: du.doctor!.id, date: workDay(20), time: "10:00", type: "initial" });
  return { doctor, pt };
}

beforeAll(async () => {
  nileId = (await db.hospital.findFirstOrThrow({ where: { name: "Nile Lab (demo)" } })).id;
  deltaId = (await db.hospital.findFirstOrThrow({ where: { name: "Delta Diagnostics (demo)" } })).id;
  desk = await asUser("lab.desk@nilelab.demo");
  tech = await asUser("lab.tech@nilelab.demo");
  hany = await asUser("collector@nilelab.demo");
  sameh = await asUser("collector2@nilelab.demo");
  deltaDesk = await asUser("lab.desk@delta.demo");
  hanyStaffId = (await db.labStaff.findUniqueOrThrow({ where: { userId: hany.id } })).id;
});

describe("labs: catalog and slots", () => {
  it("lists both demo labs with home visits and areas", async () => {
    const labs = await listLabs({ home: true });
    expect(labs.map((l) => l.name)).toEqual(expect.arrayContaining(["Nile Lab (demo)", "Delta Diagnostics (demo)"]));
    expect((await listLabs({ area: "El Wasta" })).map((l) => l.name)).toEqual(["Nile Lab (demo)"]);
  });
  it("offers six one-hour home slots on a work day and none on Friday", async () => {
    expect(await getHomeSlots(nileId, workDay(4))).toHaveLength(6);
    let friday = "";
    for (let i = 3; i < 10; i++) { const d = new Date(Date.now() + i * 86400_000).toISOString().slice(0, 10); if (dayOfWeek(d) === 5) { friday = d; break; } }
    expect(await getHomeSlots(nileId, friday)).toHaveLength(0);
  });
});

describe("labs: home visit from order to result", () => {
  it("runs the whole flow and writes results to the patient's record", async () => {
    const { doctor, pt } = await newPatientWithDoctor();
    const order = await createLabOrder(doctor, { patientId: pt.patientId!, tests: [{ code: "4548-4" }, { code: "2089-1" }], clinicalNotes: "diabetes follow-up" });
    expect(order.status).toBe("requested");

    // the lab cannot see an order before the patient books with it
    await expect(getLabOrder(desk, order.id)).rejects.toMatchObject({ status: 403 });

    const date = workDay(4);
    const booked = await bookLabOrder(pt, order.id, {
      labId: nileId, mode: "home", date, time: "08:00", area: "Beni Suef City",
      address: "12 Example St., flat 4, Beni Suef", contactPhone: "01000000099", addressConsent: true,
    });
    expect(booked.status).toBe("booked");
    expect(booked.homeVisitFeeEgp).toBe(100);
    expect(booked.totalEgp).toBe(220 + 110 + 100);

    // the patient does not see the doctor's clinical notes; the lab sees the address
    expect((await getLabOrder(pt, order.id)).clinicalNotes).toBeNull();
    expect((await getLabOrder(desk, order.id)).address).toContain("Example St.");

    // a collector sees nothing until the visit is theirs
    await expect(getLabOrder(hany, order.id)).rejects.toMatchObject({ status: 403 });
    await assignCollector(desk, order.id, hanyStaffId);
    await expect(getLabOrder(sameh, order.id)).rejects.toMatchObject({ status: 403 });
    expect((await listLabOrders(hany)).some((o) => o.id === order.id)).toBe(true);

    // collector cannot skip to processing; technician cannot enter results before processing
    await expect(advanceLabOrder(hany, order.id, "processing")).rejects.toMatchObject({ status: 403 });
    await advanceLabOrder(hany, order.id, "on_the_way");
    await expect(cancelLabOrder(pt, order.id, "changed my mind")).rejects.toMatchObject({ status: 409 });
    await advanceLabOrder(hany, order.id, "sample_collected");
    const items = (await getLabOrder(tech, order.id)).items;
    await expect(enterResults(tech, order.id, items.map((i) => ({ itemId: i.id, value: 5 })))).rejects.toMatchObject({ status: 409 });
    await advanceLabOrder(tech, order.id, "processing");

    // all tests need a result
    await expect(enterResults(tech, order.id, [{ itemId: items[0].id, value: 6 }])).rejects.toMatchObject({ status: 400 });
    const a1c = items.find((i) => i.name === "HbA1c")!;
    const ldl = items.find((i) => i.name === "LDL cholesterol")!;
    const done = await enterResults(tech, order.id, [{ itemId: a1c.id, value: 9.2 }, { itemId: ldl.id, value: 110 }]);
    expect(done.status).toBe("resulted");
    expect(done.items.find((i) => i.id === a1c.id)?.flag).toBe("critical");
    expect(done.items.find((i) => i.id === ldl.id)?.flag).toBe("normal");

    const obs = await db.observation.findMany({ where: { patientId: pt.patientId!, source: "lab" } });
    expect(obs.map((o) => o.code).sort()).toEqual(["hba1c", "ldl"]);
    expect(obs.every((o) => o.verified && o.codeSystem === "LOINC")).toBe(true);

    const docNotes = await db.notification.findMany({ where: { userId: doctor.id, type: "alert" } });
    expect(docNotes.length).toBeGreaterThan(0);
    const events = (await getLabOrder(pt, order.id)).events.map((e) => e.status);
    expect(events).toEqual(["requested", "booked", "collector_assigned", "on_the_way", "sample_collected", "processing", "resulted"]);
  });
});

describe("labs: booking rules", () => {
  it("refuses home visits without consent, outside the lab's areas, or for tests that need the lab", async () => {
    const { pt } = await newPatientWithDoctor();
    const base = { labId: nileId, mode: "home" as const, date: workDay(5), time: "09:00", area: "Beni Suef City", address: "5 Test Rd., Beni Suef", addressConsent: true };
    const o1 = await createLabOrder(pt, { tests: [{ code: "1558-6" }] });
    await expect(bookLabOrder(pt, o1.id, { ...base, addressConsent: false })).rejects.toMatchObject({ status: 400 });
    await expect(bookLabOrder(pt, o1.id, { ...base, area: "Cairo" })).rejects.toMatchObject({ status: 422 });
    const o2 = await createLabOrder(pt, { tests: [{ code: "STOOL", name: "Stool analysis" }] });
    await expect(bookLabOrder(pt, o2.id, base)).rejects.toMatchObject({ status: 422 });
    // the same order can still be done at the lab
    expect((await bookLabOrder(pt, o2.id, { labId: nileId, mode: "in_lab" })).status).toBe("booked");
  });

  it("refuses a lab that does not do every test", async () => {
    const { pt } = await newPatientWithDoctor();
    const o = await createLabOrder(pt, { tests: [{ code: "1989-3" }] }); // vitamin D, Delta does not do it
    await expect(bookLabOrder(pt, o.id, { labId: deltaId, mode: "in_lab" })).rejects.toMatchObject({ status: 422 });
  });

  it("fills a slot's collector seats and then refuses more", async () => {
    // Delta has one collector seat per hour
    const date = workDay(6);
    const a = await newPatientWithDoctor();
    const b = await newPatientWithDoctor();
    const visit = { labId: deltaId, mode: "home" as const, date, time: "10:00", area: "Beni Suef City", address: "7 Seat St., Beni Suef", addressConsent: true };
    const oa = await createLabOrder(a.pt, { tests: [{ code: "718-7" }] });
    const ob = await createLabOrder(b.pt, { tests: [{ code: "718-7" }] });
    const results = await Promise.allSettled([bookLabOrder(a.pt, oa.id, visit), bookLabOrder(b.pt, ob.id, visit)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((results.find((r) => r.status === "rejected") as PromiseRejectedResult).reason).toMatchObject({ status: 409 });
    // cancelling frees the seat
    const winner = results[0].status === "fulfilled" ? { o: oa, pt: a.pt } : { o: ob, pt: b.pt };
    await cancelLabOrder(winner.pt, winner.o.id, "travelling");
    expect((await getHomeSlots(deltaId, date)).find((s) => s.time === "10:00")?.free).toBe(1);
  });

  it("keeps each lab to its own orders and other patients out", async () => {
    const { pt } = await newPatientWithDoctor();
    const other = await newPatientWithDoctor();
    const o = await createLabOrder(pt, { tests: [{ code: "718-7" }] });
    await bookLabOrder(pt, o.id, { labId: nileId, mode: "in_lab" });
    await expect(getLabOrder(deltaDesk, o.id)).rejects.toMatchObject({ status: 403 });
    await expect(getLabOrder(other.pt, o.id)).rejects.toMatchObject({ status: 403 });
    await expect(getLabOrder(other.doctor, o.id)).rejects.toMatchObject({ status: 403 });
    expect((await listLabOrders(deltaDesk)).some((x) => x.id === o.id)).toBe(false);
  });

  it("lets a doctor order only for their own patients", async () => {
    const a = await newPatientWithDoctor();
    const b = await newPatientWithDoctor();
    await expect(createLabOrder(a.doctor, { patientId: b.pt.patientId!, tests: [{ code: "718-7" }] })).rejects.toMatchObject({ status: 403 });
  });

  it("seeds Ahmed's order waiting for a lab", async () => {
    const ahmed = await asUser("ahmed.hassan@email.com");
    const list = await listLabOrders(ahmed);
    expect(list.some((o) => o.status === "requested" && o.items.length === 3)).toBe(true);
  });
});
