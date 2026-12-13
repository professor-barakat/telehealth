"use client";

import React, { useState } from "react";
import { Cpu } from "lucide-react";
import { useApi } from "@/lib/api";
import { cn, formatDateTime, getStatusColor } from "@/lib/utils";
import { Badge, Card, ErrorBox, Loading, PageHeader } from "@/components/ui";

interface Out { id: string; serviceType: string; status: string; provider: string; model: string; confidence: number | null; reviewStatus: string; error: string | null; latencyMs: number | null; createdAt: string }

export default function AIMonitor() {
  const [status, setStatus] = useState("");
  const { data, error, loading } = useApi<{ provider: string; model: string; outputs: Out[] }>(`/api/admin/ai${status ? `?status=${status}` : ""}`);
  return (
    <div className="space-y-6">
      <PageHeader title="AI monitor" subtitle="Metadata of every AI output (content stays clinical-only). Low confidence and failures are highlighted." />
      {data && <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-900 flex items-center gap-2"><Cpu className="w-4 h-4" />Active provider: <b>{data.provider}</b> · model <b>{data.model}</b>{data.provider === "mock" && " — set ANTHROPIC_API_KEY to use Claude."}</div>}
      <div className="flex gap-2">{["", "completed", "failed"].map((s) => <button key={s} onClick={() => setStatus(s)} className={cn("px-3 py-1.5 rounded-full text-xs font-medium", status === s ? "bg-slate-800 text-white" : "bg-slate-100 text-slate-600")}>{s || "all"}</button>)}</div>
      <ErrorBox error={error} />
      <Card>
        {loading && !data ? <Loading /> : (
          <table className="w-full text-sm">
            <thead><tr className="text-xs text-slate-500"><th className="text-start py-2">Time</th><th className="text-start">Service</th><th className="text-start">Status</th><th className="text-start">Model</th><th className="text-start">Confidence</th><th className="text-start">Review</th><th className="text-start">Latency</th></tr></thead>
            <tbody>{(data?.outputs ?? []).map((o) => (
              <tr key={o.id} className="border-t border-slate-100">
                <td className="py-2 text-xs whitespace-nowrap">{formatDateTime(o.createdAt)}</td>
                <td>{o.serviceType}</td>
                <td><Badge className={getStatusColor(o.status)}>{o.status}</Badge>{o.error && <span className="block text-[10px] text-rose-600">{o.error}</span>}</td>
                <td className="text-xs">{o.provider === "mock" ? "mock" : o.model}</td>
                <td className={cn("text-xs", o.confidence != null && o.confidence < 0.5 && "text-rose-600 font-semibold")}>{o.confidence != null ? `${Math.round(o.confidence * 100)}%` : "—"}</td>
                <td><Badge className={getStatusColor(o.reviewStatus)}>{o.reviewStatus}</Badge></td>
                <td className="text-xs">{o.latencyMs != null ? `${o.latencyMs} ms` : "—"}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
