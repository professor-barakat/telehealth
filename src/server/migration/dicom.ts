import "server-only";
// DICOM Part 10 file headers + DICOMweb QIDO-RS -> imaging import records.
import dicomParser from "dicom-parser";
import { parseNationalId } from "@/lib/migration/national-id";
import { normalizeModality } from "@/lib/migration/codes";
import { parseDate, parseGender } from "@/lib/migration/normalize";
import type { ImagingRecord, ParsedRow, PatientRef } from "@/lib/migration/types";

/* eslint-disable @typescript-eslint/no-explicit-any */

interface DicomHeader {
  studyInstanceUid?: string;
  sopInstanceUid?: string;
  patientId?: string;
  patientName?: string;
  birthDate?: string;
  sex?: string;
  modality?: string;
  studyDescription?: string;
  studyDate?: string;
  accessionNumber?: string;
  bodyPart?: string;
}

function decoderFor(charset: string | undefined): TextDecoder {
  const cs = (charset ?? "").toUpperCase();
  if (cs.includes("ISO_IR 192")) return new TextDecoder("utf-8");
  if (cs.includes("ISO_IR 127")) return new TextDecoder("iso-8859-6"); // Arabic
  return new TextDecoder("latin1");
}

/** Reads the header of one .dcm file (stops before pixel data). Throws on non-DICOM input. */
export function readDicomHeader(bytes: Uint8Array): DicomHeader {
  const ds = dicomParser.parseDicom(bytes, { untilTag: "x7fe00010" });
  const dec = decoderFor(ds.string("x00080005"));
  const text = (tag: string): string | undefined => {
    const el = ds.elements[tag];
    if (!el || !el.length) return undefined;
    const v = dec.decode(ds.byteArray.subarray(el.dataOffset, el.dataOffset + el.length)).replace(/\0/g, "").trim();
    return v || undefined;
  };
  return {
    studyInstanceUid: ds.string("x0020000d")?.trim(),
    sopInstanceUid: ds.string("x00080018")?.trim(),
    patientId: text("x00100020"),
    patientName: text("x00100010")?.split("=")[0].replace(/\^+/g, " ").trim(),
    birthDate: ds.string("x00100030")?.trim(),
    sex: ds.string("x00100040")?.trim(),
    modality: ds.string("x00080060")?.trim(),
    studyDescription: text("x00081030"),
    studyDate: ds.string("x00080020")?.trim(),
    accessionNumber: text("x00080050"),
    bodyPart: text("x00180015"),
  };
}

function refFromDicom(h: { patientId?: string; patientName?: string; birthDate?: string; sex?: string }): PatientRef {
  const ref: PatientRef = {};
  if (h.patientId) {
    const nid = parseNationalId(h.patientId);
    if (nid.valid) ref.nationalId = nid.value;
    else ref.mrn = h.patientId.trim();
  }
  if (h.patientName) ref.name = h.patientName;
  const dob = parseDate(h.birthDate);
  if (dob) ref.dateOfBirth = dob.slice(0, 10);
  const g = parseGender(h.sex);
  if (g) ref.gender = g;
  return ref;
}

/** Groups uploaded instances by study: one import row per StudyInstanceUID. */
export function dicomFilesToRows(files: { name: string; bytes: Uint8Array; stagedPath: string }[]): ParsedRow[] {
  const byStudy = new Map<string, { rec: ImagingRecord; raw: Record<string, unknown>; index: number; warnings: string[] }>();
  const rows: ParsedRow[] = [];
  files.forEach((f, i) => {
    let h: DicomHeader;
    try {
      h = readDicomHeader(f.bytes);
    } catch {
      rows.push({ index: i + 1, raw: { file: f.name }, errors: [`الملف ${f.name} مش DICOM صالح`], warnings: [] });
      return;
    }
    if (!h.studyInstanceUid) {
      rows.push({ index: i + 1, raw: { file: f.name }, errors: [`الملف ${f.name} مالوش StudyInstanceUID`], warnings: [] });
      return;
    }
    const existing = byStudy.get(h.studyInstanceUid);
    if (existing) {
      existing.rec.instanceCount = (existing.rec.instanceCount ?? 1) + 1;
      existing.rec.stagedFiles!.push(f.stagedPath);
      return;
    }
    const modality = normalizeModality(h.modality) ?? "OT";
    const warnings: string[] = [];
    if (!normalizeModality(h.modality)) warnings.push(`modality "${h.modality ?? ""}" مش معروفة: اتسجلت OT`);
    const studyDate = parseDate(h.studyDate) ?? new Date().toISOString().slice(0, 10);
    if (!h.studyDate) warnings.push("مفيش StudyDate: اتسجل تاريخ النهارده");
    byStudy.set(h.studyInstanceUid, {
      index: i + 1,
      warnings,
      raw: { file: f.name, patientId: h.patientId, patientName: h.patientName, modality: h.modality, studyDate: h.studyDate },
      rec: {
        kind: "imaging",
        patient: refFromDicom(h),
        studyInstanceUid: h.studyInstanceUid,
        modality,
        description: h.studyDescription ?? modality,
        bodyPart: h.bodyPart,
        studyDate,
        accessionNumber: h.accessionNumber,
        instanceCount: 1,
        stagedFiles: [f.stagedPath],
      },
    });
  });
  for (const s of byStudy.values()) {
    const errors = !s.rec.patient.nationalId && !s.rec.patient.mrn ? ["مفيش PatientID في ملفات الدراسة"] : [];
    rows.push({ index: s.index, raw: s.raw, record: errors.length ? undefined : s.rec, errors, warnings: s.warnings });
  }
  return rows.sort((a, b) => a.index - b.index);
}

// ── DICOMweb (QIDO-RS) ───────────────────────────────────

function val(obj: any, tag: string): any {
  const v = obj?.[tag]?.Value?.[0];
  return v && typeof v === "object" && "Alphabetic" in v ? String(v.Alphabetic).replace(/\^+/g, " ").trim() : v;
}

export interface QidoOptions {
  baseUrl: string; // e.g. http://pacs.hospital.local:8042/dicom-web
  studyDateFrom?: string; // YYYY-MM-DD
  studyDateTo?: string;
  modality?: string;
  limit?: number;
  authHeader?: string;
}

/** Queries a PACS for studies (metadata only, no pixel data) and turns them into import rows. */
export async function qidoStudiesToRows(o: QidoOptions): Promise<ParsedRow[]> {
  const url = new URL(o.baseUrl.replace(/\/$/, "") + "/studies");
  const d = (s?: string) => s?.replace(/-/g, "");
  if (o.studyDateFrom || o.studyDateTo) url.searchParams.set("StudyDate", `${d(o.studyDateFrom) ?? ""}-${d(o.studyDateTo) ?? ""}`);
  if (o.modality) url.searchParams.set("ModalitiesInStudy", o.modality);
  url.searchParams.set("limit", String(o.limit ?? 500));
  for (const f of ["00100030", "00100040", "00081030", "00080061", "00201208", "00180015"]) url.searchParams.append("includefield", f);
  const res = await fetch(url, {
    headers: { Accept: "application/dicom+json", ...(o.authHeader ? { Authorization: o.authHeader } : {}) },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`PACS رد بـ ${res.status} على ${url.pathname}`);
  const studies = (await res.json()) as any[];
  const base = o.baseUrl.replace(/\/$/, "");
  return studies.map((s, i) => {
    const uid = val(s, "0020000D");
    const mods: string[] = s?.["00080061"]?.Value ?? [val(s, "00080060")].filter(Boolean);
    const modality = mods.map((m) => normalizeModality(m)).find(Boolean) ?? "OT";
    const h = { patientId: val(s, "00100020"), patientName: val(s, "00100010"), birthDate: val(s, "00100030"), sex: val(s, "00100040") };
    const errors: string[] = [];
    if (!uid) errors.push("الدراسة مالهاش StudyInstanceUID");
    if (!h.patientId) errors.push("الدراسة مالهاش PatientID");
    const studyDate = parseDate(val(s, "00080020"));
    return {
      index: i + 1,
      raw: { uid, ...h, modalities: mods.join("/"), studyDate: val(s, "00080020"), description: val(s, "00081030") },
      errors,
      warnings: studyDate ? [] : ["مفيش StudyDate"],
      record: errors.length ? undefined : {
        kind: "imaging" as const,
        patient: refFromDicom(h),
        studyInstanceUid: String(uid),
        modality,
        description: val(s, "00081030") ?? modality,
        bodyPart: val(s, "00180015"),
        studyDate: studyDate ?? new Date().toISOString().slice(0, 10),
        accessionNumber: val(s, "00080050"),
        instanceCount: Number(val(s, "00201208")) || undefined,
        sourceUrl: `${base}/studies/${uid}`,
      },
    };
  });
}

/** Sends staged .dcm files to the platform's own PACS (Orthanc) with STOW-RS. */
export async function stowToOrthanc(files: Uint8Array[]): Promise<boolean> {
  const base = process.env.ORTHANC_DICOMWEB_URL; // e.g. http://localhost:8042/dicom-web
  if (!base || !files.length) return false;
  const boundary = "th-" + crypto.randomUUID();
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  for (const f of files) {
    parts.push(enc.encode(`--${boundary}\r\nContent-Type: application/dicom\r\n\r\n`), f, enc.encode("\r\n"));
  }
  parts.push(enc.encode(`--${boundary}--\r\n`));
  const body = new Blob(parts as BlobPart[]);
  const res = await fetch(base.replace(/\/$/, "") + "/studies", {
    method: "POST",
    headers: {
      "Content-Type": `multipart/related; type="application/dicom"; boundary=${boundary}`,
      Accept: "application/dicom+json",
      ...(process.env.ORTHANC_AUTH ? { Authorization: process.env.ORTHANC_AUTH } : {}),
    },
    body,
    signal: AbortSignal.timeout(60000),
  });
  return res.ok;
}

/** Link the doctor portal opens for a study: OHIF if configured, else the DICOMweb study URL. */
export function viewerUrlFor(studyInstanceUid: string, sourceUrl?: string): string | null {
  const ohif = process.env.OHIF_VIEWER_URL; // e.g. http://localhost:3001/viewer
  if (ohif) return `${ohif}?StudyInstanceUIDs=${encodeURIComponent(studyInstanceUid)}`;
  if (process.env.ORTHANC_DICOMWEB_URL) return `${process.env.ORTHANC_DICOMWEB_URL.replace(/\/$/, "")}/studies/${studyInstanceUid}`;
  return sourceUrl ?? null;
}
