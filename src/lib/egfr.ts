// T-062: eGFR from serum creatinine, CKD-EPI 2021 (race-free), mL/min/1.73m².
export function egfrCkdEpi2021(creatinineMgDl: number, ageYears: number, sex: "male" | "female"): number {
  const k = sex === "female" ? 0.7 : 0.9;
  const a = sex === "female" ? -0.241 : -0.302;
  const r = creatinineMgDl / k;
  const v = 142 * Math.min(r, 1) ** a * Math.max(r, 1) ** -1.2 * 0.9938 ** ageYears * (sex === "female" ? 1.012 : 1);
  return Math.round(v);
}
