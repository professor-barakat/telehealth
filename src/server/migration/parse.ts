import "server-only";
// Turns an uploaded file (or set of DICOM files) into ParsedRow[] for the pipeline.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { csvRowsToRecords, isCsvSource, parseCsvText, suggestMapping } from "@/lib/migration/csv";
import { parseFhirBundle } from "@/lib/migration/fhir";
import { hl7ToRows } from "@/lib/migration/hl7";
import type { ColumnMapping, ParsedRow, SourceType } from "@/lib/migration/types";
import { dicomFilesToRows } from "./dicom";
import { ApiError } from "@/server/http";

export const MAX_IMPORT_BYTES = 200 * 1024 * 1024;

function stagingDir() {
  return path.resolve(process.env.UPLOAD_DIR ?? "./uploads", "import-staging", crypto.randomUUID());
}

/** Decodes CSV bytes: UTF-8 (with or without BOM), falling back to Windows-1256 (old Arabic Excel exports). */
export function decodeText(bytes: Uint8Array): string {
  const utf8 = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  if (!utf8.includes("�")) return utf8;
  try {
    return new TextDecoder("windows-1256").decode(bytes);
  } catch {
    return utf8;
  }
}

export async function analyzeCsv(sourceType: SourceType, file: File) {
  if (!isCsvSource(sourceType)) throw new ApiError(400, "analyze is for CSV sources only");
  const { headers, rows } = parseCsvText(decodeText(new Uint8Array(await file.arrayBuffer())));
  if (!headers.length) throw new ApiError(400, "الملف فاضي أو مش CSV");
  return { headers, suggestedMapping: suggestMapping(sourceType, headers), sampleRows: rows.slice(0, 5), rowCount: rows.length };
}

export async function parseUpload(sourceType: SourceType, files: File[], mapping?: ColumnMapping): Promise<{ rows: ParsedRow[]; mapping?: ColumnMapping }> {
  if (!files.length) throw new ApiError(400, "مفيش ملف");
  const total = files.reduce((n, f) => n + f.size, 0);
  if (total > MAX_IMPORT_BYTES) throw new ApiError(413, "الملفات أكبر من 200MB: قسّمها على أكتر من batch");

  if (isCsvSource(sourceType)) {
    const { headers, rows } = parseCsvText(decodeText(new Uint8Array(await files[0].arrayBuffer())));
    const m = mapping && Object.keys(mapping).length ? mapping : suggestMapping(sourceType, headers);
    return { rows: csvRowsToRecords(sourceType, rows, m), mapping: m };
  }
  if (sourceType === "fhir") {
    let json: unknown;
    try {
      json = JSON.parse(decodeText(new Uint8Array(await files[0].arrayBuffer())));
    } catch {
      throw new ApiError(400, "الملف مش JSON صالح");
    }
    return { rows: parseFhirBundle(json) };
  }
  if (sourceType === "hl7") {
    const text = (await Promise.all(files.map(async (f) => decodeText(new Uint8Array(await f.arrayBuffer()))))).join("\r");
    const rows = hl7ToRows(text);
    if (!rows.length) throw new ApiError(400, "الملف مفيهوش رسايل HL7 (كل رسالة لازم تبدأ بـ MSH)");
    return { rows };
  }
  if (sourceType === "dicom") {
    const dir = stagingDir();
    await mkdir(dir, { recursive: true });
    const staged = await Promise.all(
      files.map(async (f, i) => {
        const bytes = new Uint8Array(await f.arrayBuffer());
        const stagedPath = path.join(dir, `${String(i).padStart(5, "0")}.dcm`);
        await writeFile(stagedPath, bytes);
        return { name: f.name, bytes, stagedPath };
      })
    );
    return { rows: dicomFilesToRows(staged) };
  }
  throw new ApiError(400, `source type ${sourceType} مش مدعوم هنا`);
}
