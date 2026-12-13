// T-056: HL7 v2 messages from a hospital's HIS or lab system (ADT^A01/A04/A08 and ORU^R01)
// -> the same import records the FHIR and CSV importers produce, so they go through the same
// preview, matching, review and quarantine steps. Also builds the ACK the sender expects.
import { parseNationalId } from "./national-id";
import type { ParsedRow, PatientRecord, ObservationRecord, PatientRef } from "./types";

export interface Hl7Delimiters { field: string; component: string; repetition: string; escape: string; subcomponent: string }

export interface Hl7Segment { name: string; fields: string[] } // fields[1] is the first field after the name

export interface Hl7Message {
  delimiters: Hl7Delimiters;
  segments: Hl7Segment[];
  type: string; // e.g. ORU^R01
  controlId: string;
  version: string;
}

export class Hl7Error extends Error {}

export function splitMessages(text: string): string[] {
  // MLLP framing characters (VT … FS CR) are removed; each message starts with MSH.
  const clean = text.replace(/[\x0b\x1c]/g, "").replace(/\r\n|\n/g, "\r");
  return clean.split(/\r(?=MSH)/).map((m) => m.trim()).filter((m) => m.startsWith("MSH"));
}

export function unescapeHl7(value: string, d: Hl7Delimiters): string {
  const e = d.escape.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
  return value.replace(new RegExp(`${e}([FSTRE]|\\.br|X[0-9A-Fa-f]+)${e}`, "g"), (_, code: string) => {
    switch (code) {
      case "F": return d.field;
      case "S": return d.component;
      case "T": return d.subcomponent;
      case "R": return d.repetition;
      case "E": return d.escape;
      case ".br": return "\n";
      default: return String.fromCharCode(parseInt(code.slice(1), 16));
    }
  });
}

export function parseHl7(text: string): Hl7Message {
  const msg = text.replace(/[\x0b\x1c]/g, "").replace(/\r\n|\n/g, "\r").trim();
  if (!msg.startsWith("MSH")) throw new Hl7Error("message must start with MSH");
  const field = msg[3];
  const enc = msg.slice(4, 8);
  const delimiters: Hl7Delimiters = { field, component: enc[0] ?? "^", repetition: enc[1] ?? "~", escape: enc[2] ?? "\\", subcomponent: enc[3] ?? "&" };
  const segments = msg.split("\r").filter(Boolean).map((line) => {
    const parts = line.split(field);
    const name = parts[0];
    // MSH-1 is the field separator itself, so MSH fields are shifted by one.
    const fields = name === "MSH" ? ["", field, ...parts.slice(1)] : ["", ...parts.slice(1)];
    return { name, fields };
  });
  const msh = segments[0];
  const type = (msh.fields[9] ?? "").split(delimiters.component).slice(0, 2).join("^");
  return { delimiters, segments, type, controlId: msh.fields[10] ?? "", version: msh.fields[12] ?? "" };
}

/** Component n (1-based) of field f of a segment, unescaped. */
export function comp(msg: Hl7Message, seg: Hl7Segment, f: number, c = 1): string {
  const raw = seg.fields[f] ?? "";
  const firstRep = raw.split(msg.delimiters.repetition)[0];
  return unescapeHl7(firstRep.split(msg.delimiters.component)[c - 1] ?? "", msg.delimiters).trim();
}

function reps(msg: Hl7Message, seg: Hl7Segment, f: number): string[][] {
  return (seg.fields[f] ?? "").split(msg.delimiters.repetition).filter(Boolean).map((r) => r.split(msg.delimiters.component));
}

/** HL7 TS (YYYYMMDD[HHMM[SS]][+ZZZZ]) -> ISO string. Times without a zone are taken as Cairo time. */
export function hl7Date(ts: string, withTime = true): string | undefined {
  const m = ts.match(/^(\d{4})(\d{2})(\d{2})(?:(\d{2})(\d{2})(\d{2})?)?(?:\.\d+)?([+-]\d{4})?/);
  if (!m) return undefined;
  const [, y, mo, d, h, mi, s, z] = m;
  if (!withTime || !h) return `${y}-${mo}-${d}`;
  const zone = z ? `${z.slice(0, 3)}:${z.slice(3)}` : "+02:00";
  return new Date(`${y}-${mo}-${d}T${h}:${mi}:${s ?? "00"}${zone}`).toISOString();
}

function patientFromPid(msg: Hl7Message, pid: Hl7Segment): { record: PatientRecord; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  let nationalId: string | undefined;
  let mrn: string | undefined;
  // PID-3: identifier list, CX = id^check^scheme^authority^typeCode
  for (const r of reps(msg, pid, 3)) {
    const id = (r[0] ?? "").trim();
    const typeCode = (r[4] ?? "").trim().toUpperCase();
    if (!id) continue;
    if (typeCode === "NI" || typeCode === "NNEGY" || (/^\d{14}$/.test(id) && typeCode !== "MR")) {
      const nid = parseNationalId(id);
      if (nid.valid) nationalId = nid.value;
      else warnings.push(`الرقم القومي ${id} مش صحيح: ${nid.error}`);
    } else if (!mrn) mrn = id;
  }
  // PID-19 (SSN) is used by some systems for the national ID.
  const ssn = comp(msg, pid, 19);
  if (!nationalId && ssn) {
    const nid = parseNationalId(ssn);
    if (nid.valid) nationalId = nid.value;
  }
  const family = comp(msg, pid, 5, 1);
  const given = [comp(msg, pid, 5, 2), comp(msg, pid, 5, 3)].filter(Boolean).join(" ");
  const name = [given, family].filter(Boolean).join(" ").trim();
  if (!name) errors.push("اسم المريض فاضي في PID-5");
  if (!nationalId && !mrn) errors.push("مفيش رقم قومي ولا رقم ملف في PID-3");
  const sex = comp(msg, pid, 8).toUpperCase();
  const phone = comp(msg, pid, 13);
  return {
    record: {
      kind: "patient", nationalId, mrn, name, dateOfBirth: hl7Date(comp(msg, pid, 7), false),
      gender: sex === "M" ? "male" : sex === "F" ? "female" : undefined, phone: phone || undefined,
    },
    errors, warnings,
  };
}

function refOf(p: PatientRecord): PatientRef {
  return { nationalId: p.nationalId, mrn: p.mrn, name: p.name, dateOfBirth: p.dateOfBirth, gender: p.gender };
}

/** Turns one or more HL7 messages into import rows (patients first, then their results). */
export function hl7ToRows(text: string): ParsedRow[] {
  const rows: ParsedRow[] = [];
  let index = 0;
  for (const raw of splitMessages(text)) {
    let msg: Hl7Message;
    try {
      msg = parseHl7(raw);
    } catch (e) {
      rows.push({ index: ++index, raw: { message: raw.slice(0, 200) }, errors: [(e as Error).message], warnings: [] });
      continue;
    }
    const [event] = msg.type.split("^").slice(0, 1);
    if (event !== "ADT" && event !== "ORU") {
      rows.push({ index: ++index, raw: { type: msg.type, controlId: msg.controlId }, errors: [`نوع الرسالة ${msg.type} مش مدعوم (ADT و ORU بس)`], warnings: [] });
      continue;
    }
    const pid = msg.segments.find((s) => s.name === "PID");
    if (!pid) {
      rows.push({ index: ++index, raw: { type: msg.type, controlId: msg.controlId }, errors: ["الرسالة مفيهاش PID"], warnings: [] });
      continue;
    }
    const p = patientFromPid(msg, pid);
    rows.push({ index: ++index, raw: { type: msg.type, controlId: msg.controlId, segment: "PID" }, record: p.record, errors: p.errors, warnings: p.warnings });
    if (event !== "ORU" || p.errors.length) continue;

    let obrTime: string | undefined;
    for (const seg of msg.segments) {
      if (seg.name === "OBR") obrTime = hl7Date(comp(msg, seg, 7)) ?? hl7Date(comp(msg, seg, 22));
      if (seg.name !== "OBX") continue;
      const valueType = comp(msg, seg, 2).toUpperCase();
      const code = comp(msg, seg, 3, 1);
      const label = comp(msg, seg, 3, 2) || code;
      const system = comp(msg, seg, 3, 3).toUpperCase();
      const rawValue = comp(msg, seg, 5);
      const status = comp(msg, seg, 11).toUpperCase();
      const errors: string[] = [];
      const warnings: string[] = [];
      const value = Number(rawValue.replace(/^[<>]=?/, ""));
      if (valueType && valueType !== "NM" && valueType !== "SN") errors.push(`النتيجة مش رقمية (OBX-2=${valueType})`);
      else if (!Number.isFinite(value)) errors.push(`القيمة "${rawValue}" مش رقم`);
      if (/^[<>]/.test(rawValue)) warnings.push(`القيمة ${rawValue} فيها علامة أكبر/أصغر: اتسجلت كرقم`);
      if (status === "D" || status === "X") errors.push("النتيجة ملغية في المصدر (OBX-11)");
      if (status === "P") warnings.push("نتيجة مبدئية (OBX-11=P)");
      const flag = comp(msg, seg, 8);
      if (flag && flag !== "N") warnings.push(`علامة غير طبيعي من المعمل: ${flag}`);
      const takenAt = hl7Date(comp(msg, seg, 14)) ?? obrTime;
      if (!takenAt) errors.push("مفيش تاريخ للنتيجة (OBX-14 / OBR-7)");
      const rec: ObservationRecord = {
        kind: "observation", patient: refOf(p.record), localCode: code || label, label, value, unit: comp(msg, seg, 6) || undefined,
        takenAt: takenAt ?? "", loinc: system === "LN" ? code : undefined,
      };
      rows.push({
        index: ++index,
        raw: { type: msg.type, controlId: msg.controlId, segment: `OBX-${comp(msg, seg, 1)}`, code, value: rawValue, referenceRange: comp(msg, seg, 7) },
        record: errors.length ? undefined : rec, errors, warnings,
      });
    }
  }
  return rows;
}

/** Builds the HL7 ACK for a received message: AA accepted, AE error, AR rejected. */
export function buildAck(text: string, code: "AA" | "AE" | "AR", note = "", now = new Date()): string {
  let controlId = "";
  let type = "";
  let sendingApp = "";
  let sendingFacility = "";
  let version = "2.5";
  try {
    const m = parseHl7(text);
    const msh = m.segments[0];
    controlId = m.controlId; type = m.type; version = m.version || version;
    sendingApp = msh.fields[3] ?? ""; sendingFacility = msh.fields[4] ?? "";
  } catch { /* unparsable: ACK with empty ids */ }
  const ts = now.toISOString().replace(/[-:T]/g, "").slice(0, 14);
  const trigger = type.split("^")[1] ?? "";
  return [
    `MSH|^~\\&|TELEHEALTH|PLATFORM|${sendingApp}|${sendingFacility}|${ts}||ACK^${trigger}|ACK${controlId}|P|${version}`,
    `MSA|${code}|${controlId}${note ? `|${note.replace(/[|^~\\&\r\n]/g, " ")}` : ""}`,
  ].join("\r");
}
