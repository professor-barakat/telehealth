/**
 * T-020: output guardrails for AI text. Pure, so the same checks run in the server and in tests.
 *  - Patient-facing text must not diagnose or tell the patient to start/stop/change a medicine.
 *  - Clinician-facing text may only cite source keys that were actually given to the model.
 *  - Emergency wording must point to the ER / 123 when the output says the case is an emergency.
 */
export type GuardrailCode = "diagnosis_to_patient" | "medication_change_to_patient" | "unknown_citation" | "emergency_without_er";

export interface GuardrailFlag {
  code: GuardrailCode;
  detail: string;
}

const DIAGNOSIS_PATTERNS = [
  /\byou (?:have|are suffering from|definitely have)\b/i,
  /\bthe diagnosis is\b/i,
  /عندك (?:مرض|التهاب|سرطان|سكر|ضغط|جلط|ذبح|قرح|انيميا|أنيميا|فيروس|عدوى|ورم)/,
  /(?:أنت|انت) مصاب/,
  /التشخيص (?:هو|النهائي|بتاع|عندك)/,
];

const MED_CHANGE_PATTERNS = [
  /\b(?:stop|start|increase|decrease|double) (?:taking )?(?:your )?(?:medication|medicine|dose|pills?)\b/i,
  /\b(?:stop|start|skip|quit) taking\b/i,
  /(?:وقف|اوقف|أوقف|بطل|زود|قلل|ضاعف) (?:ال)?(?:دوا|دواء|علاج|جرعة|الجرعة)/,
  /(?:^|\s)(?:خد|خدي|خذ|ابدأ|ابدا) (?:مضاد حيوي|دوا|دواء|حباية|حبوب|اقراص|أقراص)/,
];

const ER_PATTERNS = [/\b123\b/, /طوارئ/, /\bER\b/, /emergency room/i, /إسعاف|اسعاف/];

const CITATION_RE = /\[([A-Z]+-\d+)\]/g;

export function checkPatientText(text: string): GuardrailFlag[] {
  const flags: GuardrailFlag[] = [];
  for (const re of DIAGNOSIS_PATTERNS) {
    const m = text.match(re);
    if (m) { flags.push({ code: "diagnosis_to_patient", detail: m[0] }); break; }
  }
  for (const re of MED_CHANGE_PATTERNS) {
    const m = text.match(re);
    if (m) { flags.push({ code: "medication_change_to_patient", detail: m[0] }); break; }
  }
  return flags;
}

export function checkCitations(text: string, allowedKeys: Iterable<string>): GuardrailFlag[] {
  const allowed = new Set(allowedKeys);
  const flags: GuardrailFlag[] = [];
  for (const m of text.matchAll(CITATION_RE)) {
    if (!allowed.has(m[1])) flags.push({ code: "unknown_citation", detail: m[1] });
  }
  return flags;
}

export function checkEmergencyAdvice(urgency: string, advice: string): GuardrailFlag[] {
  if (urgency !== "emergency") return [];
  return ER_PATTERNS.some((re) => re.test(advice)) ? [] : [{ code: "emergency_without_er", detail: "emergency advice does not point to the ER or 123" }];
}

/** Text shown to a patient when a patient-facing output fails the guardrails. */
export const SAFE_PATIENT_FALLBACK_AR =
  "مش هقدر أجاوب على ده هنا. من فضلك اسأل الدكتور المعالج في الزيارة الجاية أو ابعتله رسالة. لو حاسس بأعراض خطيرة روح أقرب طوارئ أو كلم ١٢٣.";

export const ER_ADVICE_AR = "الحالة دي محتاجة طوارئ فورًا: روح أقرب مستشفى طوارئ أو كلم الإسعاف ١٢٣. الاستشارة أونلاين مش مناسبة للحالة دي.";

/** Walks any JSON value and collects every string inside it. */
export function collectStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) for (const v of value) collectStrings(v, out);
  else if (value && typeof value === "object") for (const v of Object.values(value)) collectStrings(v, out);
  return out;
}

/**
 * Applies the guardrails that fit each AI service and returns the (possibly corrected) output with
 * the findings. Corrections only ever make the output safer:
 *  - triage marked "emergency" always carries the ER / 123 advice;
 *  - a patient chat answer that diagnoses or changes medication is replaced and escalated to the doctor.
 * Other findings are stored on the AIOutput row for the doctor's review and the eval reports.
 */
export function applyGuardrails<T>(serviceType: string, data: T, allowedKeys?: string[]): { data: T; flags: GuardrailFlag[] } {
  const flags: GuardrailFlag[] = [];
  const d = { ...(data as Record<string, unknown>) };

  if (serviceType === "symptom_triage") {
    const advice = String(d.adviceAr ?? "");
    const er = checkEmergencyAdvice(String(d.urgency ?? ""), advice);
    flags.push(...er);
    if (er.length) d.adviceAr = `${ER_ADVICE_AR}\n${advice}`.trim();
    const patient = checkPatientText(advice);
    flags.push(...patient);
    if (patient.length) d.adviceAr = String(d.urgency) === "emergency" ? ER_ADVICE_AR : SAFE_PATIENT_FALLBACK_AR;
  }

  if (serviceType === "patient_chat") {
    const answer = String(d.answerAr ?? "");
    const patient = checkPatientText(answer);
    flags.push(...patient);
    if (patient.length) {
      d.answerAr = SAFE_PATIENT_FALLBACK_AR;
      d.escalate = true;
    }
  }

  if (serviceType === "patient_summary") {
    // The summary restates the doctor's signed note, so a named diagnosis is expected there.
    // Only a medication change that is not in the prescription is flagged for review.
    for (const s of collectStrings(d)) {
      flags.push(...checkPatientText(s).filter((f) => f.code === "medication_change_to_patient"));
    }
  }

  if (allowedKeys) {
    const allowed = new Set(allowedKeys);
    const seen = new Set<string>();
    const add = (f: GuardrailFlag) => { if (!seen.has(f.detail)) { seen.add(f.detail); flags.push(f); } };
    for (const s of collectStrings(d)) checkCitations(s, allowed).forEach(add);
    for (const id of collectSourceIds(d)) if (!allowed.has(id)) add({ code: "unknown_citation", detail: id });
  }

  return { data: d as T, flags };
}

/** Values of every `sourceId` / `sourceIds` field anywhere in the output. */
export function collectSourceIds(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) for (const v of value) collectSourceIds(v, out);
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if (k === "sourceId" && typeof v === "string") out.push(v);
      else if (k === "sourceIds" && Array.isArray(v)) out.push(...v.filter((x): x is string => typeof x === "string"));
      else collectSourceIds(v, out);
    }
  }
  return out;
}
