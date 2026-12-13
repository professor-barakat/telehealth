// Labs module: shared, pure rules (used by the server, the pages and the tests).
// Flow: requested → booked → (home only: collector_assigned → on_the_way) → sample_collected → processing → resulted.
// Any state before sample_collected can be cancelled.

export type LabMode = "in_lab" | "home";
export type LabStatus =
  | "requested" | "booked" | "collector_assigned" | "on_the_way"
  | "sample_collected" | "processing" | "resulted" | "cancelled";

export const LAB_STATUS_LABEL: Record<LabStatus, { en: string; ar: string }> = {
  requested: { en: "Requested", ar: "مطلوب" },
  booked: { en: "Booked", ar: "تم الحجز" },
  collector_assigned: { en: "Collector assigned", ar: "تم تحديد المندوب" },
  on_the_way: { en: "Collector on the way", ar: "المندوب في الطريق" },
  sample_collected: { en: "Sample collected", ar: "تم سحب العينة" },
  processing: { en: "Processing", ar: "جاري التحليل" },
  resulted: { en: "Results ready", ar: "النتيجة جاهزة" },
  cancelled: { en: "Cancelled", ar: "ملغي" },
};

const NEXT: Record<LabMode, Partial<Record<LabStatus, LabStatus[]>>> = {
  in_lab: {
    booked: ["sample_collected", "cancelled"],
    sample_collected: ["processing"],
    processing: ["resulted"],
  },
  home: {
    booked: ["collector_assigned", "cancelled"],
    collector_assigned: ["on_the_way", "collector_assigned", "cancelled"], // re-assign allowed
    on_the_way: ["sample_collected", "cancelled"],
    sample_collected: ["processing"],
    processing: ["resulted"],
  },
};

export function canTransition(mode: LabMode | null | undefined, from: LabStatus, to: LabStatus): boolean {
  if (from === "requested") return to === "booked" || to === "cancelled";
  if (!mode) return false;
  return NEXT[mode][from]?.includes(to) ?? false;
}

/** The patient can cancel on their own only before anyone has left to collect the sample. */
export function patientCanCancel(status: LabStatus): boolean {
  return status === "requested" || status === "booked" || status === "collector_assigned";
}

export type ResultFlag = "normal" | "low" | "high" | "critical";

/** Flags a numeric result against the lab's reference range; 30% beyond a limit counts as critical. */
export function flagResult(value: number, refLow?: number | null, refHigh?: number | null): ResultFlag {
  if (refHigh != null && value > refHigh) return value > refHigh * 1.3 ? "critical" : "high";
  if (refLow != null && value < refLow) return value < refLow * 0.7 ? "critical" : "low";
  return "normal";
}

export function orderTotal(itemPrices: number[], mode: LabMode | null | undefined, homeFee: number): { tests: number; fee: number; total: number } {
  const tests = itemPrices.reduce((a, b) => a + b, 0);
  const fee = mode === "home" ? homeFee : 0;
  return { tests, fee, total: tests + fee };
}

/** LAB-YYMM-#### from a running number. */
export function labOrderNumber(seq: number, now = new Date()): string {
  const yy = String(now.getUTCFullYear()).slice(2);
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `LAB-${yy}${mm}-${String(seq).padStart(4, "0")}`;
}

export interface CatalogTest { id: string; code: string; loinc: string | null; name: string; priceEgp: number; homeCollection: boolean; active: boolean }

/**
 * Matches what the doctor asked for (platform code, LOINC or a lab code) to one lab's own catalog.
 * Matching on LOINC first means "HbA1c" ordered by the doctor finds the lab's "A1C" test.
 */
export function matchToCatalog(
  requested: { code: string; loinc?: string | null }[],
  catalog: CatalogTest[]
): { matched: { requestedCode: string; test: CatalogTest }[]; missing: string[] } {
  const active = catalog.filter((t) => t.active);
  const matched: { requestedCode: string; test: CatalogTest }[] = [];
  const missing: string[] = [];
  for (const r of requested) {
    const code = r.code.trim().toLowerCase();
    const test =
      (r.loinc ? active.find((t) => t.loinc === r.loinc) : undefined) ??
      active.find((t) => t.loinc === r.code) ??
      active.find((t) => t.code.toLowerCase() === code);
    if (test) matched.push({ requestedCode: r.code, test });
    else missing.push(r.code);
  }
  return { matched, missing };
}

/** Whether a lab can do every test of an order at home. */
export function homeEligible(tests: CatalogTest[]): boolean {
  return tests.length > 0 && tests.every((t) => t.homeCollection);
}
