// T-090 master patient index: decides whether two patient records are the same person.
// Pure so it can be unit-tested and shown to reviewers as plain rules.
import { nameSimilarity, normalizePhone } from "@/lib/migration/normalize";
import { parseNationalId } from "@/lib/migration/national-id";

export interface MpiPerson {
  id: string;
  name: string;
  dateOfBirth: string; // YYYY-MM-DD
  gender: string;
  phone: string | null;
  nationalId: string | null;
  identifiers: { hospitalId: string; system: string; value: string }[];
}

export type MpiDecision = "same" | "review" | "different";

export interface MpiScore {
  score: number;
  decision: MpiDecision;
  reasons: string[];
}

// Same thresholds as the import pipeline, so a pair looks the same in both places.
export const MPI_SAME = 0.95;
export const MPI_REVIEW = 0.8;

const validNid = (v: string | null) => (v && parseNationalId(v).valid ? parseNationalId(v).value : null);

/** Scores one pair. A shared national ID or hospital record number decides it outright. */
export function scorePair(a: MpiPerson, b: MpiPerson): MpiScore {
  const na = validNid(a.nationalId), nb = validNid(b.nationalId);
  if (na && nb) {
    if (na === nb) return { score: 1, decision: "same", reasons: ["نفس الرقم القومي"] };
    return { score: 0, decision: "different", reasons: ["رقمين قوميين مختلفين"] };
  }
  const shared = a.identifiers.find((x) => b.identifiers.some((y) => y.hospitalId === x.hospitalId && y.system === x.system && y.value === x.value));
  if (shared) return { score: 1, decision: "same", reasons: ["نفس رقم الملف في نفس المستشفى"] };

  const reasons: string[] = [];
  const sameDob = a.dateOfBirth.slice(0, 10) === b.dateOfBirth.slice(0, 10);
  const pa = normalizePhone(a.phone), pb = normalizePhone(b.phone);
  const samePhone = !!pa && pa === pb;
  // without the same birth date only a shared mobile can make a pair worth a look
  if (!sameDob && !samePhone) return { score: 0, decision: "different", reasons: [] };

  const nameScore = nameSimilarity(a.name, b.name);
  reasons.push(`تشابه الاسم ${Math.round(nameScore * 100)}%`);
  let score = 0.75 * nameScore;
  if (sameDob) { score += 0.15; reasons.push("نفس تاريخ الميلاد"); }
  if (a.gender === b.gender) score += 0.05;
  else { score -= 0.2; reasons.push("النوع مختلف"); }
  if (samePhone) { score += 0.1; reasons.push("نفس الموبايل"); }
  score = Math.max(0, Math.min(1, score));

  // a probabilistic match never merges by itself: it needs a person to look
  const decision: MpiDecision = score >= MPI_REVIEW ? "review" : "different";
  return { score: Math.round(score * 1000) / 1000, decision, reasons };
}

/** Shows the last four digits only, so the review screen doesn't spread full IDs. */
export function maskNationalId(v: string | null): string | null {
  if (!v) return null;
  return "•".repeat(Math.max(0, v.length - 4)) + v.slice(-4);
}

/** Shows the last three digits of a mobile number. */
export function maskPhone(v: string | null): string | null {
  if (!v) return null;
  return "•".repeat(Math.max(0, v.length - 3)) + v.slice(-3);
}

/** Merges free-text lists (allergies, conditions, medicines) without repeating an item. */
export function unionList(a: unknown, b: unknown): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const v of [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]) {
    const s = String(v).trim();
    const k = s.toLowerCase();
    if (s && !seen.has(k)) { seen.add(k); out.push(s); }
  }
  return out;
}
