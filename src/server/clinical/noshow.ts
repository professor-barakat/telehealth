/**
 * No-show prediction.
 * A small logistic model with hand-set weights based on factors reported in the no-show literature
 * (lead time, previous no-shows, first visit, early slots, no pre-visit intake).
 * It is deliberately transparent: every factor is returned so staff can see *why*.
 * Once real attendance data exists, the weights should be re-fitted (see docs/model-cards.md).
 */
export interface NoShowInput {
  leadTimeDays: number;
  previousNoShows: number;
  previousCompleted: number;
  isFirstVisit: boolean;
  hourLocal: number;
  hasIntake: boolean;
  ageYears: number;
}

export function predictNoShow(x: NoShowInput): { probability: number; level: "high" | "medium" | "low"; factors: string[] } {
  const factors: string[] = [];
  let z = -2.2; // baseline ≈ 10%
  if (x.leadTimeDays > 14) { z += 0.9; factors.push(`Booked ${Math.round(x.leadTimeDays)} days ahead`); }
  else if (x.leadTimeDays > 7) { z += 0.4; factors.push("Booked over a week ahead"); }
  if (x.previousNoShows > 0) { z += 0.8 * Math.min(x.previousNoShows, 3); factors.push(`${x.previousNoShows} previous no-show(s)`); }
  if (x.previousCompleted >= 2) { z -= 0.6; factors.push("Regular attender"); }
  if (x.isFirstVisit) { z += 0.3; factors.push("First visit"); }
  if (x.hourLocal < 9) { z += 0.3; factors.push("Early-morning slot"); }
  if (!x.hasIntake) { z += 0.5; factors.push("No pre-visit intake submitted"); }
  if (x.ageYears >= 18 && x.ageYears < 30) { z += 0.2; factors.push("Age 18–29"); }
  const probability = 1 / (1 + Math.exp(-z));
  const level = probability >= 0.35 ? "high" : probability >= 0.2 ? "medium" : "low";
  return { probability: Math.round(probability * 100) / 100, level, factors };
}
