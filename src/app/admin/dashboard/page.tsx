"use client";

import React from "react";
import { Users, Stethoscope, Calendar, Cpu, AlertTriangle, ShieldAlert, Siren, FileSearch } from "lucide-react";
import { useApi } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import { Card, ErrorBox, Loading, PageHeader, TableScroll } from "@/components/ui";
import { KpiPanel } from "@/components/admin/KpiPanel";

interface Stats {
  patients: number; doctors: number; aptsToday: number; completedToday: number; aiTotal: number; aiFailed: number; overrides: number; escalations: number;
  aiByService: { serviceType: string; count: number; avgConfidence: number | null; avgLatencyMs: number | null }[];
  soapReview: Record<string, number>;
  recentAudit: { id: string; action: string; resource: string; details: string | null; userName: string; createdAt: string }[];
}

export default function AdminDashboard() {
  const { data, error, loading } = useApi<Stats>("/api/admin/stats");
  if (loading) return <Loading />;
  if (error || !data) return <ErrorBox error={error} />;
  const totalReviewed = Object.values(data.soapReview).reduce((a, b) => a + b, 0);
  const cards = [
    ["Patients", data.patients, Users], ["Doctors", data.doctors, Stethoscope], ["Appointments today", `${data.completedToday}/${data.aptsToday}`, Calendar],
    ["AI outputs", data.aiTotal, Cpu], ["AI failures", data.aiFailed, AlertTriangle], ["Rx safety overrides", data.overrides, ShieldAlert], ["Chatbot escalations", data.escalations, Siren],
  ] as const;
  return (
    <div className="space-y-6">
      <PageHeader title="Admin dashboard" subtitle="Live numbers from the database." />
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map(([l, v, Icon]) => <div key={l} className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3"><Icon className="w-5 h-5 text-slate-500" /><div><p className="text-xs text-slate-500">{l}</p><p className="text-xl font-bold text-slate-900">{v}</p></div></div>)}
      </div>
      <KpiPanel />
      <div className="grid lg:grid-cols-2 gap-6">
        <Card title="AI services (quality oversight)" icon={<Cpu className="w-4 h-4 text-indigo-600" />}>
          <TableScroll><table className="w-full text-sm">
            <thead><tr className="text-xs text-slate-500 text-start"><th className="text-start py-1">Service</th><th>Calls</th><th>Avg conf.</th><th>Avg latency</th></tr></thead>
            <tbody>{data.aiByService.map((s) => <tr key={s.serviceType} className="border-t border-slate-100"><td className="py-1.5">{s.serviceType}</td><td className="text-center">{s.count}</td><td className="text-center">{s.avgConfidence != null ? `${Math.round(s.avgConfidence * 100)}%` : "—"}</td><td className="text-center">{s.avgLatencyMs != null ? `${Math.round(s.avgLatencyMs)} ms` : "—"}</td></tr>)}</tbody>
          </table></TableScroll>
          <p className="text-xs text-slate-500 mt-3">SOAP drafts reviewed: {totalReviewed} — {Object.entries(data.soapReview).map(([k, v]) => `${k}: ${v}`).join(" · ") || "none yet"}. A high &ldquo;edited&rdquo;/&ldquo;rejected&rdquo; share means the drafts need prompt tuning.</p>
        </Card>
        <Card title="Recent activity" icon={<FileSearch className="w-4 h-4 text-slate-500" />}>
          <div className="divide-y divide-slate-100">{data.recentAudit.map((a) => <div key={a.id} className="py-2 text-sm"><p><b>{a.userName}</b> · {a.action} · {a.resource}</p><p className="text-xs text-slate-500">{a.details} · {formatDateTime(a.createdAt)}</p></div>)}</div>
        </Card>
      </div>
    </div>
  );
}
