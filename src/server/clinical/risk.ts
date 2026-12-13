import { assessAll } from "@/lib/vitals";

export interface RiskInput {
  urgency?: string | null; // from triage
  redFlags?: string[];
  ageYears: number;
  chronicConditions: string[];
  observations: { code: string; value: number; takenAt: Date }[];
}

/** Transparent additive score used to sort the doctor's waiting queue (higher = see sooner). */
export function riskScore(input: RiskInput): { score: number; level: "high" | "medium" | "low"; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];
  if (input.urgency === "emergency") { score += 50; reasons.push("Triage: emergency"); }
  else if (input.urgency === "urgent") { score += 25; reasons.push("Triage: urgent"); }
  for (const f of input.redFlags ?? []) { score += 10; reasons.push(`Red flag: ${f}`); }
  for (const a of assessAll(input.observations)) {
    score += a.level === "critical" ? 20 : 8;
    reasons.push(a.message);
  }
  if (input.ageYears >= 65) { score += 10; reasons.push("Age ≥ 65"); }
  else if (input.ageYears < 2) { score += 10; reasons.push("Infant"); }
  if (input.chronicConditions.length) {
    score += Math.min(3 * input.chronicConditions.length, 12);
    reasons.push(`Chronic: ${input.chronicConditions.join(", ")}`);
  }
  const level = score >= 40 ? "high" : score >= 15 ? "medium" : "low";
  return { score, level, reasons };
}

export function ageFrom(dob: Date, now = new Date()): number {
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age--;
  return age;
}
