"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Mic, MicOff, Sparkles, MessageSquare, ShieldOff, FileText, PhoneOff, ShieldCheck, NotebookPen } from "lucide-react";
import { api, useApi, useQueryParam } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import { useLang } from "@/components/shared/AppShell";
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
  const { t } = useLang();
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
        <PageHeader title={t("Current visit", "الكشف الحالي")} subtitle={t("Pick an appointment to start", "اختار موعد عشان تبدأ الكشف")} />
        <Card>{apts.loading ? <Loading /> : !list.length ? <Empty>{t("No appointments.", "مفيش مواعيد.")}</Empty> : (
          <div className="divide-y divide-slate-100">{list.map((a) => (
            <div key={a.id} className="py-3 flex items-center justify-between gap-3"><div><p className="font-bold text-ink">{a.patientName}</p><p className="text-[13px] text-muted">{formatDateTime(a.scheduledAt)}</p></div><Button onClick={() => setId(a.id)}>{t("Start", "ابدأ")}</Button></div>
          ))}</div>
        )}</Card>
      </div>
    );
  }
  if (!state) return error ? <ErrorBox error={error} /> : <Loading />;

  return (
    <div className="space-y-6">
      <PageHeader title={`${t("Visit", "كشف")} ${state.appointment.patientName}`} subtitle={`${t("Video", "فيديو")} | ${formatDateTime(state.appointment.scheduledAt)}`}>
        {consent && <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#DCFCE7] text-[#166534] text-xs font-semibold"><ShieldCheck className="w-3.5 h-3.5" />{t("Transcription on, with the patient's consent", "النسخ الصوتي شغال بموافقة المريض")}</span>}
        <Button variant="danger" onClick={endAndDraft} loading={busy === "soap"}><PhoneOff className="w-4 h-4" />{t("End & draft SOAP", "إنهاء وكتابة SOAP")}</Button>
      </PageHeader>
      <ErrorBox error={error} />
      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-4">
          <VideoPanel jitsiDomain={state.video.jitsiDomain} room={state.video.room} displayName={state.appointment.doctorName} />
          {state.intake && <Card title={t("What the patient told the assistant", "اللي قاله المريض للمساعد")} icon={<FileText className="w-4 h-4 text-muted" />}><p className="text-sm whitespace-pre-wrap text-ink leading-7" dir="auto">{state.intake.text}</p></Card>}
          <Card title={t("My quick notes (used for the SOAP draft)", "ملاحظاتي السريعة (بتدخل في مسودة SOAP)")} icon={<NotebookPen className="w-4 h-4 text-brand-600" />}>
            <textarea aria-label={t("Consultation notes", "ملاحظات الكشف")} rows={5} className={inputCls} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("Exam findings, vitals, your assessment and plan, medicines you decided on…", "الفحص، القياسات، تقييمك وخطتك، والأدوية اللي قررتها…")} />
          </Card>
        </div>
        <div className="space-y-4">
          {!consent ? (
            <div className="rounded-2xl border border-line bg-white p-4 text-sm text-ink flex gap-2">
              <ShieldOff className="w-5 h-5 text-muted shrink-0" />
              <div><p className="font-semibold">{t("No transcription consent", "المريض موافقش على النسخ الصوتي")}</p><p className="text-xs mt-1 text-muted">{t("The patient has not consented, so nothing is recorded or shown. Use your notes; the SOAP draft will be built from notes + intake only.", "مفيش تسجيل ولا نسخ. اكتب ملاحظاتك، والمسودة هتتكتب من ملاحظاتك وكلام المريض للمساعد بس.")}</p></div>
            </div>
          ) : (
            <>
              <Card className="!bg-[#F3F4FF] !border-[#C7CBFB]" title={<span className="flex items-center gap-2">Copilot<span className="px-2 py-0.5 rounded-full bg-[#4F46E5] text-white text-[11px]">AI</span></span>} icon={<Sparkles className="w-4 h-4 text-indigo-600" />} actions={<Button variant="ai" onClick={summarize} loading={busy === "live"} className="!px-3 !min-h-9 text-xs">{t("Update", "تحديث")}</Button>}>
                {!live ? <Empty>{t("Click update to summarise the conversation so far.", "اضغط تحديث عشان يلخّص الكلام لحد دلوقتي.")}</Empty> : (
                  <div className="space-y-2">
                    <ul className="list-disc ps-4 text-sm text-[#1E1B4B] space-y-1">{live.bullets.map((b, i) => <li key={i}>{b}</li>)}</ul>
                    {live.openQuestions.length > 0 && <div className="rounded-xl bg-white border border-[#DDE0FB] p-2.5 text-xs text-[#1E1B4B]"><b className="text-[#4338CA]">{t("Suggested question", "سؤال مقترح")}:</b> {live.openQuestions.join(" · ")}</div>}
                    <AIMeta provider={live.provider} confidence={live.confidence} />
                  </div>
                )}
              </Card>
              <Card title={t("Live transcript", "النسخ المباشر")} icon={<MessageSquare className="w-4 h-4 text-brand-600" />} actions={speech.supported ? <Button variant="secondary" className="!px-3 !min-h-9 text-xs" onClick={speech.listening ? speech.stop : speech.start}>{speech.listening ? <><MicOff className="w-3.5 h-3.5 text-rose-600" />{t("Stop mic", "وقّف المايك")}</> : <><Mic className="w-3.5 h-3.5" />{t("My mic", "المايك بتاعي")}</>}</Button> : undefined}>
                {!state.segments.length ? <Empty>{t("Waiting for speech…", "يستمع الآن…")}</Empty> : (
                  <div className="space-y-2 max-h-80 overflow-y-auto" dir="auto">
                    {state.segments.map((s) => <div key={s.id} className={s.speaker === "doctor" ? "bg-brand-50 p-2 rounded-lg text-sm ms-4" : "bg-page p-2 rounded-lg text-sm me-4"}><b className="text-xs capitalize">{s.speaker === "doctor" ? t("Doctor", "الطبيب") : t("Patient", "المريض")}: </b>{s.text}</div>)}
                  </div>
                )}
                {speech.interim && <p className="text-xs text-muted mt-2">{speech.interim}</p>}
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
