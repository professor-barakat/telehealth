"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useLang } from "@/components/shared/AppShell";
import Link from "next/link";
import { ArrowLeft, Check, Trash2 } from "lucide-react";
import { api } from "@/components/admin/import/api";
import { formatDateTime } from "@/lib/utils";

interface Item {
  id: string; rowIndex: number; kind: string; raw: Record<string, unknown>; reason: string; status: string; createdAt: string;
  batch: { id: string; fileName: string; sourceType: string; hospital: { name: string } };
}

function rawSummary(raw: Record<string, unknown>): string {
  const pick = ["name", "nationalId", "mrn", "localCode", "value", "modality", "description", "studyDate", "takenAt"];
  const patient = raw.patient as Record<string, unknown> | undefined;
  const parts = pick.map((k) => raw[k]).filter((v) => v != null && v !== "");
  if (patient) parts.unshift(patient.nationalId ?? patient.mrn ?? patient.name);
  return (parts.length ? parts : Object.values(raw).filter((v) => typeof v === "string" || typeof v === "number").slice(0, 6)).join(" · ");
}

export default function QuarantinePage() {
  const { t } = useLang();
  const [items, setItems] = useState<Item[]>([]);
  const [status, setStatus] = useState("pending");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    const batchId = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("batchId") : null;
    const q = new URLSearchParams({ status, ...(batchId ? { batchId } : {}) });
    api<{ items: Item[] }>(`/api/import/quarantine?${q}`).then((d) => setItems(d.items)).catch((e) => setError(e.message));
  }, [status]);
  useEffect(() => { load(); }, [load]);

  const setItemStatus = async (id: string, s: string) => {
    try {
      await api(`/api/import/quarantine/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: s }) });
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl">
      <div>
        <Link href="/admin/import" className="inline-flex items-center gap-1 text-sm text-muted hover:text-slate-800"><ArrowLeft className="w-4 h-4" /> Migration wizard</Link>
        <h1 className="text-xl sm:text-2xl font-bold text-ink mt-1">{t("Quarantine", "سجلات محجوزة للمراجعة")}</h1>
        <p className="text-sm text-muted">Rows that failed validation or need a human decision. Fix them at the source and re-import, then mark them resolved.
          <span className="block" dir="rtl">الصفوف اللي اترفضت أو محتاجة قرار. صلّحها في الملف الأصلي واعمل import تاني، وبعدين علّمها إنها اتحلت.</span></p>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      <div className="flex gap-2">
        {["pending", "resolved", "discarded"].map((s) => (
          <button key={s} onClick={() => setStatus(s)} className={`px-3 py-1.5 rounded-lg text-sm border ${status === s ? "bg-slate-800 text-white border-slate-800" : "bg-white border-line"}`}>{s}</button>
        ))}
      </div>
      <div className="bg-white rounded-2xl border border-line overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-page text-left text-xs text-muted">
            <tr><th className="px-4 py-2">Source</th><th className="px-4 py-2">Row</th><th className="px-4 py-2">Data</th><th className="px-4 py-2">Reason</th><th className="px-4 py-2"></th></tr>
          </thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.id} className="border-t border-slate-100 align-top">
                <td className="px-4 py-3"><div className="text-slate-800">{it.batch.hospital.name}</div><div className="text-xs text-muted">{it.batch.fileName} · {formatDateTime(it.createdAt)}</div></td>
                <td className="px-4 py-3 text-muted whitespace-nowrap">{it.kind} #{it.rowIndex}</td>
                <td className="px-4 py-3 text-slate-800 max-w-xs" dir="auto">{rawSummary(it.raw)}</td>
                <td className="px-4 py-3 text-slate-700 max-w-md" dir="rtl">{it.reason}</td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  {it.status === "pending" ? (
                    <div className="inline-flex gap-1">
                      <button onClick={() => setItemStatus(it.id, "resolved")} className="inline-flex items-center gap-1 px-2 py-1 rounded border border-emerald-200 text-emerald-700 text-xs"><Check className="w-3 h-3" /> Resolved</button>
                      <button onClick={() => setItemStatus(it.id, "discarded")} className="inline-flex items-center gap-1 px-2 py-1 rounded border border-line text-muted text-xs"><Trash2 className="w-3 h-3" /> Discard</button>
                    </div>
                  ) : (
                    <button onClick={() => setItemStatus(it.id, "pending")} className="px-2 py-1 rounded border border-line text-xs">Reopen</button>
                  )}
                </td>
              </tr>
            ))}
            {!items.length && <tr><td colSpan={5} className="px-4 py-8 text-center text-muted">Nothing here.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
