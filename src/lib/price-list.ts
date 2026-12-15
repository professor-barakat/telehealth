// T-041: a lab's price list as a CSV file, in and out. Column names may be English or Arabic;
// values are turned into the shape the lab-test API takes. The server validates each row.
import Papa from "papaparse";

export const PRICE_COLUMNS = ["code", "name", "name_ar", "price_egp", "loinc", "sample_type", "fasting_hours", "turnaround_hours", "home_collection", "active"] as const;
type Col = (typeof PRICE_COLUMNS)[number];

const ALIASES: Record<Col, string[]> = {
  code: ["code", "test_code", "كود", "الكود"],
  name: ["name", "name_en", "test", "test_name", "english_name"],
  name_ar: ["name_ar", "arabic_name", "الاسم", "الاسم_بالعربي", "التحليل", "اسم_التحليل"],
  price_egp: ["price_egp", "price", "egp", "السعر", "سعر"],
  loinc: ["loinc"],
  sample_type: ["sample_type", "sample", "العينة", "نوع_العينة"],
  fasting_hours: ["fasting_hours", "fasting", "صيام", "ساعات_الصيام"],
  turnaround_hours: ["turnaround_hours", "turnaround", "tat", "النتيجة_بعد"],
  home_collection: ["home_collection", "home", "زيارة_منزلية", "منزلي"],
  active: ["active", "متاح", "شغال"],
};

const key = (h: string) => h.trim().toLowerCase().replace(/[\s\-]+/g, "_");

/** Arabic-Indic digits and thousands separators to plain numbers. */
function num(v: string | undefined): number | undefined {
  if (v === undefined) return undefined;
  const s = v.trim().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[,،٬\s]/g, "").replace(/(ج\.?م|جنيه|egp|le)$/i, "");
  if (!s) return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}
function bool(v: string | undefined): boolean | undefined {
  if (v === undefined || !v.trim()) return undefined;
  const s = v.trim().toLowerCase();
  if (["1", "yes", "y", "true", "نعم", "اه", "أيوه", "ايوه"].includes(s)) return true;
  if (["0", "no", "n", "false", "لا"].includes(s)) return false;
  return undefined;
}
const SAMPLE: Record<string, string> = { blood: "blood", دم: "blood", urine: "urine", بول: "urine", stool: "stool", براز: "stool", swab: "swab", مسحة: "swab" };

export interface PriceRow { line: number; raw: Record<string, string>; value: Record<string, unknown>; problems: string[] }

export function parsePriceList(text: string): { columns: Partial<Record<Col, string>>; missing: Col[]; rows: PriceRow[] } {
  const res = Papa.parse<Record<string, string>>(text.replace(/^﻿/, ""), { header: true, skipEmptyLines: "greedy", transformHeader: (h) => h.trim() });
  const headers = res.meta.fields ?? [];
  const columns: Partial<Record<Col, string>> = {};
  for (const c of PRICE_COLUMNS) {
    const hit = headers.find((h) => ALIASES[c].includes(key(h)));
    if (hit) columns[c] = hit;
  }
  const missing = (["code", "name", "name_ar", "price_egp"] as Col[]).filter((c) => !columns[c]);
  const rows = res.data.map((raw, i): PriceRow => {
    const get = (c: Col) => (columns[c] ? raw[columns[c]!]?.trim() : undefined);
    const problems: string[] = [];
    const price = num(get("price_egp"));
    if (price !== undefined && (Number.isNaN(price) || !Number.isInteger(price))) problems.push("price must be a whole number of pounds");
    const sampleRaw = get("sample_type");
    const sample = sampleRaw ? SAMPLE[sampleRaw.toLowerCase()] : undefined;
    if (sampleRaw && !sample) problems.push(`unknown sample type "${sampleRaw}"`);
    const value: Record<string, unknown> = {
      code: get("code") ?? "", name: get("name") ?? "", nameAr: get("name_ar") ?? "", priceEgp: price,
      loinc: get("loinc") || undefined, sampleType: sample, fastingHours: num(get("fasting_hours")),
      turnaroundHours: num(get("turnaround_hours")), homeCollection: bool(get("home_collection")), active: bool(get("active")),
    };
    for (const k of Object.keys(value)) if (value[k] === undefined) delete value[k];
    return { line: i + 2, raw, value, problems };
  });
  return { columns, missing, rows };
}

export interface PriceExportRow { code: string; name: string; nameAr: string; priceEgp: number; loinc: string | null; sampleType: string; fastingHours: number | null; turnaroundHours: number; homeCollection: boolean; active: boolean }

/** The lab's list as CSV, with a BOM so Excel shows the Arabic names correctly. */
export function priceListCsv(rows: PriceExportRow[]): string {
  return "﻿" + Papa.unparse({
    fields: [...PRICE_COLUMNS],
    data: rows.map((r) => [r.code, r.name, r.nameAr, r.priceEgp, r.loinc ?? "", r.sampleType, r.fastingHours ?? "", r.turnaroundHours, r.homeCollection ? "yes" : "no", r.active ? "yes" : "no"]),
  }) + "\n";
}
