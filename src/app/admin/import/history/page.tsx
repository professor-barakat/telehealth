"use client";

import React, { useEffect, useState } from "react";
import { useLang } from "@/components/shared/AppShell";
import Link from "next/link";
import { ArrowLeft, RotateCcw, Loader2, ShieldAlert, FileCheck2 } from "lucide-react";
import { api, postJson } from "@/components/admin/import/api";
import { BatchStatusBadge } from "@/components/admin/import/StatusBadge";
import { SOURCE_LABELS, type BatchCounts, type SourceType } from "@/lib/migration/types";
import { formatDateTime } from "@/lib/utils";

interface BatchDto {
  id: string; sourceType: SourceType; fileName: string; status: string; counts: BatchCounts;
  createdAt: string; committedAt: string | null; rolledBackAt: string | null;
  hospital: { id: string; name: string; type: string };
  _count: { quarantine: number };
}

export default function ImportHistoryPage() {
  const { t } = useLang();
  const [batches, setBatches] = useState<BatchDto[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = () => api<{ batches: BatchDto[] }>("/api/import/batches").then((d) => setBatches(d.batches)).catch((e) => setMsg({ ok: false, text: e.message }));
  useEffect(() => { load(); }, []);

  const rollback = async (b: BatchDto) => {
    if (busy) return;
    setBusy(b.id);
    setMsg(null);
    try {
      const r = await postJson<{ observations: number; imagingStudies: number; patients: number; keptPatients: number }>(`/api/import/batches/${b.id}/rollback`, {});
      setMsg({ ok: true, text: `Rolled back ${b.fileName}: removed ${r.patients} patients, ${r.observations} lab results, ${r.imagingStudies} imaging studies${r.keptPatients ? ` (kept ${r.keptPatients} patients who already used the platform)` : ""}.` });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex items-end justify-between gap-4">
        <div>
          <Link href="/admin/import" className="inline-flex items-center gap-1 text-sm text-muted hover:text-slate-800"><ArrowLeft className="w-4 h-4" /> Migration wizard</Link>
          <h1 className="text-xl sm:text-2xl font-bold text-ink mt-1">{t("Import history", "سجل الاستيراد")}</h1>
          <p className="text-sm text-muted">Every import is a batch: each row it wrote carries the batch id, so a whole import can be undone.</p>
        </div>
      </div>
      {msg && <div className={`rounded-lg border px-4 py-3 text-sm ${msg.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`} dir="auto">{msg.text}</div>}
      <div className="bg-white rounded-2xl border border-line overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-page text-left text-xs text-muted">
            <tr><th className="px-4 py-2">When</th><th className="px-4 py-2">Hospital / center</th><th className="px-4 py-2">Source</th><th className="px-4 py-2">{t("Status", "الحالة")}</th><th className="px-4 py-2">Result</th><th className="px-4 py-2"></th></tr>
          </thead>
          <tbody>
            {batches.map((b) => (
              <tr key={b.id} className="border-t border-slate-100 align-top">
                <td className="px-4 py-3 whitespace-nowrap text-muted">{formatDateTime(b.committedAt ?? b.createdAt)}</td>
                <td className="px-4 py-3 text-slate-800">{b.hospital.name}</td>
                <td className="px-4 py-3"><div className="text-slate-800">{SOURCE_LABELS[b.sourceType]?.en}</div><div className="text-xs text-muted">{b.fileName}</div></td>
                <td className="px-4 py-3"><BatchStatusBadge status={b.status} /></td>
                <td className="px-4 py-3 text-xs text-muted">
                  {b.status === "preview" ? `${b.counts.total} rows checked, not imported` : (
                    <>
                      +{b.counts.createdPatients ?? 0} patients, {b.counts.linkedPatients ?? 0} linked, {b.counts.observations ?? 0} labs, {b.counts.imagingStudies ?? 0} studies
                      {b._count.quarantine > 0 && <Link href={`/admin/import/quarantine?batchId=${b.id}`} className="ml-2 inline-flex items-center gap-1 text-amber-800 hover:underline"><ShieldAlert className="w-3 h-3" />{b._count.quarantine} in quarantine</Link>}
                    </>
                  )}
                </td>
                <td className="px-4 py-3 text-right">
                  {b.status === "committed" && (
                    <button onClick={() => rollback(b)} disabled={!!busy} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-line text-xs whitespace-nowrap hover:bg-page disabled:opacity-50">
                      {busy === b.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCcw className="w-3 h-3" />} Roll back
                    </button>
                  )}
                  {(b.status === "committed" || b.status === "rolled_back") && (
                    <a href={`/api/import/batches/${b.id}/reconcile?format=csv`} className="ml-2 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-line text-xs whitespace-nowrap hover:bg-page">
                      <FileCheck2 className="w-3 h-3" /> Reconciliation
                    </a>
                  )}
                </td>
              </tr>
            ))}
            {!batches.length && <tr><td colSpan={6} className="px-4 py-8 text-center text-muted">No imports yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
