import "server-only";
import { db } from "../db";
import { strArray } from "../http";
import { ageFrom } from "../clinical/risk";

export interface SourceRef {
  id: string; // short citation key, e.g. "OBS-3"
  type: "profile" | "observation" | "soap" | "prescription" | "intake" | "document" | "imaging" | "followup" | "transcript";
  refId: string; // DB id
  label: string;
}

export interface PatientContext {
  text: string; // rendered context block given to the model
  sources: SourceRef[];
  profile: {
    name: string;
    age: number;
    gender: string;
    allergies: string[];
    chronicConditions: string[];
    currentMedications: string[];
  };
}

const MAX_DOC_CHARS = 4000;

/**
 * Builds the evidence block for a patient. Every item gets a citation key so AI answers can
 * point back to the exact record (sources are shown next to every AI output in the UI).
 */
export async function buildPatientContext(
  patientId: string,
  opts: { signedOnly?: boolean; includeDocuments?: boolean } = {}
): Promise<PatientContext> {
  const p = await db.patientProfile.findUniqueOrThrow({
    where: { id: patientId },
    include: {
      user: { select: { name: true } },
      observations: { orderBy: { takenAt: "desc" }, take: 40 },
      prescriptions: { orderBy: { createdAt: "desc" }, take: 10, include: { items: true } },
      intakeForms: { orderBy: { createdAt: "desc" }, take: 5 },
      documents: opts.includeDocuments === false ? false : { orderBy: { uploadedAt: "desc" }, take: 8 },
      imagingStudies: { orderBy: { studyDate: "desc" }, take: 8 },
      followUps: { orderBy: { createdAt: "desc" }, take: 5 },
      appointments: {
        orderBy: { scheduledAt: "desc" },
        take: 10,
        include: {
          soapNotes: { where: opts.signedOnly ? { status: "signed" } : { status: { not: "rejected" } }, orderBy: { version: "desc" }, take: 1 },
          doctor: { include: { user: { select: { name: true } } } },
        },
      },
    },
  });

  const sources: SourceRef[] = [];
  const lines: string[] = [];
  const cite = (prefix: string, type: SourceRef["type"], refId: string, label: string) => {
    const id = `${prefix}-${sources.filter((s) => s.type === type).length + 1}`;
    sources.push({ id, type, refId, label });
    return id;
  };

  const profile = {
    name: p.user.name,
    age: ageFrom(p.dateOfBirth),
    gender: p.gender,
    allergies: strArray(p.allergies),
    chronicConditions: strArray(p.chronicConditions),
    currentMedications: strArray(p.currentMedications),
  };
  const pid = cite("PROFILE", "profile", p.id, "Patient profile");
  lines.push(
    `[${pid}] Patient: ${profile.age}y ${profile.gender}. Allergies: ${profile.allergies.join(", ") || "none recorded"}. ` +
      `Chronic conditions: ${profile.chronicConditions.join(", ") || "none recorded"}. ` +
      `Current medications: ${profile.currentMedications.join(", ") || "none recorded"}.`
  );

  for (const o of p.observations) {
    const id = cite("OBS", "observation", o.id, `${o.label} ${o.value}${o.unit ? " " + o.unit : ""} (${o.takenAt.toISOString().slice(0, 10)})`);
    lines.push(`[${id}] ${o.takenAt.toISOString().slice(0, 10)} ${o.label}: ${o.value} ${o.unit ?? ""} (source: ${o.source}${o.verified ? ", verified" : ", UNVERIFIED"})`);
  }
  for (const a of p.appointments) {
    const note = a.soapNotes[0];
    if (!note) continue;
    const id = cite("SOAP", "soap", note.id, `Visit note ${a.scheduledAt.toISOString().slice(0, 10)} (${note.status})`);
    lines.push(
      `[${id}] Visit ${a.scheduledAt.toISOString().slice(0, 10)} with ${a.doctor.user.name} (${a.doctor.specialty}), note status ${note.status}:\n` +
        `S: ${note.subjective}\nO: ${note.objective}\nA: ${note.assessment}\nP: ${note.plan}`
    );
  }
  for (const rx of p.prescriptions) {
    const id = cite("RX", "prescription", rx.id, `Prescription ${rx.createdAt.toISOString().slice(0, 10)}`);
    lines.push(
      `[${id}] Prescription ${rx.createdAt.toISOString().slice(0, 10)}: ` +
        rx.items.map((i) => `${i.medication} ${i.dosage}, ${i.frequency}, ${i.durationDays} days${i.instructions ? ` (${i.instructions})` : ""}`).join("; ") +
        (rx.notes ? `. Notes: ${rx.notes}` : "")
    );
  }
  for (const f of p.followUps) {
    const id = cite("FU", "followup", f.id, "Follow-up plan");
    lines.push(`[${id}] Follow-up: ${f.instructions}${f.dueDate ? ` (due ${f.dueDate.toISOString().slice(0, 10)})` : ""}`);
  }
  for (const i of p.intakeForms) {
    const id = cite("INTAKE", "intake", i.id, `Intake ${i.createdAt.toISOString().slice(0, 10)}`);
    lines.push(`[${id}] Patient intake (${i.createdAt.toISOString().slice(0, 10)}): ${i.structuredComplaint || i.rawText}`);
  }
  if (Array.isArray(p.documents)) {
    for (const d of p.documents) {
      if (!d.extractedText) continue;
      const id = cite("DOC", "document", d.id, d.name);
      const text = d.extractedText.length > MAX_DOC_CHARS ? d.extractedText.slice(0, MAX_DOC_CHARS) + " …[truncated]" : d.extractedText;
      lines.push(`[${id}] Document "${d.name}" (${d.type}${d.isExternal ? ", EXTERNAL" : ""}): ${text}`);
    }
  }
  for (const s of p.imagingStudies) {
    const id = cite("IMG", "imaging", s.id, `${s.modality} ${s.description}`);
    lines.push(`[${id}] Imaging ${s.studyDate.toISOString().slice(0, 10)} ${s.modality} ${s.description}${s.reportText ? `. Report: ${s.reportText}` : ""}`);
  }

  return { text: lines.join("\n"), sources, profile };
}

export function pickSources(all: SourceRef[], ids: string[]): SourceRef[] {
  const set = new Set(ids);
  return all.filter((s) => set.has(s.id));
}
