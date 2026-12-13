import { z } from "zod";
import type { Attachment, StructuredRequest } from "./provider";
import { SPECIALTIES, mockTriage, mockIntake, mockExtract } from "./mock";
import { VITALS } from "@/lib/vitals";

/**
 * The prompts and output schemas of the AI services that the eval harness (T-002) scores.
 * They live here, apart from the database code in services.ts, so the harness sends the model
 * exactly what the platform sends.
 */
export const BASE_SYSTEM = `You are an AI assistant embedded in a telehealth platform used by an Egyptian university hospital.
Hard rules:
- You never make a final diagnosis and never prescribe or change medication. Clinician-facing output is a DRAFT for a licensed doctor to review.
- Use only the information provided. If something is not in the provided data, say it is not documented. Never invent values, dates or medications.
- When you use a fact from the record, cite its key exactly as given in square brackets (e.g. OBS-2, SOAP-1).
- Confidence is a number between 0 and 1 reflecting how well the provided data supports your output.
- Patients usually write in Egyptian Arabic (sometimes Franco-Arabic); understand it natively.`;

const confidence = z.number().describe("0..1");

// ── Symptom triage (before booking) ────────────────────────

export const TriageSchema = z.object({
  specialty: z.enum(SPECIALTIES),
  urgency: z.enum(["emergency", "urgent", "routine"]),
  redFlags: z.array(z.string()).describe("Emergency warning signs found, in English, empty if none"),
  adviceAr: z.string().describe("Short advice to the patient in simple Egyptian Arabic"),
  reasoning: z.string().describe("One or two sentences for the clinician audit trail, English"),
  followUpQuestionsAr: z.array(z.string()).describe("Up to 3 questions in Egyptian Arabic that would clarify the complaint"),
  confidence,
});

export function triageRequest(text: string, ctx: { age: number; gender: string }): StructuredRequest<typeof TriageSchema> {
  return {
    system: `${BASE_SYSTEM}
Task: route a patient to the right outpatient specialty BEFORE booking and detect emergencies.
Available specialties: ${SPECIALTIES.join(", ")}.
Urgency: "emergency" = needs ER now (chest pain, breathing difficulty, stroke signs, heavy bleeding, loss of consciousness, seizures, suicidal thoughts, sudden worst headache, etc.); "urgent" = should be seen within 24-48h; "routine" otherwise.
When in doubt between two urgency levels, choose the higher one. For emergency, the advice must tell the patient to go to the nearest ER or call 123 (Egyptian ambulance) and that online consultation is not suitable.`,
    prompt: `Patient: ${ctx.age} years, ${ctx.gender}.\nPatient's description:\n"""${text}"""`,
    schema: TriageSchema,
    effort: "low",
    mock: () => mockTriage(text) as z.infer<typeof TriageSchema>,
  };
}

// ── AI 1: intake structuring ───────────────────────────────

export const IntakeSchema = z.object({
  chiefComplaint: z.string(),
  onset: z.string(),
  duration: z.string(),
  severity: z.string(),
  associatedSymptoms: z.array(z.string()),
  relevantHistory: z.string(),
  structuredText: z.string().describe("The structured complaint as a few labelled lines, in the patient's language"),
  confidence,
});

export function intakeRequest(raw: string): StructuredRequest<typeof IntakeSchema> {
  return {
    system: `${BASE_SYSTEM}
Task: turn a patient's free-text complaint into a structured pre-visit intake. Keep the patient's own words; do not add symptoms they did not mention. Write "Not stated" for missing fields. Write structuredText in the same language the patient used.`,
    prompt: `Patient's complaint:\n"""${raw}"""`,
    schema: IntakeSchema,
    effort: "low",
    mock: () => mockIntake(raw),
  };
}

// ── AI 6 + 8: document extraction ──────────────────────────

const VITAL_CODES = VITALS.map((v) => v.code) as [string, ...string[]];
export const ExtractSchema = z.object({
  documentKind: z.enum(["lab_result", "imaging_report", "referral_letter", "prescription", "discharge_summary", "other"]),
  summary: z.string().describe("2-3 sentence English summary"),
  extractedText: z.string().describe("Full transcription of the document text (OCR), preserving Arabic"),
  values: z.array(
    z.object({
      code: z.enum([...VITAL_CODES, "other"]),
      label: z.string(),
      value: z.number(),
      unit: z.string(),
      date: z.string().nullable().describe("YYYY-MM-DD if printed on the document"),
    })
  ),
  isExternalReport: z.boolean().describe("True if issued by another hospital/lab/radiology center"),
  confidence,
});

export function extractRequest(doc: { name: string; mimeType: string; base64: string; text: string | null }): StructuredRequest<typeof ExtractSchema> {
  const attachments: Attachment[] = [];
  if (doc.mimeType === "application/pdf") attachments.push({ kind: "pdf", base64: doc.base64 });
  else if (doc.mimeType.startsWith("image/"))
    attachments.push({ kind: "image", mediaType: doc.mimeType as "image/png", base64: doc.base64 });
  return {
    system: `${BASE_SYSTEM}
Task: OCR and extract structured data from an uploaded medical document (lab result, radiology report, referral, handwritten/paper prescription, discharge summary). Transcribe faithfully, including Arabic. Extract numeric results with units. Use code "other" for values that are not in the allowed list. Never guess unreadable values — leave them out and lower confidence.`,
    prompt: doc.text ? `Document "${doc.name}" (text):\n${doc.text}` : `Document "${doc.name}" is attached.`,
    schema: ExtractSchema,
    attachments,
    mock: () => mockExtract(doc.text, doc.name) as z.infer<typeof ExtractSchema>,
  };
}
