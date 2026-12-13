/**
 * Medication safety checks (allergy + interaction + duplicate therapy + age).
 *
 * This is a deterministic rule set so alerts are explainable and never depend on the AI being up.
 * It is a teaching subset covering medicines commonly prescribed in Egypt (generic + local brand names).
 * Production use requires a licensed, maintained drug knowledge base (e.g. RxNorm + DrugBank / FDB).
 */

export type Severity = "severe" | "moderate" | "minor";

export interface SafetyAlert {
  severity: Severity;
  kind: "allergy" | "interaction" | "duplicate" | "age" | "condition" | "dose";
  drugs: string[];
  message: string;
  messageAr: string;
}

interface DrugInfo {
  generic: string;
  classes: string[];
}

// name/brand (lowercase) → generic + pharmacological classes
const DRUGS: Record<string, DrugInfo> = {};
function add(names: string[], generic: string, classes: string[]) {
  for (const n of names) DRUGS[n.toLowerCase()] = { generic, classes };
}
add(["amoxicillin", "amoxil", "e-mox", "emox"], "amoxicillin", ["penicillin", "beta-lactam", "antibiotic"]);
add(["amoxicillin/clavulanate", "augmentin", "hibiotic", "megamox", "curam"], "amoxicillin-clavulanate", ["penicillin", "beta-lactam", "antibiotic"]);
add(["ampicillin", "unictam", "ampicillin/sulbactam"], "ampicillin", ["penicillin", "beta-lactam", "antibiotic"]);
add(["penicillin", "penicillin g", "retarpen", "benzathine penicillin"], "penicillin", ["penicillin", "beta-lactam", "antibiotic"]);
add(["cefuroxime", "zinnat", "zinacef"], "cefuroxime", ["cephalosporin", "beta-lactam", "antibiotic"]);
add(["ceftriaxone", "rocephin", "ceftriaxone"], "ceftriaxone", ["cephalosporin", "beta-lactam", "antibiotic"]);
add(["cefixime", "suprax", "ximacef"], "cefixime", ["cephalosporin", "beta-lactam", "antibiotic"]);
add(["azithromycin", "zithromax", "xithrone"], "azithromycin", ["macrolide", "antibiotic", "qt-prolonging"]);
add(["clarithromycin", "klacid"], "clarithromycin", ["macrolide", "antibiotic", "cyp3a4-inhibitor", "qt-prolonging"]);
add(["ciprofloxacin", "ciprobay", "cipro"], "ciprofloxacin", ["fluoroquinolone", "antibiotic", "cyp1a2-inhibitor", "qt-prolonging"]);
add(["levofloxacin", "tavanic", "levoxin"], "levofloxacin", ["fluoroquinolone", "antibiotic", "qt-prolonging"]);
add(["co-trimoxazole", "septrin", "sulfamethoxazole/trimethoprim", "bactrim"], "co-trimoxazole", ["sulfonamide", "antibiotic"]);
add(["metronidazole", "flagyl"], "metronidazole", ["nitroimidazole", "antibiotic"]);
add(["ibuprofen", "brufen", "cataflam junior", "advil"], "ibuprofen", ["nsaid"]);
add(["diclofenac", "cataflam", "voltaren", "olfen"], "diclofenac", ["nsaid"]);
add(["ketoprofen", "profenid", "ketofan"], "ketoprofen", ["nsaid"]);
add(["naproxen", "naprosyn"], "naproxen", ["nsaid"]);
add(["celecoxib", "celebrex"], "celecoxib", ["nsaid", "cox2"]);
add(["aspirin", "aspocid", "rivo", "jusprin"], "aspirin", ["nsaid", "antiplatelet", "salicylate"]);
add(["clopidogrel", "plavix"], "clopidogrel", ["antiplatelet"]);
add(["warfarin", "marevan", "coumadin"], "warfarin", ["anticoagulant", "vitamin-k-antagonist"]);
add(["rivaroxaban", "xarelto"], "rivaroxaban", ["anticoagulant", "doac"]);
add(["paracetamol", "panadol", "abimol", "cetal", "acetaminophen"], "paracetamol", ["analgesic"]);
add(["tramadol", "tramal", "amadol"], "tramadol", ["opioid", "serotonergic"]);
add(["sertraline", "lustral", "moodapex"], "sertraline", ["ssri", "serotonergic"]);
add(["fluoxetine", "prozac", "philozac"], "fluoxetine", ["ssri", "serotonergic"]);
add(["escitalopram", "cipralex", "escitalo"], "escitalopram", ["ssri", "serotonergic", "qt-prolonging"]);
add(["lisinopril", "zestril"], "lisinopril", ["ace-inhibitor", "antihypertensive"]);
add(["captopril", "capoten"], "captopril", ["ace-inhibitor", "antihypertensive"]);
add(["enalapril", "ezapril"], "enalapril", ["ace-inhibitor", "antihypertensive"]);
add(["valsartan", "diovan", "tareg"], "valsartan", ["arb", "antihypertensive"]);
add(["losartan", "cozaar"], "losartan", ["arb", "antihypertensive"]);
add(["spironolactone", "aldactone"], "spironolactone", ["potassium-sparing-diuretic"]);
add(["potassium chloride", "slow-k", "kcl"], "potassium chloride", ["potassium-supplement"]);
add(["amlodipine", "norvasc", "myodura"], "amlodipine", ["calcium-channel-blocker", "antihypertensive"]);
add(["bisoprolol", "concor"], "bisoprolol", ["beta-blocker", "antihypertensive"]);
add(["atenolol", "tenormin"], "atenolol", ["beta-blocker", "antihypertensive"]);
add(["simvastatin", "zocor"], "simvastatin", ["statin", "cyp3a4-substrate"]);
add(["atorvastatin", "lipitor", "ator"], "atorvastatin", ["statin", "cyp3a4-substrate"]);
add(["rosuvastatin", "crestor"], "rosuvastatin", ["statin"]);
add(["metformin", "glucophage", "cidophage"], "metformin", ["biguanide", "antidiabetic"]);
add(["gliclazide", "diamicron"], "gliclazide", ["sulfonylurea", "antidiabetic"]);
add(["insulin", "mixtard", "lantus", "novorapid"], "insulin", ["insulin", "antidiabetic"]);
add(["sildenafil", "viagra", "erec"], "sildenafil", ["pde5-inhibitor"]);
add(["nitroglycerin", "isosorbide dinitrate", "isosorbide mononitrate", "effox", "isordil"], "nitrate", ["nitrate"]);
add(["methotrexate", "methotrexate"], "methotrexate", ["antimetabolite"]);
add(["tizanidine", "sirdalud"], "tizanidine", ["muscle-relaxant", "cyp1a2-substrate"]);
add(["allopurinol", "zyloric"], "allopurinol", ["xanthine-oxidase-inhibitor"]);
add(["azathioprine", "imuran"], "azathioprine", ["immunosuppressant"]);
add(["omeprazole", "gastrazole", "omez"], "omeprazole", ["ppi"]);
add(["esomeprazole", "nexium"], "esomeprazole", ["ppi"]);
add(["salbutamol", "ventolin", "farcolin"], "salbutamol", ["saba", "bronchodilator"]);
add(["prednisolone", "solupred", "hostacortin"], "prednisolone", ["corticosteroid"]);
add(["digoxin", "lanoxin"], "digoxin", ["cardiac-glycoside"]);
add(["amiodarone", "cordarone"], "amiodarone", ["antiarrhythmic", "qt-prolonging"]);
add(["domperidone", "motilium"], "domperidone", ["antiemetic", "qt-prolonging"]);
add(["ondansetron", "zofran", "danset"], "ondansetron", ["antiemetic", "qt-prolonging", "serotonergic"]);

/** Allergy keyword (as patients/doctors usually write it) → classes it covers. */
const ALLERGY_CLASSES: Record<string, string[]> = {
  penicillin: ["penicillin"],
  "بنسلين": ["penicillin"],
  amoxicillin: ["penicillin"],
  "beta-lactam": ["beta-lactam"],
  cephalosporin: ["cephalosporin"],
  sulfa: ["sulfonamide"],
  sulfonamide: ["sulfonamide"],
  "سلفا": ["sulfonamide"],
  aspirin: ["salicylate", "nsaid"],
  "اسبرين": ["salicylate", "nsaid"],
  nsaid: ["nsaid"],
  nsaids: ["nsaid"],
  ibuprofen: ["nsaid"],
  diclofenac: ["nsaid"],
  macrolide: ["macrolide"],
  quinolone: ["fluoroquinolone"],
  fluoroquinolone: ["fluoroquinolone"],
  codeine: ["opioid"],
  opioid: ["opioid"],
};

interface Rule {
  a: string; // class or generic
  b: string;
  severity: Severity;
  message: string;
  messageAr: string;
}

const INTERACTIONS: Rule[] = [
  { a: "anticoagulant", b: "nsaid", severity: "severe", message: "Major bleeding risk (anticoagulant + NSAID).", messageAr: "خطر نزيف شديد (مضاد تجلط مع مسكن NSAID)." },
  { a: "anticoagulant", b: "antiplatelet", severity: "severe", message: "Additive bleeding risk (anticoagulant + antiplatelet).", messageAr: "خطر نزيف متزايد (مضاد تجلط مع مضاد صفائح)." },
  { a: "warfarin", b: "fluoroquinolone", severity: "moderate", message: "Fluoroquinolones can raise INR on warfarin — monitor INR.", messageAr: "المضاد الحيوي ممكن يرفع الـ INR مع الوارفارين — لازم متابعة." },
  { a: "warfarin", b: "co-trimoxazole", severity: "severe", message: "Co-trimoxazole markedly increases warfarin effect.", messageAr: "السبترين بيزود مفعول الوارفارين بشكل خطير." },
  { a: "pde5-inhibitor", b: "nitrate", severity: "severe", message: "Contraindicated: PDE5 inhibitor + nitrate can cause profound hypotension.", messageAr: "ممنوع: الفياجرا مع النترات بتسبب هبوط حاد في الضغط." },
  { a: "ace-inhibitor", b: "potassium-sparing-diuretic", severity: "moderate", message: "Hyperkalaemia risk (ACE inhibitor + potassium-sparing diuretic).", messageAr: "خطر ارتفاع البوتاسيوم." },
  { a: "arb", b: "potassium-sparing-diuretic", severity: "moderate", message: "Hyperkalaemia risk (ARB + potassium-sparing diuretic).", messageAr: "خطر ارتفاع البوتاسيوم." },
  { a: "ace-inhibitor", b: "potassium-supplement", severity: "moderate", message: "Hyperkalaemia risk (ACE inhibitor + potassium supplement).", messageAr: "خطر ارتفاع البوتاسيوم." },
  { a: "ace-inhibitor", b: "arb", severity: "moderate", message: "Dual RAAS blockade — kidney injury / hyperkalaemia risk.", messageAr: "استخدام ACE مع ARB بيزود خطر على الكلى والبوتاسيوم." },
  { a: "ace-inhibitor", b: "nsaid", severity: "moderate", message: "NSAIDs reduce antihypertensive effect and may impair renal function.", messageAr: "المسكنات بتقلل مفعول دوا الضغط وممكن تأثر على الكلى." },
  { a: "ssri", b: "tramadol", severity: "severe", message: "Serotonin syndrome and seizure risk (SSRI + tramadol).", messageAr: "خطر متلازمة السيروتونين والتشنجات (SSRI مع ترامادول)." },
  { a: "ssri", b: "nsaid", severity: "moderate", message: "Increased GI bleeding risk (SSRI + NSAID).", messageAr: "خطر نزيف في المعدة." },
  { a: "cyp3a4-inhibitor", b: "simvastatin", severity: "severe", message: "Clarithromycin raises simvastatin levels — rhabdomyolysis risk.", messageAr: "الكلاريثرومايسين مع السيمفاستاتين ممكن يسبب تكسير عضلات." },
  { a: "cyp3a4-inhibitor", b: "atorvastatin", severity: "moderate", message: "Clarithromycin raises atorvastatin levels — consider dose limit.", messageAr: "ممكن يرفع مستوى الأتورفاستاتين — راجع الجرعة." },
  { a: "methotrexate", b: "co-trimoxazole", severity: "severe", message: "Bone-marrow toxicity (methotrexate + co-trimoxazole).", messageAr: "خطر تسمم نخاع العظم." },
  { a: "methotrexate", b: "nsaid", severity: "moderate", message: "NSAIDs reduce methotrexate clearance.", messageAr: "المسكنات بتقلل إخراج الميثوتريكسات." },
  { a: "cyp1a2-inhibitor", b: "tizanidine", severity: "severe", message: "Contraindicated: ciprofloxacin + tizanidine (hypotension, sedation).", messageAr: "ممنوع: سيبروفلوكساسين مع تيزانيدين." },
  { a: "allopurinol", b: "azathioprine", severity: "severe", message: "Allopurinol greatly increases azathioprine toxicity.", messageAr: "الألوبيورينول بيزود سمية الأزاثيوبرين جدًا." },
  { a: "digoxin", b: "amiodarone", severity: "moderate", message: "Amiodarone raises digoxin levels — halve digoxin dose and monitor.", messageAr: "الأميودارون بيرفع مستوى الديجوكسين." },
  { a: "qt-prolonging", b: "qt-prolonging", severity: "moderate", message: "Two QT-prolonging drugs — consider ECG / alternative.", messageAr: "دوايين بيطولوا الـ QT — فكر في رسم قلب أو بديل." },
  { a: "beta-blocker", b: "saba", severity: "minor", message: "Beta-blocker may blunt bronchodilator response (prefer cardioselective).", messageAr: "حاصر بيتا ممكن يقلل مفعول البخاخة." },
];

export function lookupDrug(name: string): DrugInfo | null {
  const n = name.trim().toLowerCase();
  if (!n) return null;
  if (DRUGS[n]) return DRUGS[n];
  // match by first word / contained brand, e.g. "Augmentin 1g" → augmentin
  for (const key of Object.keys(DRUGS).sort((a, b) => b.length - a.length)) {
    if (n.includes(key)) return DRUGS[key];
  }
  return null;
}

function matches(info: DrugInfo, token: string) {
  return info.generic === token || info.classes.includes(token);
}

export interface CheckInput {
  newDrugs: string[];
  currentDrugs: string[];
  allergies: string[];
  ageYears: number;
  // T-062 (engine v2): optional extra context
  conditions?: string[]; // the patient's chronic conditions, as written in the profile
  pregnant?: boolean;
  egfr?: number | null; // latest eGFR, mL/min/1.73m²
  doses?: { medication: string; dosage: string; timesPerDay: number }[]; // for daily-dose limits
}

// ── T-062: drug–condition rules, daily dose limits, kidney function ───────────

const CONDITION_WORDS: Record<string, string[]> = {
  ckd: ["ckd", "kidney", "renal", "كلى", "الكلي", "فشل كلوي", "قصور كلوي"],
  pregnancy: ["pregnan", "حامل"],
  asthma: ["asthma", "ربو", "حساسية صدر"],
  peptic_ulcer: ["ulcer", "قرحه", "قرحة", "نزيف معده"],
  heart_failure: ["heart failure", "hf", "هبوط في القلب", "ضعف عضلة القلب"],
  liver: ["cirrhosis", "liver disease", "تليف", "الكبد"],
};

interface ConditionRule { condition: string; drug: string; severity: Severity; message: string; messageAr: string }
const CONDITION_RULES: ConditionRule[] = [
  { condition: "ckd", drug: "nsaid", severity: "severe", message: "NSAIDs can worsen chronic kidney disease.", messageAr: "المسكنات دي ممكن تضر الكلى عند مريض الكلى." },
  { condition: "ckd", drug: "metformin", severity: "moderate", message: "Metformin needs a kidney-function check (stop if eGFR < 30, reduce if < 45).", messageAr: "الميتفورمين محتاج متابعة وظائف الكلى." },
  { condition: "pregnancy", drug: "ace-inhibitor", severity: "severe", message: "ACE inhibitors are contraindicated in pregnancy (fetal harm).", messageAr: "ممنوع في الحمل: بيضر الجنين." },
  { condition: "pregnancy", drug: "arb", severity: "severe", message: "ARBs are contraindicated in pregnancy (fetal harm).", messageAr: "ممنوع في الحمل: بيضر الجنين." },
  { condition: "pregnancy", drug: "warfarin", severity: "severe", message: "Warfarin is teratogenic; avoid in pregnancy.", messageAr: "الوارفارين ممنوع في الحمل." },
  { condition: "pregnancy", drug: "methotrexate", severity: "severe", message: "Methotrexate is contraindicated in pregnancy.", messageAr: "الميثوتريكسات ممنوع في الحمل." },
  { condition: "pregnancy", drug: "statin", severity: "severe", message: "Statins are avoided in pregnancy.", messageAr: "أدوية الكوليسترول دي بتتجنب في الحمل." },
  { condition: "pregnancy", drug: "fluoroquinolone", severity: "moderate", message: "Fluoroquinolones are generally avoided in pregnancy.", messageAr: "الكينولونات بتتجنب في الحمل." },
  { condition: "pregnancy", drug: "nsaid", severity: "moderate", message: "NSAIDs are avoided in pregnancy, especially from 20 weeks.", messageAr: "المسكنات دي بتتجنب في الحمل خصوصًا من الأسبوع العشرين." },
  { condition: "asthma", drug: "beta-blocker", severity: "moderate", message: "Beta-blockers can trigger bronchospasm in asthma (prefer cardioselective, low dose).", messageAr: "حاصرات بيتا ممكن تعمل أزمة ربو." },
  { condition: "peptic_ulcer", drug: "nsaid", severity: "severe", message: "NSAIDs with a history of peptic ulcer: high GI bleeding risk.", messageAr: "المسكنات دي مع تاريخ قرحة: خطر نزيف معدة." },
  { condition: "heart_failure", drug: "nsaid", severity: "moderate", message: "NSAIDs cause fluid retention and can worsen heart failure.", messageAr: "المسكنات دي بتحبس مية وممكن تتعب القلب." },
  { condition: "liver", drug: "paracetamol", severity: "moderate", message: "Liver disease: keep paracetamol at or below 2 g a day.", messageAr: "مريض الكبد: الباراسيتامول ميزدش عن 2 جرام في اليوم." },
];

/** Usual adult maximum per day, mg. A teaching subset; a licensed drug database replaces this. */
const MAX_DAILY_MG: Record<string, number> = {
  paracetamol: 4000, ibuprofen: 2400, diclofenac: 150, naproxen: 1250, celecoxib: 400, ketoprofen: 200,
  aspirin: 4000, tramadol: 400, metformin: 2550, ciprofloxacin: 1500, levofloxacin: 750, azithromycin: 500,
  clarithromycin: 1000, amoxicillin: 3000, "amoxicillin-clavulanate": 3000, metronidazole: 4000,
  omeprazole: 80, esomeprazole: 80, simvastatin: 40, atorvastatin: 80, rosuvastatin: 40, amlodipine: 10,
  bisoprolol: 20, lisinopril: 80, losartan: 100, valsartan: 320, sertraline: 200, fluoxetine: 80, escitalopram: 20,
  prednisolone: 60, domperidone: 30, ondansetron: 24,
};

/** "500mg", "1 g", "500 ملجم", "1000mg (2 tabs)" → mg; null when it cannot be read. */
export function parseDoseMg(dosage: string): number | null {
  const t = dosage.toLowerCase().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(",", ".");
  const m = t.match(/(\d+(?:\.\d+)?)\s*(mg|ملجم|مجم|g|gm|جم|جرام|mcg|µg)/);
  if (!m) return null;
  const v = Number(m[1]);
  if (["g", "gm", "جم", "جرام"].includes(m[2])) return v * 1000;
  if (m[2] === "mcg" || m[2] === "µg") return v / 1000;
  return v;
}

function hasCondition(conditions: string[], key: string): boolean {
  const words = CONDITION_WORDS[key] ?? [];
  return conditions.some((c) => { const l = c.toLowerCase(); return words.some((w) => (w.length <= 3 ? new RegExp(`\\b${w}\\b`).test(l) : l.includes(w))); });
}

export function checkMedicationSafety(input: CheckInput): { alerts: SafetyAlert[]; unknownDrugs: string[] } {
  const alerts: SafetyAlert[] = [];
  const unknownDrugs: string[] = [];
  const resolvedNew = input.newDrugs
    .filter((d) => d.trim())
    .map((name) => ({ name, info: lookupDrug(name) }));
  const resolvedCurrent = input.currentDrugs
    .filter((d) => d.trim())
    .map((name) => ({ name, info: lookupDrug(name) }));
  for (const d of resolvedNew) if (!d.info) unknownDrugs.push(d.name);

  // 1. Allergies
  for (const allergy of input.allergies) {
    const key = allergy.trim().toLowerCase();
    const classes = ALLERGY_CLASSES[key] ?? (lookupDrug(key)?.classes.slice(0, 1) ?? [key]);
    for (const d of resolvedNew) {
      if (!d.info) continue;
      if (classes.some((c) => matches(d.info!, c))) {
        alerts.push({
          severity: "severe", kind: "allergy", drugs: [d.name],
          message: `Patient is allergic to ${allergy}; ${d.name} (${d.info.generic}) is in the same class.`,
          messageAr: `المريض عنده حساسية من ${allergy}، و${d.name} من نفس المجموعة.`,
        });
      } else if (classes.includes("penicillin") && d.info.classes.includes("cephalosporin")) {
        alerts.push({
          severity: "moderate", kind: "allergy", drugs: [d.name],
          message: `Penicillin allergy: small cross-reactivity risk with ${d.name} (cephalosporin).`,
          messageAr: `حساسية بنسلين: فيه احتمال تفاعل متبادل بسيط مع ${d.name}.`,
        });
      }
    }
  }

  // 2. Interactions: new×new and new×current
  const pairs: [typeof resolvedNew[number], typeof resolvedNew[number]][] = [];
  for (let i = 0; i < resolvedNew.length; i++) {
    for (let j = i + 1; j < resolvedNew.length; j++) pairs.push([resolvedNew[i], resolvedNew[j]]);
    for (const c of resolvedCurrent) pairs.push([resolvedNew[i], c]);
  }
  for (const [x, y] of pairs) {
    if (!x.info || !y.info) continue;
    if (x.info.generic === y.info.generic) {
      alerts.push({
        severity: "moderate", kind: "duplicate", drugs: [x.name, y.name],
        message: `Duplicate therapy: ${x.name} and ${y.name} are both ${x.info.generic}.`,
        messageAr: `تكرار: ${x.name} و${y.name} نفس المادة الفعالة.`,
      });
      continue;
    }
    for (const r of INTERACTIONS) {
      if ((matches(x.info, r.a) && matches(y.info, r.b)) || (matches(x.info, r.b) && matches(y.info, r.a))) {
        alerts.push({ severity: r.severity, kind: "interaction", drugs: [x.name, y.name], message: r.message, messageAr: r.messageAr });
        break;
      }
    }
    if (x.info.classes.includes("nsaid") && y.info.classes.includes("nsaid") &&
        !alerts.some((a) => a.kind === "duplicate" && a.drugs.includes(x.name) && a.drugs.includes(y.name))) {
      alerts.push({
        severity: "moderate", kind: "duplicate", drugs: [x.name, y.name],
        message: "Two NSAIDs together — GI bleeding / renal risk.",
        messageAr: "مسكنين من نفس النوع مع بعض — خطر على المعدة والكلى.",
      });
    }
  }

  // 3. Age
  for (const d of resolvedNew) {
    if (d.info?.generic === "aspirin" && input.ageYears < 16) {
      alerts.push({
        severity: "severe", kind: "age", drugs: [d.name],
        message: "Aspirin in under-16s: Reye's syndrome risk.",
        messageAr: "الأسبرين ممنوع تحت 16 سنة (متلازمة راي).",
      });
    }
    if (d.info?.classes.includes("fluoroquinolone") && input.ageYears < 18) {
      alerts.push({
        severity: "moderate", kind: "age", drugs: [d.name],
        message: "Fluoroquinolones are generally avoided in children.",
        messageAr: "الكينولونات بتتجنب عادة في الأطفال.",
      });
    }
  }

  // 4. T-062: conditions, kidney function, pregnancy
  const conds = input.conditions ?? [];
  const has = (k: string) => (k === "pregnancy" && input.pregnant) || (k === "ckd" && input.egfr != null && input.egfr < 60) || hasCondition(conds, k);
  for (const d of resolvedNew) {
    if (!d.info) continue;
    for (const r of CONDITION_RULES) {
      const drugMatch = matches(d.info, r.drug) || (r.drug === "statin" && /statin$/.test(d.info.generic));
      if (drugMatch && has(r.condition)) alerts.push({ severity: r.severity, kind: "condition", drugs: [d.name], message: r.message, messageAr: r.messageAr });
    }
    if (d.info.generic === "metformin" && input.egfr != null && input.egfr < 30) {
      alerts.push({ severity: "severe", kind: "condition", drugs: [d.name], message: `Metformin is contraindicated with eGFR ${input.egfr} (< 30).`, messageAr: "الميتفورمين ممنوع مع وظائف كلى بالشكل ده." });
    }
    // Older adults (Beers criteria subset)
    if (input.ageYears >= 65 && (d.info.classes.includes("nsaid") && !d.info.classes.includes("antiplatelet"))) {
      alerts.push({ severity: "minor", kind: "age", drugs: [d.name], message: "Age 65+: NSAIDs raise GI bleeding and kidney risk; use the lowest dose for the shortest time.", messageAr: "فوق 65 سنة: أقل جرعة لأقصر مدة." });
    }
  }

  // 5. T-062: daily dose above the usual maximum
  for (const dose of input.doses ?? []) {
    const info = lookupDrug(dose.medication);
    const per = parseDoseMg(dose.dosage);
    const max = info ? MAX_DAILY_MG[info.generic] : undefined;
    if (!info || per == null || !max) continue;
    const daily = per * dose.timesPerDay;
    if (daily > max) {
      alerts.push({
        severity: daily > max * 1.5 ? "severe" : "moderate", kind: "dose", drugs: [dose.medication],
        message: `${dose.medication}: ${daily} mg a day is above the usual maximum of ${max} mg.`,
        messageAr: `${dose.medication}: ${daily} ملجم في اليوم أكتر من الحد المعتاد ${max} ملجم.`,
      });
    }
  }

  const order: Record<Severity, number> = { severe: 0, moderate: 1, minor: 2 };
  alerts.sort((a, b) => order[a.severity] - order[b.severity]);
  return { alerts, unknownDrugs };
}
