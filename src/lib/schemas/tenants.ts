// Request bodies for lab and tenant management, shared by the routes, the server and the API docs (T-137).
import { z } from "zod";

export const TenantPatch = z.object({
  name: z.string().trim().min(2).optional(),
  nameAr: z.string().trim().optional(),
  city: z.string().trim().min(2).optional(),
});

export const StaffBody = z.object({
  name: z.string().trim().min(3),
  email: z.string().email(),
  password: z.string().min(8),
  kind: z.enum(["manager", "technician", "collector"]),
  phone: z.string().trim().optional(),
});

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
