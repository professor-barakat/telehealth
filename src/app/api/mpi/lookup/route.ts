// T-090: find one live patient by national ID, platform MRN or a hospital's record number.
import { z } from "zod";
import { handle, ok, ApiError } from "@/server/http";
import { requireUser } from "@/server/auth";
import { lookupPatient } from "@/server/mpi";
import { audit } from "@/server/audit";

const Query = z.object({
  system: z.enum(["national_id", "mrn", "hospital_mrn"]),
  value: z.string().trim().min(1).max(64),
  hospitalId: z.string().optional(),
});

export const GET = handle(async (req: Request) => {
  const user = await requireUser("doctor", "admin", "receptionist");
  const q = Query.parse(Object.fromEntries(new URL(req.url).searchParams));
  const found = await lookupPatient(q);
  await audit(user.id, "mpi.lookup", "PatientProfile", found?.patientId ?? null, q.system);
  if (!found) throw new ApiError(404, "No patient with that identifier");
  return ok(found);
});
