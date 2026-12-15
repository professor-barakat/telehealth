import "server-only";
// T-041 onboarding and T-115 tenant management: hospitals, imaging centers and labs that join the platform.
// A tenant starts as "onboarding" and goes live only when its checklist is complete.
import { z } from "zod";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import { audit } from "@/server/audit";
import { hashPassword } from "@/server/password";
import { byLoinc } from "@/lib/migration/codes";
import { parsePriceList } from "@/lib/price-list";

export interface Step { key: string; label: string; done: boolean; required: boolean; hint: string }

/** What a tenant still needs before it can go live. Built from the data itself, so it can't drift. */
export async function onboardingChecklist(hospitalId: string): Promise<{ type: string; steps: Step[]; ready: boolean }> {
  const h = await db.hospital.findUnique({
    where: { id: hospitalId },
    include: {
      labSettings: true,
      _count: { select: { labTests: { where: { active: true } }, mappings: true, batches: { where: { status: "committed" } } } },
    },
  });
  if (!h) throw new ApiError(404, "Organization not found");
  const steps: Step[] = [
    { key: "profile", label: "Name and city", done: !!h.name && !!h.city, required: true, hint: "Add the city, so patients can find it." },
  ];
  if (h.type === "lab") {
    const managers = await db.labStaff.count({ where: { labId: h.id, kind: "manager", active: true } });
    const s = h.labSettings;
    const areas = Array.isArray(s?.areas) ? (s!.areas as unknown[]).length : 0;
    steps.push(
      { key: "manager", label: "Lab manager account", done: managers > 0, required: true, hint: "Create the manager's account here. They fill in the rest from the lab portal." },
      { key: "settings", label: "Opening hours and address", done: !!s && !!s.address, required: true, hint: "The manager saves them under Lab settings." },
      { key: "catalog", label: "Test price list", done: h._count.labTests > 0, required: true, hint: "At least one test with a price." },
      { key: "home_areas", label: "Home-visit areas", done: !s?.homeVisits || areas > 0, required: true, hint: "If the lab does home visits, list the areas it covers." },
    );
  } else {
    const keys = await db.apiKey.count({ where: { hospitalId: h.id, revokedAt: null } });
    steps.push(
      { key: "codes", label: "Code mappings", done: h._count.mappings > 0, required: h.type === "hospital", hint: "Map the hospital's own lab codes in Data Migration." },
      { key: "import", label: "First data import", done: h._count.batches > 0, required: false, hint: "Bring in existing patients and results in Data Migration." },
      { key: "api_key", label: "Partner API key", done: keys > 0, required: false, hint: "Needed only if their system will send results automatically." },
    );
  }
  return { type: h.type, steps, ready: steps.every((s) => s.done || !s.required) };
}

export async function listTenants() {
  const rows = await db.hospital.findMany({
    orderBy: [{ status: "asc" }, { name: "asc" }],
    include: { _count: { select: { patients: true, labTests: true, labStaff: true } } },
  });
  return Promise.all(rows.map(async (h) => {
    const c = await onboardingChecklist(h.id);
    return {
      id: h.id, name: h.name, nameAr: h.nameAr, type: h.type, city: h.city, status: h.status, createdAt: h.createdAt,
      counts: { patients: h._count.patients, tests: h._count.labTests, staff: h._count.labStaff },
      checklist: c.steps, ready: c.ready,
    };
  }));
}

export async function setTenantStatus(id: string, status: "active" | "inactive" | "onboarding", byUserId: string) {
  const h = await db.hospital.findUnique({ where: { id } });
  if (!h) throw new ApiError(404, "Organization not found");
  if (status === "active") {
    const c = await onboardingChecklist(id);
    const missing = c.steps.filter((s) => s.required && !s.done).map((s) => s.label);
    if (missing.length) throw new ApiError(409, `Finish these first: ${missing.join(", ")}`);
  }
  await db.hospital.update({ where: { id }, data: { status } });
  await audit(byUserId, "tenant.status", "Hospital", id, `${h.status} -> ${status}`);
  return { id, status };
}

export const TenantPatch = z.object({
  name: z.string().trim().min(2).optional(),
  nameAr: z.string().trim().optional(),
  city: z.string().trim().min(2).optional(),
});

export async function updateTenant(id: string, patch: z.infer<typeof TenantPatch>, byUserId: string) {
  if (!(await db.hospital.findUnique({ where: { id } }))) throw new ApiError(404, "Organization not found");
  await db.hospital.update({ where: { id }, data: patch });
  await audit(byUserId, "tenant.update", "Hospital", id, Object.keys(patch).join(","));
}

export const StaffBody = z.object({
  name: z.string().trim().min(3),
  email: z.string().email(),
  password: z.string().min(8),
  kind: z.enum(["manager", "technician", "collector"]),
  phone: z.string().trim().optional(),
});

/** Admin creates a lab's first manager; a lab manager adds the rest of the team. */
export async function addLabStaff(labId: string, b: z.infer<typeof StaffBody>, byUserId: string) {
  const lab = await db.hospital.findUnique({ where: { id: labId } });
  if (!lab || lab.type !== "lab") throw new ApiError(404, "Lab not found");
  const email = b.email.toLowerCase();
  if (await db.user.findUnique({ where: { email } })) throw new ApiError(409, "Email already exists");
  const u = await db.user.create({
    data: { name: b.name, email, role: "lab", phone: b.phone ?? null, passwordHash: hashPassword(b.password), labStaff: { create: { labId, kind: b.kind, phone: b.phone ?? null } } },
    include: { labStaff: true },
  });
  await audit(byUserId, "lab.staff_add", "LabStaff", u.labStaff!.id, `${b.kind} at ${labId}`);
  return { id: u.labStaff!.id, userId: u.id, name: u.name, kind: b.kind };
}

// ── what a lab manager edits from the lab portal ──

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const LabSettingsBody = z.object({
  address: z.string().trim().min(5),
  phone: z.string().trim().optional(),
  dayStart: hhmm,
  dayEnd: hhmm,
  workDays: z.array(z.number().int().min(0).max(6)).min(1),
  homeVisits: z.boolean(),
  homeVisitFeeEgp: z.number().int().min(0).max(2000),
  areas: z.array(z.string().trim().min(2)).max(100),
  slotMinutes: z.number().int().min(15).max(240),
  visitsPerSlot: z.number().int().min(1).max(50),
}).refine((s) => s.dayStart < s.dayEnd, { message: "Closing time must be after opening time" })
  .refine((s) => !s.homeVisits || s.areas.length > 0, { message: "List at least one area for home visits" });

export async function saveLabSettings(labId: string, b: z.infer<typeof LabSettingsBody>, byUserId: string) {
  const data = { ...b, phone: b.phone ?? null };
  const s = await db.labSettings.upsert({ where: { labId }, create: { labId, ...data }, update: data });
  await audit(byUserId, "lab.settings", "LabSettings", s.id);
  return s;
}

export const LabTestBody = z.object({
  code: z.string().trim().min(1).max(20),
  loinc: z.string().trim().regex(/^\d{1,7}-\d$/).optional(),
  name: z.string().trim().min(2),
  nameAr: z.string().trim().min(2),
  sampleType: z.enum(["blood", "urine", "stool", "swab"]).default("blood"),
  fastingHours: z.number().int().min(0).max(24).optional(),
  priceEgp: z.number().int().min(0).max(100000),
  turnaroundHours: z.number().int().min(1).max(24 * 30).default(24),
  unit: z.string().trim().optional(),
  refLow: z.number().optional(),
  refHigh: z.number().optional(),
  homeCollection: z.boolean().default(true),
  active: z.boolean().default(true),
});

/** Adds or updates one test by its lab code. A known LOINC fills in the unit when it is missing. */
export async function upsertLabTest(labId: string, b: z.infer<typeof LabTestBody>, byUserId: string) {
  if (b.refLow != null && b.refHigh != null && b.refLow > b.refHigh) throw new ApiError(400, "The normal range is upside down");
  const std = b.loinc ? byLoinc(b.loinc) : undefined;
  const data = { ...b, unit: b.unit ?? std?.unit ?? null };
  const t = await db.labTest.upsert({ where: { labId_code: { labId, code: b.code } }, create: { labId, ...data }, update: data });
  await audit(byUserId, "lab.test_upsert", "LabTest", t.id, `${b.code} ${b.priceEgp} EGP`);
  return t;
}

const PRICE_LIST_MAX_ROWS = 1000;
const COMPARED = ["name", "nameAr", "priceEgp", "loinc", "sampleType", "fastingHours", "turnaroundHours", "homeCollection", "active"] as const;

/**
 * T-041: brings in a whole price list from CSV. With `apply: false` it only reports what would change
 * (new tests, changed fields, rows with problems); with `apply: true` it saves every good row in one
 * transaction. Rows with problems are never saved. Tests missing from the file are left as they are.
 */
export async function importPriceList(labId: string, csv: string, byUserId: string, apply: boolean) {
  const parsed = parsePriceList(csv);
  if (parsed.missing.length) throw new ApiError(400, `The file needs these columns: ${parsed.missing.join(", ")}`);
  if (parsed.rows.length > PRICE_LIST_MAX_ROWS) throw new ApiError(400, `At most ${PRICE_LIST_MAX_ROWS} rows per file`);
  const existing = new Map((await db.labTest.findMany({ where: { labId } })).map((t) => [t.code.toLowerCase(), t]));
  const seen = new Set<string>();
  const errors: { line: number; code: string; problems: string[] }[] = [];
  const added: string[] = [];
  const changed: { code: string; fields: { field: string; from: unknown; to: unknown }[] }[] = [];
  let unchanged = 0;
  const good: z.infer<typeof LabTestBody>[] = [];
  for (const row of parsed.rows) {
    const problems = [...row.problems];
    const code = String(row.value.code ?? "");
    if (code && seen.has(code.toLowerCase())) problems.push("this code appears twice in the file");
    seen.add(code.toLowerCase());
    const before = existing.get(code.toLowerCase());
    // A column the file leaves out, or a blank cell, keeps what the lab already has for that test.
    const kept = before ? Object.fromEntries(COMPARED.map((f) => [f, before[f] ?? undefined]).filter(([, v]) => v !== undefined)) : {};
    const r = LabTestBody.safeParse({ ...kept, ...row.value, ...(before ? { code: before.code } : {}) });
    if (!r.success) problems.push(...r.error.issues.map((i) => `${i.path.join(".") || "row"}: ${i.message}`));
    if (problems.length || !r.success) { errors.push({ line: row.line, code, problems: [...new Set(problems)] }); continue; }
    if (!before) { added.push(r.data.code); good.push(r.data); continue; }
    const fields = COMPARED.filter((f) => (r.data[f] ?? null) !== (before[f] ?? null)).map((f) => ({ field: f, from: before[f], to: r.data[f] }));
    if (fields.length) { changed.push({ code: before.code, fields }); good.push(r.data); } else unchanged++;
  }
  const summary = { rows: parsed.rows.length, added, changed, unchanged, errors, applied: false };
  if (!apply || (!added.length && !changed.length)) return summary;
  await db.$transaction(good.map((b) => {
    const std = b.loinc ? byLoinc(b.loinc) : undefined;
    const data = { ...b, unit: b.unit ?? std?.unit ?? undefined };
    return db.labTest.upsert({ where: { labId_code: { labId, code: b.code } }, create: { labId, ...data }, update: data });
  }));
  await audit(byUserId, "lab.price_list_import", "LabTest", labId, `${added.length} added, ${changed.length} changed, ${errors.length} rows skipped`);
  return { ...summary, applied: true };
}
