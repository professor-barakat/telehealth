// T-022: convert lab values that arrive in SI or other units into the unit the platform stores
// for that LOINC code, so trends and alerts compare like with like.

interface Rule {
  from: string[]; // accepted spellings of the source unit (compared case-insensitively, spaces removed)
  factor?: number;
  fn?: (v: number) => number;
}

const RULES: Record<string, { target: string; rules: Rule[] }> = {
  "1558-6": { target: "mg/dL", rules: [{ from: ["mmol/l"], factor: 18.016 }] }, // fasting glucose
  "2345-7": { target: "mg/dL", rules: [{ from: ["mmol/l"], factor: 18.016 }] }, // random glucose
  "2093-3": { target: "mg/dL", rules: [{ from: ["mmol/l"], factor: 38.67 }] }, // cholesterol
  "2089-1": { target: "mg/dL", rules: [{ from: ["mmol/l"], factor: 38.67 }] }, // LDL
  "2085-9": { target: "mg/dL", rules: [{ from: ["mmol/l"], factor: 38.67 }] }, // HDL
  "2571-8": { target: "mg/dL", rules: [{ from: ["mmol/l"], factor: 88.57 }] }, // triglycerides
  "2160-0": { target: "mg/dL", rules: [{ from: ["umol/l", "µmol/l", "μmol/l"], factor: 1 / 88.42 }] }, // creatinine
  "3091-6": { target: "mg/dL", rules: [{ from: ["mmol/l"], factor: 6.006 }] }, // urea
  "718-7": { target: "g/dL", rules: [{ from: ["g/l"], factor: 0.1 }, { from: ["mmol/l"], factor: 1.611 }] }, // hemoglobin
  "4548-4": { target: "%", rules: [{ from: ["mmol/mol"], fn: (v) => v / 10.929 + 2.15 }] }, // HbA1c IFCC -> NGSP
  "1989-3": { target: "ng/mL", rules: [{ from: ["nmol/l"], factor: 0.4 }] }, // vitamin D
  "6690-2": { target: "10^3/uL", rules: [{ from: ["10^9/l", "x10^9/l", "10*9/l"], factor: 1 }] }, // WBC
  "777-3": { target: "10^3/uL", rules: [{ from: ["10^9/l", "x10^9/l", "10*9/l"], factor: 1 }] }, // platelets
  "8310-5": { target: "°C", rules: [{ from: ["°f", "f", "degf"], fn: (v) => ((v - 32) * 5) / 9 }] }, // temperature
  "29463-7": { target: "kg", rules: [{ from: ["lb", "lbs"], factor: 0.45359237 }, { from: ["g"], factor: 0.001 }] }, // weight
};

const norm = (u: string) => u.toLowerCase().replace(/\s+/g, "").replace("mcmol", "umol");

export interface ConvertedValue {
  value: number;
  unit: string;
  converted: boolean;
  /** Set when the unit is not recognised for this test: the row should go to review. */
  unknownUnit?: string;
}

export function convertToPlatformUnit(loinc: string, value: number, unit: string | undefined | null): ConvertedValue {
  const entry = RULES[loinc];
  if (!entry || !unit) return { value, unit: unit || entry?.target || "", converted: false };
  if (norm(unit) === norm(entry.target)) return { value, unit: entry.target, converted: false };
  const rule = entry.rules.find((r) => r.from.includes(norm(unit)));
  if (!rule) return { value, unit, converted: false, unknownUnit: unit };
  const out = rule.fn ? rule.fn(value) : value * (rule.factor ?? 1);
  return { value: Math.round(out * 100) / 100, unit: entry.target, converted: true };
}
