// T-087: imaging orders. Shared rules (no server code), so the doctor's form can show the same
// warnings the server records. Warnings inform the doctor; they never block the order.
export const IMAGING_MODALITIES = ["CR", "CT", "MR", "US", "MG", "NM", "DX"] as const;
export type Modality = (typeof IMAGING_MODALITIES)[number];
export const MODALITY_LABEL: Record<Modality, { en: string; ar: string }> = {
  CR: { en: "X-ray", ar: "أشعة عادية" },
  DX: { en: "Digital X-ray", ar: "أشعة رقمية" },
  CT: { en: "CT scan", ar: "أشعة مقطعية" },
  MR: { en: "MRI", ar: "رنين مغناطيسي" },
  US: { en: "Ultrasound", ar: "سونار" },
  MG: { en: "Mammogram", ar: "ماموجرام" },
  NM: { en: "Nuclear scan", ar: "مسح ذري" },
};
export const IMAGING_STATUS = ["requested", "done", "reported", "cancelled"] as const;
export type ImagingStatus = (typeof IMAGING_STATUS)[number];

/** Modalities that use ionising radiation. */
const RADIATION: Modality[] = ["CR", "DX", "CT", "MG", "NM"];

export interface ImagingWarning { level: "high" | "caution" | "info"; code: string; message: string; messageAr: string }

export interface ImagingSafetyInput {
  modality: Modality;
  contrast: boolean;
  allergies: string[];
  conditions: string[];
  medications: string[];
  egfr: number | null;
  gender: string;
  ageYears: number;
}

const has = (list: string[], words: string[]) => list.some((x) => words.some((w) => x.toLocaleLowerCase().includes(w)));

export function imagingSafety(x: ImagingSafetyInput): ImagingWarning[] {
  const w: ImagingWarning[] = [];
  const usesContrast = x.contrast && (x.modality === "CT" || x.modality === "MR");
  if (usesContrast) {
    if (has(x.allergies, ["contrast", "iodine", "iodinated", "gadolinium", "صبغة", "يود"])) {
      w.push({ level: "high", code: "contrast_allergy", message: "Recorded allergy to contrast or iodine.", messageAr: "المريض عنده حساسية مسجلة من الصبغة أو اليود." });
    }
    if (x.egfr != null && x.egfr < 30) {
      w.push({ level: "high", code: "low_egfr", message: `eGFR ${x.egfr}: contrast carries a high kidney risk.`, messageAr: `وظائف الكلى ضعيفة (eGFR ${x.egfr}): الصبغة خطر على الكلى.` });
    } else if (x.egfr != null && x.egfr < 45 && x.modality === "CT") {
      w.push({ level: "caution", code: "reduced_egfr", message: `eGFR ${x.egfr}: consider hydration and the lowest contrast dose.`, messageAr: `وظائف الكلى أقل من الطبيعي (eGFR ${x.egfr}): محتاج ترطيب وأقل جرعة صبغة.` });
    } else if (x.egfr == null && (x.ageYears >= 65 || has(x.conditions, ["kidney", "renal", "ckd", "كلى", "كلوي"]) || has(x.conditions, ["diabet", "سكر"]))) {
      w.push({ level: "caution", code: "no_recent_creatinine", message: "No creatinine in the last 6 months: check kidney function before contrast.", messageAr: "مفيش تحليل كرياتينين في آخر 6 شهور: اعمل وظائف كلى قبل الصبغة." });
    }
    if (x.modality === "CT" && has(x.medications, ["metformin", "glucophage", "cidophage", "ميتفورمين"]) && (x.egfr == null || x.egfr < 45)) {
      w.push({ level: "caution", code: "metformin", message: "Takes metformin: consider holding it for 48 hours after iodinated contrast.", messageAr: "بياخد ميتفورمين: ممكن يوقفه 48 ساعة بعد الصبغة." });
    }
  }
  if (x.modality === "MR" && has(x.conditions, ["pacemaker", "defibrillator", "icd", "cochlear", "منظم", "قوقعة"])) {
    w.push({ level: "high", code: "mri_implant", message: "Recorded cardiac device or implant: confirm it is MRI-safe.", messageAr: "عنده جهاز أو زرعة مسجلة: اتأكد إنها آمنة مع الرنين." });
  }
  if (RADIATION.includes(x.modality)) {
    if (has(x.conditions, ["pregnan", "حامل", "حمل"])) {
      w.push({ level: "high", code: "pregnancy", message: "Recorded pregnancy: radiation exposure; consider ultrasound or MRI.", messageAr: "حامل: الأشعة فيها إشعاع، فكر في سونار أو رنين." });
    } else if (x.gender === "female" && x.ageYears >= 12 && x.ageYears <= 50) {
      w.push({ level: "info", code: "confirm_not_pregnant", message: "Confirm she is not pregnant before the scan.", messageAr: "اتأكد إنها مش حامل قبل الأشعة." });
    }
  }
  return w;
}

export function imagingOrderNumber(seq: number, now = new Date()): string {
  const yy = String(now.getUTCFullYear()).slice(2);
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `IMG-${yy}${mm}-${String(seq).padStart(4, "0")}`;
}

/** Plain preparation notes for the patient (the safety warnings stay with the doctor). */
export function patientPrep(modality: Modality, contrast: boolean): string[] {
  const out: string[] = [];
  if (contrast) out.push("صايم 4 ساعات قبل الأشعة، وهات آخر تحليل وظائف كلى معاك.");
  if (modality === "MR") out.push("قول للفني لو عندك أي جهاز أو معدن في جسمك، وشيل أي حاجة معدن قبل ما تدخل.");
  if (modality === "US") out.push("لو السونار على البطن: صايم 6 ساعات. لو على الحوض: اشرب مية ومتدخلش الحمام قبلها.");
  if (RADIATION.includes(modality)) out.push("لو في احتمال حمل، قولي للدكتور أو الفني قبل الأشعة.");
  out.push("هات الطلب ده ورقم الطلب معاك.");
  return out;
}
