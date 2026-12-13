// Default terminology map: the lab / vital-sign names Egyptian hospitals and labs use internally
// -> LOINC code + the Observation.code the platform uses everywhere else.
// A hospital can override or extend this per tenant with CodeMapping rows.

export interface StandardCode {
  loinc: string;
  platformCode: string;
  label: string;
  unit: string;
}

export const STANDARD_CODES: StandardCode[] = [
  { loinc: "1558-6", platformCode: "glucose", label: "Fasting blood glucose", unit: "mg/dL" },
  { loinc: "2345-7", platformCode: "glucose_random", label: "Random blood glucose", unit: "mg/dL" },
  { loinc: "4548-4", platformCode: "hba1c", label: "HbA1c", unit: "%" },
  { loinc: "718-7", platformCode: "hemoglobin", label: "Hemoglobin", unit: "g/dL" },
  { loinc: "6690-2", platformCode: "wbc", label: "WBC count", unit: "10^3/uL" },
  { loinc: "777-3", platformCode: "platelets", label: "Platelets", unit: "10^3/uL" },
  { loinc: "2160-0", platformCode: "creatinine", label: "Creatinine", unit: "mg/dL" },
  { loinc: "3091-6", platformCode: "urea", label: "Urea", unit: "mg/dL" },
  { loinc: "1742-6", platformCode: "alt", label: "ALT (SGPT)", unit: "U/L" },
  { loinc: "1920-8", platformCode: "ast", label: "AST (SGOT)", unit: "U/L" },
  { loinc: "3016-3", platformCode: "tsh", label: "TSH", unit: "mIU/L" },
  { loinc: "2093-3", platformCode: "cholesterol", label: "Total cholesterol", unit: "mg/dL" },
  { loinc: "2089-1", platformCode: "ldl", label: "LDL cholesterol", unit: "mg/dL" },
  { loinc: "2085-9", platformCode: "hdl", label: "HDL cholesterol", unit: "mg/dL" },
  { loinc: "2571-8", platformCode: "triglycerides", label: "Triglycerides", unit: "mg/dL" },
  { loinc: "2951-2", platformCode: "sodium", label: "Sodium", unit: "mmol/L" },
  { loinc: "2823-3", platformCode: "potassium", label: "Potassium", unit: "mmol/L" },
  { loinc: "4537-7", platformCode: "esr", label: "ESR (Westergren)", unit: "mm/h" },
  { loinc: "1989-3", platformCode: "vitamin_d", label: "25-OH Vitamin D3", unit: "ng/mL" },
  { loinc: "8480-6", platformCode: "bp_systolic", label: "Systolic blood pressure", unit: "mmHg" },
  { loinc: "8462-4", platformCode: "bp_diastolic", label: "Diastolic blood pressure", unit: "mmHg" },
  { loinc: "8867-4", platformCode: "heart_rate", label: "Heart rate", unit: "bpm" },
  { loinc: "59408-5", platformCode: "spo2", label: "SpO2", unit: "%" },
  { loinc: "8310-5", platformCode: "temperature", label: "Body temperature", unit: "°C" },
  { loinc: "29463-7", platformCode: "weight", label: "Body weight", unit: "kg" },
];

/** Local names / abbreviations (Arabic + English) -> LOINC. Keys are normalized with aliasKey(). */
const ALIASES: Record<string, string> = {
  fbs: "1558-6", "fasting glucose": "1558-6", "fasting blood sugar": "1558-6", "سكر صايم": "1558-6", "سكر صائم": "1558-6",
  rbs: "2345-7", "random blood sugar": "2345-7", "سكر عشوائي": "2345-7", glucose: "2345-7",
  hba1c: "4548-4", a1c: "4548-4", "سكر تراكمي": "4548-4", "glycated hemoglobin": "4548-4",
  hb: "718-7", hgb: "718-7", hemoglobin: "718-7", haemoglobin: "718-7", "هيموجلوبين": "718-7",
  wbc: "6690-2", tlc: "6690-2", "كرات دم بيضاء": "6690-2",
  plt: "777-3", platelets: "777-3", "صفائح": "777-3",
  creat: "2160-0", creatinine: "2160-0", "s creatinine": "2160-0", "كرياتينين": "2160-0",
  urea: "3091-6", "يوريا": "3091-6",
  alt: "1742-6", sgpt: "1742-6", ast: "1920-8", sgot: "1920-8",
  tsh: "3016-3",
  chol: "2093-3", cholesterol: "2093-3", "total cholesterol": "2093-3", "كوليسترول": "2093-3",
  ldl: "2089-1", hdl: "2085-9", tg: "2571-8", triglycerides: "2571-8", "دهون ثلاثية": "2571-8",
  na: "2951-2", sodium: "2951-2", k: "2823-3", potassium: "2823-3",
  sbp: "8480-6", systolic: "8480-6", dbp: "8462-4", diastolic: "8462-4",
  hr: "8867-4", pulse: "8867-4", "نبض": "8867-4",
  spo2: "59408-5", "o2 sat": "59408-5", temp: "8310-5", temperature: "8310-5", "حرارة": "8310-5",
  weight: "29463-7", wt: "29463-7", "وزن": "29463-7",
};

export function aliasKey(s: string): string {
  return s.toLowerCase().replace(/[()_\-.:]/g, " ").replace(/\s+/g, " ").trim();
}

export function byLoinc(loinc: string): StandardCode | undefined {
  return STANDARD_CODES.find((c) => c.loinc === loinc);
}

export interface HospitalCodeMapping {
  localCode: string;
  standardCode: string;
  platformCode: string;
  label: string;
  unit?: string | null;
}

/** Resolves a hospital-local lab code: tenant mapping first, then a LOINC given directly, then built-in aliases. */
export function resolveCode(
  localCode: string,
  hospitalMappings: HospitalCodeMapping[] = [],
  explicitLoinc?: string
): StandardCode | null {
  const key = aliasKey(localCode);
  const own = hospitalMappings.find((m) => aliasKey(m.localCode) === key);
  if (own) return { loinc: own.standardCode, platformCode: own.platformCode, label: own.label, unit: own.unit ?? "" };
  if (explicitLoinc) {
    const std = byLoinc(explicitLoinc);
    if (std) return std;
  }
  const direct = byLoinc(localCode.trim());
  if (direct) return direct;
  const loinc = ALIASES[key];
  return loinc ? byLoinc(loinc) ?? null : null;
}

export const MODALITIES: Record<string, string> = {
  CR: "Computed radiography (X-ray)", DX: "Digital X-ray", CT: "CT", MR: "MRI", US: "Ultrasound",
  MG: "Mammography", NM: "Nuclear medicine", PT: "PET", XA: "Angiography", RF: "Fluoroscopy", OT: "Other",
};

const MODALITY_ALIASES: Record<string, string> = {
  "x-ray": "CR", xray: "CR", "اشعه عاديه": "CR", "أشعة عادية": "CR", ct: "CT", "مقطعيه": "CT", "مقطعية": "CT",
  mri: "MR", mr: "MR", "رنين": "MR", us: "US", "سونار": "US", ultrasound: "US", "موجات صوتيه": "US",
  mammo: "MG", mammography: "MG", "ماموجرام": "MG",
};

export function normalizeModality(input: string | undefined): string | null {
  if (!input) return null;
  const s = input.trim();
  if (MODALITIES[s.toUpperCase()]) return s.toUpperCase();
  return MODALITY_ALIASES[s.toLowerCase()] ?? null;
}
