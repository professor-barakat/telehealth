import React from "react";
import type { RowStatus } from "@/lib/migration/types";
import { cn } from "@/lib/utils";

export const STATUS_META: Record<RowStatus, { en: string; ar: string; cls: string }> = {
  new: { en: "New", ar: "جديد", cls: "bg-brand-50 text-brand-700 border-brand-200" },
  matched: { en: "Matched", ar: "متطابق", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  review: { en: "Needs review", ar: "محتاج مراجعة", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  duplicate: { en: "Skipped", ar: "مكرر / متساب", cls: "bg-slate-100 text-slate-600 border-slate-200" },
  rejected: { en: "Rejected", ar: "مرفوض", cls: "bg-red-50 text-red-700 border-red-200" },
};

export function StatusBadge({ status }: { status: RowStatus }) {
  const m = STATUS_META[status];
  return (
    <span className={cn("inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap", m.cls)}>
      {m.en} · {m.ar}
    </span>
  );
}

export function BatchStatusBadge({ status }: { status: string }) {
  const cls =
    status === "committed"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : status === "rolled_back"
        ? "bg-slate-100 text-slate-600 border-slate-200"
        : "bg-amber-50 text-amber-800 border-amber-200";
  const label = status === "committed" ? "Imported" : status === "rolled_back" ? "Rolled back" : "Preview (not imported)";
  return <span className={cn("inline-flex px-2 py-0.5 rounded-full text-xs font-medium border", cls)}>{label}</span>;
}
