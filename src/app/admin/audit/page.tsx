"use client";

import React, { useState } from "react";
import { Search } from "lucide-react";
import { useApi } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import { Badge, Card, ErrorBox, Loading, PageHeader, inputCls, TableScroll } from "@/components/ui";

interface Log { id: string; action: string; resource: string; resourceId: string | null; details: string | null; ipAddress: string | null; createdAt: string; userName: string; userRole: string | null }
const ACTIONS = ["", "LOGIN", "LOGIN_FAILED", "VIEW", "CREATE", "UPDATE", "UPLOAD", "SIGN", "PRESCRIBE", "PRESCRIBE_OVERRIDE", "CONSENT_GRANTED", "CONSENT_REVOKED", "AI_TRIAGE", "AI_SOAP_DRAFT", "AI_EXTRACT", "AI_RECORD_QA", "AI_IMAGE", "CHAT_ESCALATION"];

export default function AuditPage() {
  const [action, setAction] = useState("");
  const [q, setQ] = useState("");
  const { data, error, loading } = useApi<Log[]>(`/api/admin/audit?action=${action}&q=${encodeURIComponent(q)}`);
  return (
    <div className="space-y-6">
      <PageHeader title="Audit log" subtitle="Every sign-in, record view, AI call, prescription, consent change and sign-off is recorded." />
      <div className="flex flex-col sm:flex-row gap-2">
        <select aria-label="Filter by action" className={inputCls + " sm:w-56"} value={action} onChange={(e) => setAction(e.target.value)}>{ACTIONS.map((a) => <option key={a} value={a}>{a || "All actions"}</option>)}</select>
        <div className="relative flex-1"><Search className="w-4 h-4 absolute start-3 top-2.5 text-slate-500" /><input aria-label="Search details…" className={inputCls + " ps-9"} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search details…" /></div>
      </div>
      <ErrorBox error={error} />
      <Card>
        {loading && !data ? <Loading /> : (
          <TableScroll><table className="w-full min-w-[44rem] text-sm">
            <thead><tr className="text-xs text-slate-500"><th className="text-start py-2">Time</th><th className="text-start">User</th><th className="text-start">Action</th><th className="text-start">Resource</th><th className="text-start">Details</th><th className="text-start">IP</th></tr></thead>
            <tbody>{(data ?? []).map((l) => (
              <tr key={l.id} className="border-t border-slate-100 align-top">
                <td className="py-2 whitespace-nowrap text-xs">{formatDateTime(l.createdAt)}</td>
                <td>{l.userName}{l.userRole && <span className="block text-[10px] text-slate-500">{l.userRole}</span>}</td>
                <td><Badge className={l.action.includes("OVERRIDE") || l.action.includes("FAILED") || l.action.includes("ESCALATION") ? "bg-rose-100 text-rose-800" : l.action.startsWith("AI_") ? "bg-indigo-100 text-indigo-800" : undefined}>{l.action}</Badge></td>
                <td className="text-xs">{l.resource}</td><td className="text-xs text-slate-600">{l.details}</td><td className="text-xs text-slate-500">{l.ipAddress ?? "—"}</td>
              </tr>
            ))}</tbody>
          </table></TableScroll>
        )}
      </Card>
    </div>
  );
}
