// Offline rule-based stand-ins for the AI services. They let the platform run end-to-end
// without an API key and make demos deterministic. Real outputs come from Claude.

export const SPECIALTIES = ["Internal Medicine", "Cardiology", "Orthopedics", "Dermatology", "Pediatrics"] as const;

const RED_FLAGS: { words: string[]; flag: string; re?: RegExp }[] = [
  { words: ["chest pain", "ألم في الصدر", "وجع في صدري", "وجع في الصدر", "صدري بيوجعني", "ضغط على صدري"], flag: "Chest pain", re: /(chest.{0,20}(pain|tight|pressure))|((pain|tight|pressure).{0,20}chest)|((الم|وجع|ضغط|تقل|كتمه|نغزه).{0,25}صدر)|(صدر.{0,25}(الم|وجع|بيوجع|تقل|تقيل|كتمه|ضاغط))/ },
  { words: ["shortness of breath", "can't breathe", "ضيق تنفس", "مش قادر اتنفس", "نهجان", "مخنوق"], flag: "Shortness of breath", re: /((ضيق|كتمه|صعوبه).{0,15}(نفس|تنفس))|(مش (قادر|عارف) (ا)?تنفس)|(breath(less|ing difficult))/ },
  { words: ["faint", "passed out", "اغمي", "أغمى", "اغماء", "إغماء", "وقعت من طولي"], flag: "Loss of consciousness" },
  { words: ["weakness one side", "numb", "تنميل", "شلل", "وشي اتعوج", "مش عارف اتكلم", "لساني تقيل"], flag: "Possible stroke signs" },
  { words: ["bleeding", "نزيف", "دم كتير", "بترجع دم", "برازي اسود"], flag: "Significant bleeding" },
  { words: ["suicide", "kill myself", "انتحار", "عايز اموت", "أنهي حياتي"], flag: "Self-harm risk" },
  { words: ["seizure", "تشنج", "تشنجات"], flag: "Seizure" },
  { words: ["worst headache", "اسوأ صداع", "صداع فظيع مفاجئ"], flag: "Sudden severe headache" },
  { words: ["high fever", "حرارة 40", "سخونية عالية", "حرارة عالية جدا"], flag: "High fever" },
];

const SPECIALTY_WORDS: { words: string[]; specialty: (typeof SPECIALTIES)[number] }[] = [
  { words: ["heart", "palpitation", "chest", "قلب", "خفقان", "صدر", "ضغطي عالي", "ضغط عالي"], specialty: "Cardiology" },
  { words: ["skin", "rash", "itch", "acne", "جلد", "حكة", "هرش", "طفح", "حبوب", "اكزيما", "شعر بيقع"], specialty: "Dermatology" },
  { words: ["bone", "joint", "knee", "back pain", "fracture", "عظم", "مفصل", "ركبة", "ركبتي", "ضهر", "ظهر", "كسر", "رقبة"], specialty: "Orthopedics" },
  { words: ["child", "baby", "my son", "my daughter", "طفل", "ابني", "بنتي", "رضيع", "عيل"], specialty: "Pediatrics" },
];

// Normalise Arabic spelling variants (أ/إ/آ→ا, ة→ه, ى→ي, strip diacritics) so keyword rules match real text.
const lc = (s: string) =>
  s.toLowerCase().replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");

export function mockTriage(text: string) {
  const t = lc(text);
  const redFlags = RED_FLAGS.filter((r) => r.words.some((w) => t.includes(lc(w))) || (r.re?.test(t) ?? false)).map((r) => r.flag);
  const spec = SPECIALTY_WORDS.find((s) => s.words.some((w) => t.includes(lc(w))))?.specialty ?? "Internal Medicine";
  const emergency = redFlags.some((f) => ["Chest pain", "Shortness of breath", "Loss of consciousness", "Possible stroke signs", "Significant bleeding", "Self-harm risk", "Seizure", "Sudden severe headache"].includes(f));
  const urgency = emergency ? "emergency" : redFlags.length ? "urgent" : /(أيام|يومين|اسبوع|week|days)/.test(t) ? "routine" : "routine";
  return {
    specialty: redFlags.includes("Chest pain") ? "Cardiology" : spec,
    urgency,
    redFlags,
    adviceAr: emergency
      ? "الأعراض اللي بتوصفها ممكن تكون خطيرة. من فضلك روح أقرب طوارئ فورًا أو اتصل بالإسعاف 123. الكشف أونلاين مش مناسب للحالة دي."
      : urgency === "urgent"
      ? "يفضل تحجز أقرب ميعاد متاح النهارده أو بكرة، ولو الأعراض زادت روح الطوارئ."
      : "تقدر تحجز ميعاد عادي مع التخصص المقترح. سجل أعراضك في نموذج الشكوى قبل الزيارة عشان الدكتور يكون جاهز.",
    reasoning: redFlags.length ? `Matched red-flag keywords: ${redFlags.join(", ")}` : `Matched specialty keywords for ${spec}`,
    followUpQuestionsAr: ["من إمتى بدأت الأعراض؟", "هل فيه سخونية؟", "هل بتاخد أي أدوية حاليًا؟"],
    confidence: redFlags.length ? 0.7 : 0.55,
  };
}

export function mockIntake(raw: string) {
  const text = raw.trim();
  const duration = text.match(/(\d+|يومين|اسبوع|أسبوع|شهر)\s*(يوم|أيام|ايام|days?|weeks?|اسابيع|أسابيع)?/i)?.[0] ?? "Not stated";
  return {
    chiefComplaint: text.slice(0, 160),
    onset: "As described by patient",
    duration,
    severity: /(شديد|جامد|فظيع|severe)/i.test(text) ? "Severe (patient-reported)" : "Not stated",
    associatedSymptoms: [] as string[],
    relevantHistory: "",
    structuredText: `Chief complaint: ${text.slice(0, 160)}\nDuration: ${duration}\nSeverity: ${/(شديد|جامد|فظيع|severe)/i.test(text) ? "severe" : "not stated"}`,
    confidence: 0.5,
  };
}

const ICD: { words: string[]; code: string; description: string }[] = [
  { words: ["hypertension", "high blood pressure", "elevated bp", "ضغط"], code: "I10", description: "Essential (primary) hypertension" },
  { words: ["diabetes", "hba1c", "glucose", "سكر"], code: "E11.9", description: "Type 2 diabetes mellitus without complications" },
  { words: ["headache", "صداع"], code: "R51.9", description: "Headache, unspecified" },
  { words: ["cough", "كحة"], code: "R05.9", description: "Cough, unspecified" },
  { words: ["upper respiratory", "uri", "viral"], code: "J06.9", description: "Acute upper respiratory infection, unspecified" },
  { words: ["wheeze", "asthma", "reactive airway"], code: "J45.909", description: "Unspecified asthma, uncomplicated" },
  { words: ["cholesterol", "ldl", "dyslipid"], code: "E78.5", description: "Hyperlipidemia, unspecified" },
  { words: ["fever", "سخونية"], code: "R50.9", description: "Fever, unspecified" },
  { words: ["chest tightness", "chest pain"], code: "R07.9", description: "Chest pain, unspecified" },
  { words: ["back pain", "ضهر"], code: "M54.50", description: "Low back pain, unspecified" },
  { words: ["rash", "dermatitis", "eczema"], code: "L30.9", description: "Dermatitis, unspecified" },
];

export function mockIcd(text: string) {
  const t = lc(text);
  return ICD.filter((i) => i.words.some((w) => t.includes(w)))
    .slice(0, 4)
    .map((i) => ({ code: i.code, description: i.description, confidence: 0.5 }));
}

export function mockSoap(transcript: string, intake: string, doctorNotes: string) {
  const all = `${intake}\n${transcript}\n${doctorNotes}`;
  return {
    subjective: intake ? `Patient reports: ${intake}` : "Patient history as discussed during the consultation.",
    objective: doctorNotes ? `Doctor notes: ${doctorNotes}` : "No examination findings recorded — please complete.",
    assessment: "[Draft] Assessment to be completed by the treating physician.",
    plan: "[Draft] Plan to be completed by the treating physician.",
    icd10: mockIcd(all),
    missingInfo: ["Vital signs", "Examination findings"],
    confidence: 0.4,
  };
}

export const LAB_PATTERNS: { code: string; label: string; unit: string; re: RegExp }[] = [
  { code: "hba1c", label: "HbA1c", unit: "%", re: /hba1c[^\d]{0,15}(\d+(?:\.\d+)?)/i },
  { code: "glucose", label: "Blood glucose", unit: "mg/dL", re: /(?:fasting )?glucose[^\d]{0,15}(\d+(?:\.\d+)?)/i },
  { code: "ldl", label: "LDL", unit: "mg/dL", re: /ldl[^\d]{0,15}(\d+(?:\.\d+)?)/i },
  { code: "total_cholesterol", label: "Total cholesterol", unit: "mg/dL", re: /total cholesterol[^\d]{0,15}(\d+(?:\.\d+)?)/i },
  { code: "creatinine", label: "Creatinine", unit: "mg/dL", re: /creatinine[^\d]{0,15}(\d+(?:\.\d+)?)/i },
  { code: "hemoglobin", label: "Hemoglobin", unit: "g/dL", re: /(?:hemoglobin|hb)\b[^\d]{0,15}(\d+(?:\.\d+)?)/i },
  { code: "bp_systolic", label: "Systolic BP", unit: "mmHg", re: /(?:bp|blood pressure)[^\d]{0,15}(\d{2,3})\s*\/\s*\d{2,3}/i },
  { code: "bp_diastolic", label: "Diastolic BP", unit: "mmHg", re: /(?:bp|blood pressure)[^\d]{0,15}\d{2,3}\s*\/\s*(\d{2,3})/i },
];

export function mockExtract(text: string | null, fileName: string) {
  const values = text
    ? LAB_PATTERNS.flatMap((p) => {
        const m = text.match(p.re);
        return m ? [{ code: p.code, label: p.label, value: Number(m[1]), unit: p.unit, date: null as string | null }] : [];
      })
    : [];
  return {
    documentKind: /x-?ray|ct|mri|اشعة|أشعة/i.test(fileName) ? "imaging_report" : values.length ? "lab_result" : "other",
    summary: text ? `Text document "${fileName}" with ${values.length} recognised value(s).` : `Scanned file "${fileName}" — OCR needs the AI provider (set ANTHROPIC_API_KEY).`,
    extractedText: text ?? "",
    values,
    isExternalReport: false,
    confidence: text ? 0.6 : 0.1,
  };
}
