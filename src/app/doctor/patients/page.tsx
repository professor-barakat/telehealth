"use client";

import React, { useEffect, useState } from "react";
import { Search, Activity, FileText, ImageIcon, MessageSquareText, CheckCircle2, AlertTriangle, ExternalLink, ScanSearch, Plus } from "lucide-react";
import { api, useApi, useQueryParam } from "@/lib/api";
import { cn, formatDate } from "@/lib/utils";
import { VITALS } from "@/lib/vitals";
import { AIMeta, Badge, Button, Card, Empty, ErrorBox, Field, Loading, PageHeader, Sources, inputCls, type SourceRef } from "@/components/ui";
import { VitalsChart } from "@/components/VitalsChart";
import { RecordEditor } from "@/components/doctor/RecordEditor";
import { DoctorImagingOrders } from "@/components/imaging/ImagingOrders";

interface PatientRow { id: string; name: string; age: number; gender: string; allergies: string[]; lastAppointment: string | null }
interface Obs { id: string; code: string; label: string; value: number; unit: string | null; source: string; verified: boolean; takenAt: string }
interface Doc { id: string; name: string; type: string; mimeType: string; isExternal: boolean; sourceSystem: string | null; extractedText: string | null; uploadedAt: string }
interface Record {
  id: string; name: string; age: number; gender: string; bloodType: string | null; mrn: string | null;
  allergies: string[]; chronicConditions: string[]; currentMedications: string[];
  observations: Obs[]; alerts: { code: string; level: string; message: string }[];
  documents: Doc[]; imaging: { id: string; modality: string; description: string; studyDate: string; sourceSystem: string | null; reportText: string | null }[];
  visits: { id: string; date: string; status: string; doctorName: string; note: { assessment: string; status: string } | null }[];
}
interface QA { answer: string; citations: { sourceId: string; quote: string }[]; insufficientData: boolean; confidence: number; sources: SourceRef[]; provider: string; model: string }
interface ImgRead { imageType: string; qualityAdequate: boolean; findings: { finding: string; location: string; confidence: number }[]; impression: string; urgentReview: boolean; limitations: string; confidence: number; provider: string; model: string }

export default function DoctorPatientsPage() {
  const q = useQueryParam("patient");
  const list = useApi<PatientRow[]>("/api/doctor/patients");
  const [search, setSearch] = useState("");
  const [id, setId] = useState<string | null>(null);
  useEffect(() => { if (q) setId(q); else if (q === null && !id && list.data?.[0]) setId(list.data[0].id); }, [q, list.data, id]);
  const rec = useApi<Record>(id ? `/api/doctor/patients/${id}` : null);

  const [question, setQuestion] = useState("");
  const [qa, setQa] = useState<QA | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [reads, setReads] = useState<Record_<ImgRead>>({});
  const [vCode, setVCode] = useState("bp_systolic");
  const [vVal, setVVal] = useState("");
  useEffect(() => { setQa(null); setReads({}); }, [id]);

  const ask = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy("qa"); setErr(null);
    try { setQa(await api<QA>(`/api/doctor/patients/${id}/qa`, { method: "POST", json: { question } })); } catch (x) { setErr((x as Error).message); } finally { setBusy(null); }
  };
  const verify = async (oid: string) => { await api(`/api/observations/${oid}`, { method: "PATCH" }); rec.reload(); };
  const analyze = async (d: Doc) => {
    setBusy(d.id); setErr(null);
    try { const r = await api<ImgRead>(`/api/documents/${d.id}/analyze`, { method: "POST", json: { question: "" } }); setReads((s) => ({ ...s, [d.id]: r })); } catch (x) { setErr((x as Error).message); } finally { setBusy(null); }
  };
  const extract = async (d: Doc) => {
    setBusy(d.id); setErr(null);
    try { await api(`/api/documents/${d.id}/extract`, { method: "POST" }); rec.reload(); } catch (x) { setErr((x as Error).message); } finally { setBusy(null); }
  };
  const addVital = async (e: React.FormEvent) => {
    e.preventDefault();
    try { await api(`/api/patients/${id}/observations`, { method: "POST", json: { code: vCode, value: Number(vVal) } }); setVVal(""); rec.reload(); } catch (x) { setErr((x as Error).message); }
  };

  const r = rec.data;
  const codes = r ? [...new Set(r.observations.map((o) => o.code))] : [];
  const filtered = (list.data ?? []).filter((p) => p.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-6">
      <PageHeader title="Patient Record" subtitle="Trends with deterioration alerts, AI-extracted values to verify, documents/imaging with assistive AI reads, and Q&A over the record with sources." />
      <div className="grid lg:grid-cols-4 gap-6">
        <Card className="lg:col-span-1">
          <div className="relative mb-3"><Search className="w-4 h-4 absolute start-3 top-2.5 text-slate-500" /><input aria-label="Search…" className={inputCls + " ps-9"} placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
          <div className="space-y-1">
            {filtered.map((p) => (
              <button key={p.id} onClick={() => setId(p.id)} className={cn("w-full text-start px-3 py-2 rounded-lg text-sm", id === p.id ? "bg-brand-50 text-brand-800 border border-brand-200" : "hover:bg-slate-50")}>
                <p className="font-medium">{p.name}</p><p className="text-xs text-slate-500">{p.age}y {p.gender}</p>
              </button>
            ))}
          </div>
        </Card>
        <div className="lg:col-span-3 space-y-6">
          <ErrorBox error={err || rec.error} />
          {!r ? <Loading /> : (
            <>
              <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap gap-x-8 gap-y-2 text-sm">
                <div><p className="text-xs text-slate-500">Patient</p><p className="font-semibold">{r.name}</p></div>
                <div><p className="text-xs text-slate-500">Age/Sex</p><p>{r.age} / {r.gender}</p></div>
                <div><p className="text-xs text-slate-500">Blood</p><p>{r.bloodType ?? "—"}</p></div>
                <div><p className="text-xs text-slate-500">MRN</p><p>{r.mrn ?? "—"}</p></div>
                <div><p className="text-xs text-slate-500">Allergies</p><p className={r.allergies.length ? "text-rose-700 font-semibold" : ""}>{r.allergies.join(", ") || "None recorded"}</p></div>
                <div><p className="text-xs text-slate-500">Chronic</p><p>{r.chronicConditions.join(", ") || "—"}</p></div>
                <div><p className="text-xs text-slate-500">Regular meds</p><p>{r.currentMedications.join(", ") || "—"}</p></div>
                <RecordEditor key={r.id} patientId={r.id} value={r} onSaved={rec.reload} />
              </div>

              <Card title="Ask the record" icon={<MessageSquareText className="w-4 h-4 text-indigo-600" />}>
                <form onSubmit={ask} className="flex gap-2"><input aria-label="Question about this patient’s record" className={inputCls} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="e.g. How has his blood pressure changed since the dose increase?" /><Button variant="ai" type="submit" loading={busy === "qa"} disabled={question.length < 3}>Ask</Button></form>
                {qa && (
                  <div className="mt-3 rounded-lg bg-indigo-50/50 border border-indigo-100 p-3 space-y-2">
                    {qa.insufficientData && <Badge className="bg-amber-100 text-amber-800">insufficient data in record</Badge>}
                    <p className="text-sm text-slate-800 whitespace-pre-wrap">{qa.answer}</p>
                    {qa.citations.length > 0 && <ul className="text-xs text-slate-600 space-y-0.5">{qa.citations.map((c, i) => <li key={i}><b>[{c.sourceId}]</b> “{c.quote}”</li>)}</ul>}
                    <Sources sources={qa.sources} />
                    <AIMeta provider={qa.provider} model={qa.model} confidence={qa.confidence} note="Verify against the cited records" />
                  </div>
                )}
              </Card>

              <Card title="Vitals & labs" icon={<Activity className="w-4 h-4 text-brand-600" />}>
                {r.alerts.length > 0 && (
                  <div className="mb-4 space-y-1">{r.alerts.map((a, i) => <p key={i} className={cn("text-sm flex items-center gap-1.5", a.level === "critical" ? "text-red-700 font-semibold" : "text-amber-800")}><AlertTriangle className="w-4 h-4" />{a.message}</p>)}</div>
                )}
                <form onSubmit={addVital} className="flex flex-wrap items-end gap-2 mb-4">
                  <Field label="Record in-visit reading"><select className={inputCls} value={vCode} onChange={(e) => setVCode(e.target.value)}>{VITALS.map((v) => <option key={v.code} value={v.code}>{v.label} ({v.unit})</option>)}</select></Field>
                  <Field label="Value"><input className={inputCls} type="number" step="any" value={vVal} onChange={(e) => setVVal(e.target.value)} required /></Field>
                  <Button type="submit" variant="secondary"><Plus className="w-4 h-4" />Add</Button>
                </form>
                {!codes.length ? <Empty>No readings.</Empty> : <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5">{codes.map((c) => <VitalsChart key={c} code={c} points={r.observations.filter((o) => o.code === c)} />)}</div>}
                {r.observations.some((o) => !o.verified) && (
                  <div className="mt-5">
                    <p className="text-xs font-semibold text-slate-700 mb-2">Unverified values (patient-reported, external, or AI-extracted)</p>
                    <div className="divide-y divide-slate-100">
                      {r.observations.filter((o) => !o.verified).slice(-12).reverse().map((o) => (
                        <div key={o.id} className="py-1.5 flex items-center justify-between text-sm">
                          <span>{o.label}: <b>{o.value}</b> {o.unit} <span className="text-xs text-slate-500">· {o.source} · {formatDate(o.takenAt)}</span></span>
                          <button onClick={() => verify(o.id)} className="text-xs text-emerald-700 inline-flex items-center gap-1 hover:underline"><CheckCircle2 className="w-3.5 h-3.5" />Verify</button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </Card>

              <Card title="Documents & imaging" icon={<FileText className="w-4 h-4 text-slate-500" />}>
                {!r.documents.length && !r.imaging.length ? <Empty>None.</Empty> : (
                  <div className="space-y-3">
                    {r.imaging.map((s) => (
                      <div key={s.id} className="text-sm border-b border-slate-100 pb-2"><p><ImageIcon className="w-4 h-4 inline me-1 text-slate-500" /><b>{s.modality}</b> {s.description} · {formatDate(s.studyDate)} {s.sourceSystem && <Badge className="bg-amber-100 text-amber-800">{s.sourceSystem}</Badge>}</p>{s.reportText && <p className="text-xs text-slate-600 mt-1">Report: {s.reportText}</p>}</div>
                    ))}
                    {r.documents.map((d) => (
                      <div key={d.id} className="border-b border-slate-100 pb-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm"><b>{d.name}</b> <span className="text-xs text-slate-500">· {d.type} · {formatDate(d.uploadedAt)}</span> {d.isExternal && <Badge className="bg-amber-100 text-amber-800">external</Badge>}</p>
                          <div className="flex gap-2">
                            <a href={`/api/documents/${d.id}/file`} target="_blank" rel="noreferrer"><Button variant="secondary" className="!px-2 !py-1 text-xs"><ExternalLink className="w-3.5 h-3.5" />Open</Button></a>
                            <Button variant="ai" className="!px-2 !py-1 text-xs" loading={busy === d.id} onClick={() => extract(d)}>OCR</Button>
                            {d.mimeType.startsWith("image/") && <Button variant="ai" className="!px-2 !py-1 text-xs" loading={busy === d.id} onClick={() => analyze(d)}><ScanSearch className="w-3.5 h-3.5" />AI read</Button>}
                          </div>
                        </div>
                        {d.extractedText && <p className="text-xs text-slate-500 mt-1 line-clamp-3 whitespace-pre-wrap">{d.extractedText}</p>}
                        {reads[d.id] && (
                          <div className={cn("mt-2 rounded-lg border p-3 text-sm space-y-1", reads[d.id].urgentReview ? "border-red-300 bg-red-50" : "border-slate-200 bg-slate-50")}>
                            <p className="text-xs text-slate-500">{reads[d.id].imageType} · quality {reads[d.id].qualityAdequate ? "adequate" : "limited"}{reads[d.id].urgentReview && <b className="text-red-700"> · URGENT REVIEW SUGGESTED</b>}</p>
                            {reads[d.id].findings.map((f, i) => <p key={i}>• {f.finding} <span className="text-xs text-slate-500">({f.location}, {Math.round(f.confidence * 100)}%)</span></p>)}
                            <p><b>Draft impression:</b> {reads[d.id].impression}</p>
                            <p className="text-xs text-slate-500">Limitations: {reads[d.id].limitations}</p>
                            <AIMeta provider={reads[d.id].provider} model={reads[d.id].model} confidence={reads[d.id].confidence} note="Assistive only — not a radiology report" />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <DoctorImagingOrders key={`img-${r.id}`} patientId={r.id} studies={r.imaging} />

              <Card title="Visits">
                {!r.visits.length ? <Empty>None.</Empty> : <div className="divide-y divide-slate-100">{r.visits.map((v) => <div key={v.id} className="py-2 text-sm"><p><b>{formatDate(v.date)}</b> · {v.doctorName} · {v.status}{v.note && <Badge className="ms-2 bg-slate-100">{v.note.status}</Badge>}</p>{v.note && <p className="text-xs text-slate-600">{v.note.assessment}</p>}</div>)}</div>}
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

type Record_<T> = { [k: string]: T };
