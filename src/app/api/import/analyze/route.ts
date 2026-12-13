import { requireUser } from "@/server/auth";
import { ApiError, handle, ok } from "@/server/http";
import { analyzeCsv } from "@/server/migration/parse";
import { CSV_FIELDS } from "@/lib/migration/csv";
import type { SourceType } from "@/lib/migration/types";

// Step 3 of the wizard: read the CSV headers and suggest which column feeds which field.
export const POST = handle(async (req: Request) => {
  await requireUser("admin");
  const form = await req.formData();
  const sourceType = String(form.get("sourceType")) as SourceType;
  const file = form.get("file");
  if (!(file instanceof File)) throw new ApiError(400, "مفيش ملف");
  const result = await analyzeCsv(sourceType, file);
  return ok({ ...result, fields: CSV_FIELDS[sourceType as keyof typeof CSV_FIELDS] });
});
