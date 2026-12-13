// Vital-sign reference ranges and deterioration detection (shared by server and charts).

export type AlertLevel = "critical" | "warning";

export interface VitalDef {
  code: string;
  label: string;
  labelAr: string;
  unit: string;
  warnLow?: number;
  warnHigh?: number;
  critLow?: number;
  critHigh?: number;
}

export const VITALS: VitalDef[] = [
  { code: "bp_systolic", label: "Systolic BP", labelAr: "الضغط الانقباضي", unit: "mmHg", warnLow: 95, warnHigh: 140, critLow: 85, critHigh: 180 },
  { code: "bp_diastolic", label: "Diastolic BP", labelAr: "الضغط الانبساطي", unit: "mmHg", warnHigh: 90, critHigh: 120 },
  { code: "heart_rate", label: "Heart rate", labelAr: "النبض", unit: "bpm", warnLow: 50, warnHigh: 110, critLow: 40, critHigh: 130 },
  { code: "spo2", label: "SpO₂", labelAr: "نسبة الأكسجين", unit: "%", warnLow: 94, critLow: 91 },
  { code: "temperature", label: "Temperature", labelAr: "الحرارة", unit: "°C", warnLow: 35.5, warnHigh: 38, critLow: 35, critHigh: 39.5 },
  { code: "glucose", label: "Blood glucose", labelAr: "السكر", unit: "mg/dL", warnLow: 70, warnHigh: 200, critLow: 54, critHigh: 300 },
  { code: "weight", label: "Weight", labelAr: "الوزن", unit: "kg" },
  { code: "hba1c", label: "HbA1c", labelAr: "السكر التراكمي", unit: "%", warnHigh: 7, critHigh: 10 },
  { code: "ldl", label: "LDL", labelAr: "الكوليسترول الضار", unit: "mg/dL", warnHigh: 130, critHigh: 190 },
  { code: "total_cholesterol", label: "Total cholesterol", labelAr: "الكوليسترول الكلي", unit: "mg/dL", warnHigh: 200, critHigh: 240 },
  { code: "creatinine", label: "Creatinine", labelAr: "الكرياتينين", unit: "mg/dL", warnHigh: 1.3, critHigh: 2.0 },
  { code: "hemoglobin", label: "Hemoglobin", labelAr: "الهيموجلوبين", unit: "g/dL", warnLow: 11, critLow: 8 },
];

export const VITAL_BY_CODE = Object.fromEntries(VITALS.map((v) => [v.code, v]));

export interface Point { value: number; takenAt: string | Date }

export interface VitalAlert {
  code: string;
  level: AlertLevel;
  message: string;
  messageAr: string;
}

export function assessSeries(code: string, points: Point[]): VitalAlert[] {
  const def = VITAL_BY_CODE[code];
  if (!def || points.length === 0) return [];
  const sorted = [...points].sort((a, b) => +new Date(a.takenAt) - +new Date(b.takenAt));
  const last = sorted[sorted.length - 1].value;
  const out: VitalAlert[] = [];

  if ((def.critHigh !== undefined && last >= def.critHigh) || (def.critLow !== undefined && last <= def.critLow)) {
    out.push({ code, level: "critical", message: `${def.label} ${last} ${def.unit} is in the critical range`, messageAr: `${def.labelAr} ${last} في النطاق الخطر` });
  } else if ((def.warnHigh !== undefined && last >= def.warnHigh) || (def.warnLow !== undefined && last <= def.warnLow)) {
    out.push({ code, level: "warning", message: `${def.label} ${last} ${def.unit} is out of range`, messageAr: `${def.labelAr} ${last} خارج المعدل الطبيعي` });
  }

  // Trend: last 3 readings moving consistently in the bad direction by >10%
  if (sorted.length >= 3) {
    const [a, b, c] = sorted.slice(-3).map((p) => p.value);
    const rising = a < b && b < c && (c - a) / Math.abs(a || 1) > 0.1;
    const falling = a > b && b > c && (a - c) / Math.abs(a || 1) > 0.1;
    const badIfRising = def.warnHigh !== undefined || def.critHigh !== undefined;
    const badIfFalling = def.warnLow !== undefined || def.critLow !== undefined;
    if ((rising && badIfRising) || (falling && badIfFalling)) {
      out.push({
        code, level: "warning",
        message: `${def.label} is trending ${rising ? "up" : "down"} over the last 3 readings (${a} → ${c})`,
        messageAr: `${def.labelAr} بيتجه ${rising ? "للارتفاع" : "للانخفاض"} في آخر 3 قراءات (${a} ← ${c})`,
      });
    }
  }
  return out;
}

export function assessAll(observations: { code: string; value: number; takenAt: string | Date }[]): VitalAlert[] {
  const byCode = new Map<string, Point[]>();
  for (const o of observations) {
    if (!byCode.has(o.code)) byCode.set(o.code, []);
    byCode.get(o.code)!.push(o);
  }
  return [...byCode.entries()].flatMap(([code, pts]) => assessSeries(code, pts));
}
