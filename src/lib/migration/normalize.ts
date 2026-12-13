// Text, number and date normalization for data coming from Egyptian hospital systems.
// Pure functions: safe on both server and client.

const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN_INDIC = "۰۱۲۳۴۵۶۷۸۹";

/** Converts Arabic-Indic / Persian digits to ASCII digits. */
export function asciiDigits(s: string): string {
  return s.replace(/[٠-٩۰-۹]/g, (d) => {
    const i = ARABIC_INDIC.indexOf(d);
    return String(i >= 0 ? i : PERSIAN_INDIC.indexOf(d));
  });
}

/** Keeps digits only (after converting Arabic digits). */
export function digitsOnly(s: string | null | undefined): string {
  return asciiDigits(String(s ?? "")).replace(/\D/g, "");
}

/**
 * Normalizes an Arabic or English name for matching:
 * unify alef forms, taa marbuta -> haa, alef maqsura -> yaa, drop tashkeel/tatweel,
 * drop "عبد ال" spacing differences, lower-case Latin, collapse spaces.
 */
export function normalizeName(s: string | null | undefined): string {
  return String(s ?? "")
    .normalize("NFKC")
    .replace(/[ً-ْٰـ]/g, "") // tashkeel + tatweel
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/عبد\s+ال/g, "عبدال")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function hasArabic(s: string): boolean {
  return /[؀-ۿ]/.test(s);
}

/** Jaro-Winkler similarity in [0, 1]. */
export function jaroWinkler(a: string, b: string): number {
  if (a === b) return a.length ? 1 : 0;
  if (!a.length || !b.length) return 0;
  const range = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const aM = new Array<boolean>(a.length).fill(false);
  const bM = new Array<boolean>(b.length).fill(false);
  let matches = 0;
  for (let i = 0; i < a.length; i++) {
    const lo = Math.max(0, i - range);
    const hi = Math.min(i + range + 1, b.length);
    for (let j = lo; j < hi; j++) {
      if (bM[j] || a[i] !== b[j]) continue;
      aM[i] = bM[j] = true;
      matches++;
      break;
    }
  }
  if (!matches) return 0;
  let t = 0;
  let k = 0;
  for (let i = 0; i < a.length; i++) {
    if (!aM[i]) continue;
    while (!bM[k]) k++;
    if (a[i] !== b[k]) t++;
    k++;
  }
  const m = matches;
  const jaro = (m / a.length + m / b.length + (m - t / 2) / m) / 3;
  let prefix = 0;
  while (prefix < 4 && a[prefix] === b[prefix]) prefix++;
  return jaro + prefix * 0.1 * (1 - jaro);
}

/**
 * Name similarity that tolerates a missing 4th name or a swapped middle name:
 * averages the best per-token match of the shorter name against the longer one.
 */
export function nameSimilarity(a: string, b: string): number {
  const ta = normalizeName(a).split(" ").filter(Boolean);
  const tb = normalizeName(b).split(" ").filter(Boolean);
  if (!ta.length || !tb.length) return 0;
  const [short, long] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  let sum = 0;
  for (const t of short) sum += Math.max(...long.map((u) => jaroWinkler(t, u)));
  const tokenScore = sum / short.length;
  const whole = jaroWinkler(ta.join(" "), tb.join(" "));
  // first name must be close too, otherwise "Ahmed Mohamed Ali" ~ "Mohamed Ali Hassan"
  const first = jaroWinkler(ta[0], tb[0]);
  return Math.min(1, 0.5 * tokenScore + 0.3 * whole + 0.2 * first);
}

/**
 * Parses dates in the formats hospital exports use:
 * 2024-03-01, 2024-03-01T10:00, 01/03/2024 (day first, Egyptian style), 01-03-2024, 20240301 (DICOM DA).
 * Returns an ISO date string (YYYY-MM-DD or full ISO when a time is present) or null.
 */
export function parseDate(input: unknown): string | null {
  if (input == null) return null;
  if (input instanceof Date) return isNaN(input.getTime()) ? null : input.toISOString();
  const s = asciiDigits(String(input)).trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return build(+m[1], +m[2], +m[3], m[4], m[5], m[6], s);
  m = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (m) return build(+m[3], +m[2], +m[1], m[4], m[5], m[6], s);
  m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return build(+m[1], +m[2], +m[3]);
  return null;
}

function build(y: number, mo: number, d: number, hh?: string, mm?: string, ss?: string, raw?: string) {
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1900 || y > 2100) return null;
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCMonth() !== mo - 1) return null; // 31/02 etc.
  const ymd = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  if (hh == null) return ymd;
  // keep an explicit offset if the source had one, otherwise treat as Cairo local time
  const tz = raw?.match(/(Z|[+-]\d{2}:?\d{2})$/)?.[1] ?? "+02:00";
  return `${ymd}T${hh.padStart(2, "0")}:${mm}:${ss ?? "00"}${tz}`;
}

export function parseNumber(input: unknown): number | null {
  if (input == null || input === "") return null;
  if (typeof input === "number") return Number.isFinite(input) ? input : null;
  const s = asciiDigits(String(input)).replace(/٫/g, ".").replace(/,/g, ".").replace(/[^\d.\-]/g, "");
  if (!s || s === "." || s === "-") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function parseGender(input: unknown): "male" | "female" | null {
  const s = normalizeName(String(input ?? ""));
  if (!s) return null;
  if (["m", "male", "ذكر", "ذ", "man"].includes(s)) return "male";
  if (["f", "female", "انثي", "انثى", "ا", "woman", "ان"].includes(s)) return "female";
  return null;
}

export function normalizePhone(input: unknown): string | null {
  let d = digitsOnly(String(input ?? ""));
  if (!d) return null;
  if (d.startsWith("0020")) d = d.slice(4);
  else if (d.startsWith("20") && d.length === 12) d = d.slice(2);
  if (d.length === 10 && d.startsWith("1")) d = "0" + d;
  return /^01[0125]\d{8}$/.test(d) ? d : null;
}
