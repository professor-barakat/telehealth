"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Sparkles, AlertTriangle, Video, RefreshCw, HelpCircle } from "lucide-react";
import { api, useApi, useQueryParam } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import { AIMeta, Button, Card, Empty, ErrorBox, Loading, PageHeader, Sources, inputCls, type SourceRef } from "@/components/ui";

interface Apt { id: string; scheduledAt: string; status: string; patientName: string }
interface Cited { text: string; sourceIds: string[] }
interface BriefContent { intakeSummary: string; historySummary: string; keyFindings: Cited[]; riskFlags: Cited[]; suggestedQuestions: string[] }
interface BriefResp { patientName: string; patientId: string; scheduledAt: string; brief: { content: BriefContent; provider: string; model: string; confidence: number | null; sources: SourceRef[]; createdAt: string } | null }

export default function BriefPage() {
  const q = useQueryParam("appointment");
  const apts = useApi<Apt[]>("/api/appointments");
  const options = (apts.data ?? []).filter((a) => ["scheduled", "confirmed", "in-progress"].includes(a.status));
  const [id, setId] = useState("");
  useEffect(() => { if (q) setId(q); else if (!id && options[0]) setId(options[0].id); }, [q, options, id]);
  const [data, setData] = useState<BriefResp | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = async () => {
    setBusy(true); setError(null);
    try { setData(await api<BriefResp>(`/api/doctor/brief/${id}`, { method: "POST" })); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  useEffect(() => {
    if (!id) return;
    setData(null); setError(null);
    api<BriefResp>(`/api/doctor/brief/${id}`).then(async (r) => {
      setData(r);
      if (!r.brief) await generate(); // first open → generate automatically
    }).catch((e) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const b = data?.brief?.content;
  const cite = (ids: string[]) => <Sources sources={(data?.brief?.sources ?? []).filter((s) => ids.includes(s.id))} />;

  return (
    <div className="space-y-6">
      <PageHeader title="Pre-Visit Brief" subtitle="AI summary of intake, history, extracted labs and risk flags — every item links to its source.">
        <select aria-label="Appointment" className={inputCls + " w-72"} value={id} onChange={(e) => setId(e.target.value)}>
          {options.map((a) => <option key={a.id} value={a.id}>{a.patientName} — {formatDateTime(a.scheduledAt)}</option>)}
        </select>
        <Button variant="ai" onClick={generate} loading={busy} disabled={!id}><RefreshCw className="w-4 h-4" />Regenerate</Button>
        {id && <Link href={`/doctor/consultation?appointment=${id}`}><Button><Video className="w-4 h-4" />Start</Button></Link>}
      </PageHeader>
      <ErrorBox error={error} />
      {!id ? <Empty>No upcoming appointments.</Empty> : !b ? <Loading label="Generating brief…" /> : (
        <>
          <AIMeta provider={data?.brief?.provider} model={data?.brief?.model} confidence={data?.brief?.confidence} />
          {b.riskFlags.length > 0 && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
              <p className="font-semibold text-rose-800 flex items-center gap-2 mb-2"><AlertTriangle className="w-4 h-4" />Risk flags</p>
              <ul className="space-y-2">{b.riskFlags.map((f, i) => <li key={i} className="text-sm text-rose-900">{f.text}{cite(f.sourceIds)}</li>)}</ul>
            </div>
          )}
          <div className="grid lg:grid-cols-2 gap-6">
            <Card title="Intake (patient's words, structured)" icon={<Sparkles className="w-4 h-4 text-indigo-600" />}><p className="text-sm text-slate-800 whitespace-pre-wrap">{b.intakeSummary}</p></Card>
            <Card title="History"><p className="text-sm text-slate-800 whitespace-pre-wrap">{b.historySummary}</p></Card>
          </div>
          <Card title="Key findings">
            {!b.keyFindings.length ? <Empty>None.</Empty> : <ul className="space-y-3">{b.keyFindings.map((f, i) => <li key={i} className="text-sm text-slate-800">{f.text}{cite(f.sourceIds)}</li>)}</ul>}
          </Card>
          {b.suggestedQuestions.length > 0 && (
            <Card title="Suggested questions" icon={<HelpCircle className="w-4 h-4 text-slate-500" />}><ul className="list-disc ps-5 text-sm text-slate-700">{b.suggestedQuestions.map((q, i) => <li key={i}>{q}</li>)}</ul></Card>
          )}
        </>
      )}
    </div>
  );
}
