"use client";

// T-115: real KPIs on the admin dashboard, from /api/admin/analytics (T-103).
import React, { useState } from "react";
import { BarChart3, Download } from "lucide-react";
import { useApi } from "@/lib/api";
import { Card, ErrorBox, Loading } from "@/components/ui";
import { clinicToday } from "@/lib/time";

interface Kpis {
  from: string; to: string; by: "day" | "week";
  appointments: { total: number; completed: number; cancelled: number; noShow: number; noShowRate: number | null; cancelRate: number | null; medianLeadDays: number | null; bySpecialty: { specialty: string; count: number }[]; series: { bucket: string; booked: number; completed: number; cancelled: number; noShow: number }[] };
  labs: { ordered: number; booked: number; homeShare: number | null; resulted: number; cancelled: number; medianTurnaroundHours: number | null };
  revenue: { paidEgp: number; refundedEgp: number; netEgp: number; series: { bucket: string; paidEgp: number; refundedEgp: number }[] };
  newPatients: number; triage: Record<string, number>; waitlist: Record<string, number>; ai: Record<string, number>;
}

const pct = (x: number | null) => (x == null ? "—" : `${Math.round(x * 100)}%`);
const RANGES = [7, 30, 90] as const;

function Bars({ data }: { data: { label: string; a: number; b: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.a));
  const w = 100 / Math.max(1, data.length);
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="w-full h-32" role="img" aria-label="Appointments per period">
      {data.map((d, i) => (
        <g key={d.label}>
          <title>{`${d.label}: ${d.a} booked, ${d.b} completed`}</title>
          <rect x={i * w + w * 0.15} width={w * 0.7} y={40 - (d.a / max) * 38} height={(d.a / max) * 38} className="fill-brand-200" />
          <rect x={i * w + w * 0.15} width={w * 0.7} y={40 - (d.b / max) * 38} height={(d.b / max) * 38} className="fill-brand-600" />
        </g>
      ))}
    </svg>
  );
}

export function KpiPanel() {
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const to = clinicToday();
  const from = new Date(new Date(to + "T12:00:00Z").getTime() - (days - 1) * 864e5).toISOString().slice(0, 10);
  const by = days > 31 ? "week" : "day";
  const qs = `from=${from}&to=${to}&by=${by}`;
  const { data, error, loading } = useApi<Kpis>(`/api/admin/analytics?${qs}`);
  const a = data?.appointments;
  const tiles: [string, string | number][] = data && a ? [
    ["Appointments", a.total], ["No-show rate", pct(a.noShowRate)], ["Cancelled", pct(a.cancelRate)], ["Median days booked ahead", a.medianLeadDays ?? "—"],
    ["New patients", data.newPatients], ["Net revenue (EGP)", data.revenue.netEgp], ["Lab orders", data.labs.ordered], ["Home visits", pct(data.labs.homeShare)],
    ["Lab turnaround (h)", data.labs.medianTurnaroundHours ?? "—"], ["Emergency triages", data.triage.emergency ?? 0], ["Waitlist booked", data.waitlist.booked ?? 0], ["AI failures", data.ai.failed ?? 0],
  ] : [];
  return (
    <Card
      title={`Last ${days} days`}
      icon={<BarChart3 className="w-4 h-4 text-brand-600" />}
      actions={
        <div className="flex items-center gap-2 text-xs">
          {RANGES.map((r) => <button key={r} onClick={() => setDays(r)} className={`px-2 py-1 rounded ${r === days ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-700"}`}>{r}d</button>)}
          <a href={`/api/admin/analytics?${qs}&format=csv`} className="inline-flex items-center gap-1 text-brand-600 hover:underline"><Download className="w-3.5 h-3.5" />CSV</a>
        </div>
      }
    >
      <ErrorBox error={error} />
      {loading || !data || !a ? <Loading /> : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {tiles.map(([l, v]) => <div key={l} className="rounded-lg border border-slate-200 p-3"><p className="text-xs text-slate-500">{l}</p><p className="text-lg font-bold text-slate-900">{v}</p></div>)}
          </div>
          <div>
            <p className="text-xs text-slate-500 mb-1">Appointments per {by}: light = booked, dark = completed</p>
            <Bars data={a.series.map((s) => ({ label: s.bucket, a: s.booked, b: s.completed }))} />
          </div>
          {!!a.bySpecialty.length && (
            <p className="text-xs text-slate-600">By specialty: {a.bySpecialty.map((s) => `${s.specialty} ${s.count}`).join(" · ")}</p>
          )}
        </div>
      )}
    </Card>
  );
}
