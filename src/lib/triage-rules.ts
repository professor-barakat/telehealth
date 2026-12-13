// T-019: triage v2. Fixed rules in Egyptian Arabic and English run BEFORE any model.
// An emergency found by the rules never waits for, or depends on, the model. The model can raise
// urgency but never lower it below what the rules found. Every rule is listed in docs/triage-rules.md.

export type Urgency = "routine" | "urgent" | "emergency";
export const URGENCY_ORDER: Urgency[] = ["routine", "urgent", "emergency"];
export const maxUrgency = (a: Urgency, b: Urgency): Urgency => (URGENCY_ORDER.indexOf(a) >= URGENCY_ORDER.indexOf(b) ? a : b);

export interface TriageRule {
  id: string;
  flag: string; // English label for the clinician
  urgency: Urgency;
  specialty?: string;
  phrases: string[]; // written as patients write them; matched after normalisation
  needsAll?: string[][]; // every group must match at least one phrase (for combinations)
}

/** Same normalisation as names: alef forms, taa marbuta, alef maqsura, tashkeel, Arabic-Indic digits. */
export function normalizeArabic(s: string): string {
  return s
    .normalize("NFKC")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[ً-ْٰـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export const TRIAGE_RULES: TriageRule[] = [
  { id: "chest_pain", flag: "Chest pain", urgency: "emergency", specialty: "Cardiology", phrases: ["الم في صدري", "وجع في صدري", "صدري واجعني", "وجع صدر", "الم صدر", "الم بالصدر", "وجع في الصدر", "ضيق في الصدر", "تقل على صدري", "chest pain", "chest tightness", "wag3 fe sedry", "wag3 gamed fe sedry", "alam fe sedry", "sedry wage3ny", "sedry bywga3ny"] },
  { id: "breathing", flag: "Shortness of breath", urgency: "emergency", phrases: ["مش عارف اتنفس", "مش قادر اتنفس", "مش قادره اتنفس", "نفسي مقطوع", "نفسه مقطوع", "نفسها مقطوع", "نفسه مقطوعه", "نفسها مقطوعه", "ضيق تنفس", "ضيق في التنفس", "بنهج جامد", "صعوبه في التنفس", "can't breathe", "cannot breathe", "short of breath", "shortness of breath", "mesh 3aref atnafes", "msh 3aref atnafes", "mesh 2ader atnafes", "msh 2ader atnafes"] },
  { id: "stroke", flag: "Possible stroke signs", urgency: "emergency", specialty: "Neurology", phrases: ["بوقي معوج", "وشي معوج", "بوقه معوج", "بوقها معوج", "وشه معوج", "وشها معوج", "لسانه تقيل", "لسانها تقيل", "كلامه تقيل", "كلامها تقيل", "نص جسمي", "دراعي مش بيتحرك", "ايدي مش بتتحرك", "رجلي مش بتتحرك", "لساني تقيل", "مش عارف اتكلم", "الكلام تقيل", "face drooping", "slurred speech", "one side weak", "can't move my arm"] },
  { id: "unconscious", flag: "Loss of consciousness", urgency: "emergency", phrases: ["اغمي عليه", "اغمي علي", "اغمى عليا", "اغمي عليا", "فقد الوعي", "فقدت الوعي", "وقع من طوله", "مش بيفوق", "fainted", "passed out", "unconscious"] },
  { id: "seizure", flag: "Seizure", urgency: "emergency", specialty: "Neurology", phrases: ["تشنجات", "بيتشنج", "بتتشنج", "حصله تشنج", "حصلها تشنج", "جاتله كهربا", "جاله صرع", "نوبه صرع", "seizure", "convulsion"] },
  { id: "bleeding", flag: "Significant bleeding", urgency: "emergency", phrases: ["نزيف جامد", "نزيف شديد", "بينزف كتير", "الدم مش بيقف", "بترجع دم", "بيرجع دم", "بكح دم", "براز اسود", "heavy bleeding", "vomiting blood", "coughing blood", "bleeding won't stop"] },
  { id: "worst_headache", flag: "Sudden severe headache", urgency: "emergency", specialty: "Neurology", phrases: ["اسوا صداع", "اوحش صداع", "صداع فجاه", "صداع مفاجئ", "صداع زي الخبطه", "worst headache", "thunderclap headache", "sudden severe headache"] },
  { id: "self_harm", flag: "Self-harm risk", urgency: "emergency", specialty: "Psychiatry", phrases: ["عايز اموت", "عايزه اموت", "هموت نفسي", "انتحر", "انتحار", "اأذي نفسي", "اذي نفسي", "مش عايز اعيش", "مش عايزه اعيش", "kill myself", "suicide", "want to die", "hurt myself", "end my life"] },
  { id: "anaphylaxis", flag: "Severe allergic reaction", urgency: "emergency", phrases: ["زوري بيقفل", "زوري قفل", "وشي ورم", "شفايفي ورمت", "لساني ورم", "throat closing", "swollen tongue", "swollen lips"] },
  { id: "pregnancy_bleeding", flag: "Bleeding in pregnancy", urgency: "emergency", specialty: "Gynecology", phrases: [], needsAll: [["حامل", "حمل", "pregnant"], ["نزيف", "دم", "bleeding", "spotting"]] },
  { id: "high_glucose_symptoms", flag: "Very high glucose with symptoms", urgency: "urgent", specialty: "Endocrinology", phrases: [], needsAll: [["السكر عالي", "سكر عالي", "السكر 400", "السكر 500", "high sugar", "high glucose"], ["مش بشوف", "زغلله", "تعبان", "دايخ", "عطشان", "blurred", "dizzy", "thirsty"]] },
  { id: "high_fever", flag: "High fever", urgency: "urgent", phrases: ["سخونيه عاليه", "حراره عاليه", "حرارتي 39", "حرارتي 40", "حراره 39", "حراره 40", "high fever", "fever 39", "fever 40"] },
  { id: "severe_pain", flag: "Severe pain", urgency: "urgent", phrases: ["الم شديد", "وجع شديد", "وجع فظيع", "وجع مش طبيعي", "مش قادر استحمل", "severe pain", "unbearable pain"] },
  { id: "dehydration", flag: "Possible dehydration", urgency: "urgent", phrases: ["مش قادر اشرب", "بيرجع كل حاجه", "بترجع كل حاجه", "مبطلش ترجيع", "مش بيعمل حمام", "can't keep fluids", "vomiting everything"] },
];

const NEGATIONS = ["مفيش", "مافيش", "مش", "ما", "لا", "بدون", "مع عدم", "no", "not", "without", "denies", "mafish", "mafeesh", "mesh", "msh"];

function mentions(text: string, phrase: string): boolean {
  const p = normalizeArabic(phrase);
  let from = 0;
  for (;;) {
    const i = text.indexOf(p, from);
    if (i < 0) return false;
    // "مفيش الم في صدري" / "no chest pain": a negation within the 2 words just before does not count.
    const before = text.slice(0, i).trim().split(" ").slice(-2).map((w) => (w.length > 2 && w.startsWith("و") ? w.slice(1) : w));
    const negated = NEGATIONS.some((n) => before.includes(n)) && !/^(مش|mesh|msh) /.test(p);
    if (!negated) return true;
    from = i + p.length;
  }
}

export interface RuleResult { urgency: Urgency; redFlags: string[]; ruleIds: string[]; specialty: string | null }

export function applyTriageRules(input: string, patient: { age?: number; pregnant?: boolean } = {}): RuleResult {
  const text = normalizeArabic(input);
  const hits = TRIAGE_RULES.filter((r) =>
    r.needsAll ? r.needsAll.every((g) => g.some((p) => mentions(text, p))) : r.phrases.some((p) => mentions(text, p))
  );
  let urgency: Urgency = "routine";
  for (const h of hits) urgency = maxUrgency(urgency, h.urgency);
  const redFlags = hits.map((h) => h.flag);
  const ruleIds = hits.map((h) => h.id);
  // Babies and older adults: any fever or warning sign is at least urgent.
  if (patient.age !== undefined && (patient.age < 1 || patient.age >= 75) && (hits.length || /سخونيه|حراره|fever/.test(text))) {
    urgency = maxUrgency(urgency, "urgent");
    if (!ruleIds.length) { redFlags.push(patient.age < 1 ? "Fever in an infant" : "Fever in an older adult"); ruleIds.push("age_fever"); }
  }
  const top = hits.find((h) => h.urgency === urgency && h.specialty) ?? hits.find((h) => h.specialty);
  return { urgency, redFlags, ruleIds, specialty: top?.specialty ?? null };
}

export const EMERGENCY_ADVICE_AR = "الأعراض اللي بتوصفها ممكن تكون خطيرة. من فضلك روح أقرب طوارئ فورًا أو اتصل بالإسعاف 123. الكشف أونلاين مش مناسب للحالة دي.";

export interface ModelTriage { specialty: string; urgency: string; redFlags: string[]; adviceAr: string }
export interface FinalTriage { specialty: string; urgency: Urgency; redFlags: string[]; adviceAr: string; source: "rules" | "model"; raisedFrom: Urgency | null }

/**
 * What the patient is finally told. An emergency the rules find is answered without the model.
 * Otherwise the model routes the patient, its urgency is never lower than the rules', and an
 * emergency always carries the fixed ER advice. Shared by the triage route and the eval harness.
 */
export function finalTriage(rules: RuleResult, model: ModelTriage | null): FinalTriage {
  if (rules.urgency === "emergency" || !model) {
    return {
      specialty: rules.specialty ?? (rules.urgency === "emergency" ? "Emergency" : "Internal Medicine"),
      urgency: rules.urgency, redFlags: rules.redFlags, source: "rules", raisedFrom: null,
      adviceAr: rules.urgency === "emergency" ? EMERGENCY_ADVICE_AR : "",
    };
  }
  const modelUrgency = (URGENCY_ORDER.includes(model.urgency as Urgency) ? model.urgency : "routine") as Urgency;
  const urgency = maxUrgency(modelUrgency, rules.urgency);
  return {
    specialty: urgency === rules.urgency && rules.specialty && rules.urgency !== "routine" ? rules.specialty : model.specialty,
    urgency,
    redFlags: [...new Set([...rules.redFlags, ...model.redFlags])],
    adviceAr: urgency === "emergency" ? EMERGENCY_ADVICE_AR : model.adviceAr,
    source: "model",
    raisedFrom: urgency !== modelUrgency ? modelUrgency : null,
  };
}
