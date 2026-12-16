"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Mic, MicOff, Sparkles, MessageSquare, ShieldOff, FileText, PhoneOff } from "lucide-react";
import { api, useApi, useQueryParam } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import { AIMeta, Button, Card, Empty, ErrorBox, Loading, PageHeader, inputCls } from "@/components/ui";
import { VideoPanel } from "@/components/VideoPanel";
import { useSpeech } from "@/components/useSpeech";

interface Apt { id: string; scheduledAt: string; status: string; patientName: string }
interface State {
  appointment: { id: string; scheduledAt: string; patientName: string; doctorName: string; patientId: string };
  consultation: { status: string; transcriptionConsent: boolean };
  intake: { text: string } | null;
  segments: { id: string; speaker: string; text: string; createdAt: string }[];
  video: { jitsiDomain: string | null; room: string };
}
interface Live { bullets: string[]; openQuestions: string[]; confidence: number | null; provider?: string }

export default function DoctorConsultationPage() {
  const router = useRouter();
  const q = useQueryParam("appointment");
  const apts = useApi<Apt[]>("/api/appointments");
  const [id, setId] = useState<string | null>(null);
  useEffect(() => { if (q) setId(q); }, [q]);
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [live, setLive] = useState<Live | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    try { setState(await api<State>(`/api/consultations/${id}`)); } catch (e) { setError((e as Error).message); }
  }, [id]);
  useEffect(() => {
    if (!id) return;
    api(`/api/consultations/${id}/start`, { method: "POST" }).catch(() => {});
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [id, load]);
  useEffect(() => { if (id) setNotes(localStorage.getItem(`notes-${id}`) ?? ""); }, [id]);
  useEffect(() => { if (id) localStorage.setItem(`notes-${id}`, notes); }, [id, notes]); // survive reloads

  const consent = state?.consultation.transcriptionConsent ?? false;
  const speech = useSpeech({
    lang: "ar-EG",
    onFinal: (text) => { if (id && text) api(`/api/consultations/${id}/segments`, { method: "POST", json: { text } }).then(load).catch(() => {}); },
  });
  useEffect(() => { if (!consent && speech.listening) speech.stop(); }, [consent, speech]);

  const summarize = async () => {
    setBusy("live");
    try { setLive(await api<Live>(`/api/consultations/${id}/live-summary`, { method: "POST" })); } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  };
  const endAndDraft = async () => {
    setBusy("soap"); setError(null);
    try {
      speech.stop();
      await api(`/api/consultations/${id}/end`, { method: "POST" });
      await api("/api/soap/generate", { method: "POST", json: { appointmentId: id, doctorNotes: notes } });
      router.push(`/doctor/soap?appointment=${id}`);
    } catch (e) { setError((e as Error).message); setBusy(null); }
  };

  if (!id) {
    const list = (apts.data ?? []).filter((a) => ["scheduled", "confirmed", "in-progress"].includes(a.status));
    return (
      <div className="space-y-6">
        <PageHeader title="Video Consultation" subtitle="Pick an appointment to start" />
        <Card>{apts.loading ? <Loading /> : !list.length ? <Empty>No appointments.</Empty> : (
          <div className="divide-y divide-slate-100">{list.map((a) => (
            <div key={a.id} className="py-3 flex items-center justify-between"><div><p className="font-medium">{a.patientName}</p><p className="text-xs text-slate-500">{formatDateTime(a.scheduledAt)}</p></div><Button onClick={() => setId(a.id)}>Start</Button></div>
          ))}</div>
        )}</Card>
      </div>
    );
  }
  if (!state) return error ? <ErrorBox error={error} /> : <Loading />;

  return (
    <div className="space-y-6">
      <PageHeader title={`Consultation — ${state.appointment.patientName}`} subtitle={`${formatDateTime(state.appointment.scheduledAt)} · ${state.consultation.status}`}>
        <Button variant="danger" onClick={endAndDraft} loading={busy === "soap"}><PhoneOff className="w-4 h-4" />End & draft SOAP</Button>
      </PageHeader>
      <ErrorBox error={error} />
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <VideoPanel jitsiDomain={state.video.jitsiDomain} room={state.video.room} displayName={state.appointment.doctorName} />
          {state.intake && <Card title="Patient intake" icon={<FileText className="w-4 h-4 text-slate-500" />}><p className="text-sm whitespace-pre-wrap text-slate-800" dir="auto">{state.intake.text}</p></Card>}
          <Card title="Your notes (used for the SOAP draft)">
            <textarea aria-label="Consultation notes" rows={5} className={inputCls} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Exam findings, vitals, your assessment and plan, medicines you decided on…" />
          </Card>
        </div>
        <div className="space-y-4">
          {!consent ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 flex gap-2">
              <ShieldOff className="w-5 h-5 text-slate-500 shrink-0" />
              <div><p className="font-semibold">No transcription consent</p><p className="text-xs mt-1">The patient has not consented, so nothing is recorded or shown. Use your notes; the SOAP draft will be built from notes + intake only.</p></div>
            </div>
          ) : (
            <>
              <Card title="AI running summary" icon={<Sparkles className="w-4 h-4 text-indigo-600" />} actions={<Button variant="ai" onClick={summarize} loading={busy === "live"} className="!px-2 !py-1 text-xs">Update</Button>}>
                {!live ? <Empty>Click update to summarise the conversation so far.</Empty> : (
                  <div className="space-y-2">
                    <ul className="list-disc ps-4 text-sm text-slate-800 space-y-1">{live.bullets.map((b, i) => <li key={i}>{b}</li>)}</ul>
                    {live.openQuestions.length > 0 && <p className="text-xs text-slate-600"><b>Not asked yet:</b> {live.openQuestions.join(" · ")}</p>}
                    <AIMeta provider={live.provider} confidence={live.confidence} />
                  </div>
                )}
              </Card>
              <Card title="Live transcript" icon={<MessageSquare className="w-4 h-4 text-brand-600" />} actions={speech.supported ? <Button variant="secondary" className="!px-2 !py-1 text-xs" onClick={speech.listening ? speech.stop : speech.start}>{speech.listening ? <><MicOff className="w-3.5 h-3.5 text-rose-600" />Stop mic</> : <><Mic className="w-3.5 h-3.5" />My mic</>}</Button> : undefined}>
                {!state.segments.length ? <Empty>Waiting for speech…</Empty> : (
                  <div className="space-y-2 max-h-80 overflow-y-auto" dir="auto">
                    {state.segments.map((s) => <div key={s.id} className={s.speaker === "doctor" ? "bg-brand-50 p-2 rounded-lg text-sm ms-4" : "bg-slate-100 p-2 rounded-lg text-sm me-4"}><b className="text-xs capitalize">{s.speaker}: </b>{s.text}</div>)}
                  </div>
                )}
                {speech.interim && <p className="text-xs text-slate-500 mt-2">{speech.interim}</p>}
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
