"use client";
import React from "react";
import { FlaskConical, Home, Building2, Clock, User } from "lucide-react";
import { Badge } from "@/components/ui";
import { cn, formatDate, formatTime } from "@/lib/utils";
import type { LabOrderView } from "./types";

const STATUS_STYLE: Record<string, string> = {
  requested: "bg-amber-100 text-amber-800",
  booked: "bg-brand-100 text-brand-800",
  collector_assigned: "bg-indigo-100 text-indigo-800",
  on_the_way: "bg-brand-100 text-brand-800",
  sample_collected: "bg-cyan-100 text-cyan-800",
  processing: "bg-sky-100 text-sky-800",
  resulted: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-slate-200 text-muted",
};
const FLAG_STYLE: Record<string, string> = {
  normal: "text-emerald-700", low: "text-amber-700", high: "text-amber-700", critical: "text-rose-700 font-bold",
};
const FLAG_AR: Record<string, string> = { normal: "طبيعي", low: "منخفض", high: "مرتفع", critical: "حرج" };

export function LabStatusBadge({ status, label }: { status: string; label: { en: string; ar: string } }) {
  return <Badge className={STATUS_STYLE[status]}>{label.ar} · {label.en}</Badge>;
}

export function VisitWindow({ start, end }: { start: string | null; end: string | null }) {
  if (!start) return null;
  return <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" />{formatDate(start)} · {formatTime(start)}{end ? `–${formatTime(end)}` : ""}</span>;
}

/** One order: header, where/when, tests with results, and the status history. */
export function LabOrderCard({ order, actions, showPatient }: { order: LabOrderView; actions?: React.ReactNode; showPatient?: boolean }) {
  const showResults = order.status === "resulted";
  return (
    <article aria-label={`Lab order ${order.number}`} className="bg-white rounded-2xl border border-line shadow-sm">
      <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          <FlaskConical className="w-4 h-4 text-brand-600" />{order.number}
          {showPatient && <span className="font-normal text-muted inline-flex items-center gap-1"><User className="w-3.5 h-3.5" />{order.patientName}</span>}
        </div>
        <LabStatusBadge status={order.status} label={order.statusLabel} />
      </div>
      <div className="p-5 space-y-4">
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
          {order.doctorName && <span>طلب د. {order.doctorName.replace(/^Dr\.?\s*/, "")}</span>}
          {!order.doctorName && <span>طلب من المريض</span>}
          {order.lab && <span className="inline-flex items-center gap-1"><Building2 className="w-3.5 h-3.5" />{order.lab.nameAr ?? order.lab.name}</span>}
          {order.mode === "home" && <span className="inline-flex items-center gap-1"><Home className="w-3.5 h-3.5" />زيارة منزلية{order.area ? ` · ${order.area}` : ""}</span>}
          {order.mode === "in_lab" && <span>في المعمل</span>}
          <VisitWindow start={order.visitStart} end={order.visitEnd} />
          {order.collectorName && <span>المندوب: {order.collectorName}</span>}
        </div>
        {order.address && <p className="text-xs text-muted" dir="auto">📍 {order.address}{order.addressNotes ? ` — ${order.addressNotes}` : ""}{order.contactPhone ? ` · ${order.contactPhone}` : ""}</p>}
        {order.clinicalNotes && <p className="text-xs text-muted">Clinical notes: {order.clinicalNotes}</p>}
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="text-xs text-muted"><th className="text-start py-1">Test</th>{showResults ? <><th className="text-start">Result</th><th className="text-start">Range</th><th /></> : <th className="text-end">EGP</th>}</tr></thead>
          <tbody>
            {order.items.map((i) => (
              <tr key={i.id} className="border-t border-slate-100">
                <td className="py-1.5">{i.name}{i.nameAr ? <span className="text-muted"> · {i.nameAr}</span> : null}{!showResults && i.fastingHours ? <span className="block text-[11px] text-amber-700">صيام {i.fastingHours} ساعات</span> : null}</td>
                {showResults ? (
                  <>
                    <td>{i.value ?? i.valueText ?? "—"} {i.unit ?? ""}</td>
                    <td className="text-xs text-muted">{i.refLow ?? ""}{i.refLow != null || i.refHigh != null ? "–" : ""}{i.refHigh ?? ""}</td>
                    <td className={cn("text-xs", i.flag ? FLAG_STYLE[i.flag] : "")}>{i.flag ? FLAG_AR[i.flag] : ""}</td>
                  </>
                ) : <td className="text-end text-muted">{i.priceEgp || "—"}</td>}
              </tr>
            ))}
          </tbody>
        </table></div>
        {order.totalEgp > 0 && (
          <p className="text-xs text-muted text-end">
            التحاليل {order.testsTotalEgp} ج{order.homeVisitFeeEgp ? ` + الزيارة ${order.homeVisitFeeEgp} ج` : ""} = <b>{order.totalEgp} ج.م</b> (تدفع في المعمل أو للمندوب)
          </p>
        )}
        {order.cancelReason && <p className="text-xs text-muted">سبب الإلغاء: {order.cancelReason}</p>}
        {actions}
        <details className="text-[11px] text-muted">
          <summary className="cursor-pointer">History</summary>
          <ul className="mt-1 space-y-0.5">{order.events.map((e, k) => <li key={k}>{formatDate(e.at)} {formatTime(e.at)} · {e.status}{e.note ? ` · ${e.note}` : ""}</li>)}</ul>
        </details>
      </div>
    </article>
  );
}
