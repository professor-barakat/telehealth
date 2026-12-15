"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, XCircle, Save, Pill, CalendarCheck, Tag, AlertCircle } from "lucide-react";
import { api, useApi, useQueryParam } from "@/lib/api";
import { cn, formatDateTime, getStatusColor } from "@/lib/utils";
import { AIMeta, Badge, Button, Card, Empty, ErrorBox, Loading, PageHeader, inputCls } from "@/components/ui";

interface Apt { id: string; scheduledAt: string; status: string; patientName: string }
interface Icd { code: string; description: string; confidence?: number; accepted: boolean }
interface Note { id: string; subjective: string; objective: string; assessment: string; plan: string; icd10: Icd[]; status: string; version: number; signedAt: string | null }
interface Resp { appointment: { id: string; patientId: string; patientName: string; scheduledAt: string }; note: Note | null; ai: { provider: string; model: string; confidence: number | null; missingInfo: string[] } | null }

const FIELDS = [["subjective", "Subjective"], ["objective", "Objective"], ["assessment", "Assessment"], ["plan", "Plan"]] as const;

export default function SoapPage() {
  const q = useQueryParam("appointment");
  const apts = useApi<Apt[]>("/api/appointments");
  const [id, setId] = useState("");
  useEffect(() => { if (q) setId(q); }, [q]);
  const { data, error, loading, reload } = useApi<Resp>(id ? `/api/soap?appointmentId=${id}` : null);
  const [note, setNote] = useState<Note | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { setNote(data?.note ?? null); }, [data]);

  const act = async (action: "save" | "sign" | "reject") => {
    if (!note) return;
    setBusy(action); setErr(null);
    try {
      await api(`/api/soap/${note.id}`, { method: "PATCH", json: { action, subjective: note.subjective, objective: note.objective, assessment: note.assessment, plan: note.plan, icd10: note.icd10 } });
      reload();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  };
  const regenerate = async () => {
    setBusy("gen"); setErr(null);
    try { await api("/api/soap/generate", { method: "POST", json: { appointmentId: id, doctorNotes: localStorage.getItem(`notes-${id}`) ?? "" } }); reload(); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  };
  const locked = note?.status === "signed";

  return (
    <div className="space-y-6">
      <PageHeader title="SOAP Note" subtitle="AI draft from transcript + intake + your notes. You edit, accept codes, and sign — nothing reaches the patient before you sign.">
        <select aria-label="Appointment" className={inputCls + " w-72"} value={id} onChange={(e) => setId(e.target.value)}>
          <option value="">Select appointment…</option>
          {(apts.data ?? []).filter((a) => a.status !== "cancelled").map((a) => <option key={a.id} value={a.id}>{a.patientName} — {formatDateTime(a.scheduledAt)} ({a.status})</option>)}
        </select>
      </PageHeader>
      <ErrorBox error={error || err} />
      {!id ? <Empty>Select an appointment.</Empty> : loading && !data ? <Loading /> : !note ? (
        <Card><Empty>No draft yet. <Button variant="ai" onClick={regenerate} loading={busy === "gen"}>Generate AI draft</Button></Empty></Card>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900">{data?.appointment.patientName} · v{note.version} <Badge className={getStatusColor(note.status)}>{note.status}</Badge></p>
              {data?.ai && <AIMeta provider={data.ai.provider} model={data.ai.model} confidence={data.ai.confidence} note="Draft — clinician sign-off required" />}
            </div>
            {!locked && <Button variant="ai" onClick={regenerate} loading={busy === "gen"}>Regenerate</Button>}
          </div>
          {data?.ai?.missingInfo?.length ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 flex gap-2"><AlertCircle className="w-4 h-4 mt-0.5" /><span><b>Documentation gaps:</b> {data.ai.missingInfo.join(", ")}</span></div>
          ) : null}
          <Card>
            <div className="space-y-4">
              {FIELDS.map(([k, label]) => (
                <label key={k} className="block">
                  <span className="block text-sm font-semibold text-slate-800 mb-1">{label}</span>
                  <textarea rows={k === "plan" ? 5 : 3} disabled={locked} className={inputCls} value={note[k]} onChange={(e) => setNote({ ...note, [k]: e.target.value })} />
                </label>
              ))}
            </div>
          </Card>
          <Card title="ICD-10 suggestions" icon={<Tag className="w-4 h-4 text-indigo-600" />}>
            {!note.icd10.length ? <Empty>No codes suggested.</Empty> : (
              <div className="flex flex-wrap gap-2">
                {note.icd10.map((c, i) => (
                  <button key={c.code} disabled={locked} onClick={() => setNote({ ...note, icd10: note.icd10.map((x, j) => (j === i ? { ...x, accepted: !x.accepted } : x)) })}
                    className={cn("text-start px-3 py-2 rounded-lg border text-xs", c.accepted ? "bg-emerald-50 border-emerald-300 text-emerald-900" : "bg-white border-slate-200 text-slate-600")}>
                    <b>{c.code}</b> {c.description}{c.confidence != null && <span className="text-slate-500"> · {Math.round(c.confidence * 100)}%</span>}
                    <span className="block text-[10px] mt-0.5">{c.accepted ? "✓ accepted" : "click to accept"}</span>
                  </button>
                ))}
              </div>
            )}
          </Card>
          {locked ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-emerald-900 flex items-center gap-2"><CheckCircle2 className="w-5 h-5" />Signed. The patient now sees a plain-Arabic summary of this note.</p>
              <div className="flex gap-2">
                <Link href={`/doctor/prescription?patient=${data?.appointment.patientId}&appointment=${id}`}><Button variant="secondary"><Pill className="w-4 h-4" />Prescription</Button></Link>
                <Link href={`/doctor/follow-up?patient=${data?.appointment.patientId}&appointment=${id}`}><Button variant="secondary"><CalendarCheck className="w-4 h-4" />Follow-up</Button></Link>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => act("reject")} loading={busy === "reject"}><XCircle className="w-4 h-4" />Reject draft</Button>
              <Button variant="secondary" onClick={() => act("save")} loading={busy === "save"}><Save className="w-4 h-4" />Save</Button>
              <Button onClick={() => act("sign")} loading={busy === "sign"}><CheckCircle2 className="w-4 h-4" />Sign</Button>
            </div>
          )}
          <p className="text-xs text-slate-500">Tip: write the prescription before signing so it&apos;s included in the patient&apos;s summary.</p>
        </>
      )}
    </div>
  );
}
