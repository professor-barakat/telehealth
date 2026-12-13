/**
 * T-001: remove direct identifiers before any text leaves the platform for an outside AI model.
 * The model never needs a national ID, phone number, e-mail or medical record number to reason
 * about a case, so these are replaced with stable placeholders like [NATIONAL_ID_1].
 * Pure function, shared by the server and the tests.
 */
export type RedactionKind = "NATIONAL_ID" | "PHONE" | "EMAIL" | "MRN";

export interface RedactionResult {
  text: string;
  count: number;
  byKind: Record<RedactionKind, number>;
}

const PATTERNS: { kind: RedactionKind; re: RegExp }[] = [
  { kind: "EMAIL", re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g },
  // Egyptian national ID: 14 digits starting with 2 or 3 (century digit).
  { kind: "NATIONAL_ID", re: /(?<!\d)[23]\d{13}(?!\d)/g },
  // Egyptian mobiles: 01x xxxx xxxx, optionally +20 / 0020, with spaces or dashes.
  { kind: "PHONE", re: /(?<![\d+])(?:\+20|0020)?[\s-]?0?1[0125](?:[\s-]?\d){8}(?!\d)/g },
  // Medical record numbers as used by the migration module: MRN-12345 / MRN:12345.
  { kind: "MRN", re: /\bMRN[\s:#-]*[A-Z0-9-]{3,}\b/gi },
];

/** Arabic-Indic digits (٠-٩) are normalised first so identifiers written in Arabic are caught too. */
export function normaliseDigits(s: string): string {
  return s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

export function redactIdentifiers(input: string): RedactionResult {
  const byKind: Record<RedactionKind, number> = { NATIONAL_ID: 0, PHONE: 0, EMAIL: 0, MRN: 0 };
  const seen = new Map<string, string>();
  let text = normaliseDigits(input);
  for (const { kind, re } of PATTERNS) {
    text = text.replace(re, (match) => {
      const key = `${kind}:${match.replace(/[\s-]/g, "")}`;
      let placeholder = seen.get(key);
      if (!placeholder) {
        byKind[kind] += 1;
        placeholder = `[${kind}_${byKind[kind]}]`;
        seen.set(key, placeholder);
      }
      return placeholder;
    });
  }
  const count = Object.values(byKind).reduce((a, b) => a + b, 0);
  return { text, count, byKind };
}
