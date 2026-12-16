"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ShieldCheck, Mic, MicOff, MessageSquare } from "lucide-react";
import { api, useApi, useQueryParam } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import { Button, Card, Empty, ErrorBox, Loading, PageHeader } from "@/components/ui";
import { VideoPanel } from "@/components/VideoPanel";
import { useSpeech } from "@/components/useSpeech";

interface Apt { id: string; scheduledAt: string; status: string; doctorName: string; doctorSpecialty: string }
interface State {
  appointment: { id: string; scheduledAt: string; doctorName: string; doctorSpecialty: string; patientName: string };
  consultation: { status: string; transcriptionConsent: boolean };
  segments: { id: string; speaker: string; text: string; createdAt: string }[];
  video: { jitsiDomain: string | null; room: string };
}

export default function PatientConsultationPage() {
  const q = useQueryParam("appointment");
  const apts = useApi<Apt[]>("/api/appointments");
  const joinable = (apts.data ?? []).filter((a) => ["scheduled", "confirmed", "in-progress"].includes(a.status));
  const [id, setId] = useState<string | null>(null);
  useEffect(() => { if (q) setId(q); }, [q]);

  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!id) return;
    try { setState(await api<State>(`/api/consultations/${id}`)); } catch (e) { setError((e as Error).message); }
  }, [id]);
  useEffect(() => { load(); const t = setInterval(load, 4000); return () => clearInterval(t); }, [load]);

  const consent = state?.consultation.transcriptionConsent ?? false;
  const speech = useSpeech({
    lang: "ar-EG",
    onFinal: (text) => { if (id && text) api(`/api/consultations/${id}/segments`, { method: "POST", json: { text } }).then(load).catch(() => {}); },
  });
  const setConsent = async (value: boolean) => {
    if (!id) return;
    if (!value) speech.stop();
    await api(`/api/consultations/${id}/consent`, { method: "POST", json: { consent: value } });
    load();
  };

  if (!id) {
    return (
      <div className="space-y-6">
        <PageHeader title="Video Consultation · الكشف أونلاين" subtitle="اختار الميعاد اللي عايز تدخله" />
        <Card>
          {apts.loading ? <Loading /> : !joinable.length ? <Empty>مفيش مواعيد. <Link className="text-brand-600" href="/patient/appointments">احجز</Link></Empty> : (
            <div className="divide-y divide-slate-100">
              {joinable.map((a) => (
                <div key={a.id} className="py-3 flex items-center justify-between">
                  <div><p className="font-medium text-slate-900">{a.doctorName}</p><p className="text-xs text-slate-500">{a.doctorSpecialty} · {formatDateTime(a.scheduledAt)}</p></div>
                  <Button onClick={() => setId(a.id)}>Join</Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    );
  }
  if (error) return <ErrorBox error={error} />;
  if (!state) return <Loading />;

  return (
    <div className="space-y-6">
      <PageHeader title={`Consultation with ${state.appointment.doctorName}`} subtitle={`${state.appointment.doctorSpecialty} · ${formatDateTime(state.appointment.scheduledAt)} · status: ${state.consultation.status}`} />
      <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3" dir="rtl">
        <div className="flex items-start gap-2">
          <ShieldCheck className="w-5 h-5 text-indigo-600 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-indigo-900">الموافقة على التفريغ النصي للمكالمة</p>
            <p className="text-xs text-indigo-800">لو وافقت، كلامك هيتحول لنص يساعد الدكتور يكتب الملاحظات. تقدر تلغي في أي وقت، ولو لغيت كل اللي اتسجل هيتمسح. الدكتور مش هيشوف أي نص من غير موافقتك.</p>
          </div>
        </div>
        <Button variant={consent ? "secondary" : "ai"} onClick={() => setConsent(!consent)}>{consent ? "إلغاء الموافقة" : "أوافق"}</Button>
      </div>
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-3">
          <VideoPanel jitsiDomain={state.video.jitsiDomain} room={state.video.room} displayName={state.appointment.patientName} />
          {consent && state.consultation.status !== "completed" && (
            <div className="flex items-center gap-3">
              {speech.supported ? (
                <Button variant="secondary" onClick={speech.listening ? speech.stop : speech.start}>{speech.listening ? <><MicOff className="w-4 h-4 text-rose-600" />Stop transcribing my mic</> : <><Mic className="w-4 h-4" />Transcribe my mic</>}</Button>
              ) : <span className="text-xs text-slate-500">Live transcription needs Chrome/Edge.</span>}
              {speech.interim && <span className="text-xs text-slate-500 truncate">{speech.interim}</span>}
            </div>
          )}
        </div>
        <Card title="Transcript" icon={<MessageSquare className="w-4 h-4 text-brand-600" />}>
          {!consent ? <Empty>Transcription is off.</Empty> : !state.segments.length ? <Empty>Nothing yet.</Empty> : (
            <div className="space-y-2 max-h-96 overflow-y-auto" dir="auto">
              {state.segments.map((s) => <div key={s.id} className={s.speaker === "doctor" ? "bg-brand-50 p-2 rounded-lg text-sm" : "bg-slate-100 p-2 rounded-lg text-sm"}><b className="text-xs capitalize">{s.speaker}: </b>{s.text}</div>)}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
