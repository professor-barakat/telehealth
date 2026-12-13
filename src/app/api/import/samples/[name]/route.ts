import { readFile } from "node:fs/promises";
import path from "node:path";
import { requireUser } from "@/server/auth";
import { ApiError, handle } from "@/server/http";

// Demo data for the graduation demo: synthetic patients, labs, a FHIR bundle and DICOM studies.
const SAMPLES: Record<string, string> = {
  "patients.csv": "text/csv; charset=utf-8",
  "labs.csv": "text/csv; charset=utf-8",
  "imaging.csv": "text/csv; charset=utf-8",
  "fhir-bundle.json": "application/json",
  "lab-results.hl7": "text/plain; charset=utf-8",
  "dicom-ct-001.dcm": "application/dicom",
  "dicom-ct-002.dcm": "application/dicom",
  "dicom-mr-001.dcm": "application/dicom",
  "dicom-cr-001.dcm": "application/dicom",
};

export const GET = handle(async (_req: Request, ctx: { params: Promise<{ name: string }> }) => {
  await requireUser("admin");
  const { name } = await ctx.params;
  const type = SAMPLES[name];
  if (!type) throw new ApiError(404, "sample not found");
  const bytes = await readFile(path.join(process.cwd(), "sample-data", "migration", name));
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": type, "Content-Disposition": `attachment; filename="${name}"` } });
});
