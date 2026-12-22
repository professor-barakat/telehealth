"use client";

import React, { useEffect, useState } from "react";
import { useLang } from "@/components/shared/AppShell";
import { Sparkles, CheckCircle2, ClipboardList, Mic, MicOff } from "lucide-react";
import { api, useApi, useQueryParam } from "@/lib/api";
import { formatDate, formatTime } from "@/lib/utils";
import { AIMeta, Button, Card, Empty, ErrorBox, Field, PageHeader, inputCls } from "@/components/ui";
import { useSpeech } from "@/components/useSpeech";

interface Apt { id: string; scheduledAt: string; status: string; doctorName: string; doctorSpecialty: string }
interface Intake { id: string; appointmentId: string; rawText: string; structuredComplaint: string | null; inputMode: string; createdAt: string }
interface Structured { structuredText: string; confidence: number; provider: string }

export default function PatientIntakePage() {
  const { t } = useLang();
  const preselect = useQueryParam("appointment");
  const apts = useApi<Apt[]>("/api/appointments");
  const forms = useApi<Intake[]>("/api/intake");
  const upcoming = (apts.data ?? []).filter((a) => ["scheduled", "confirmed"].includes(a.status));
  const [appointmentId, setAppointmentId] = useState("");
  const [raw, setRaw] = useState("");
  const [usedVoice, setUsedVoice] = useState(false);
  const [structured, setStructured] = useState<Structured | null>(null);
  const [busy, setBusy] = useState<"ai" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const speech = useSpeech({ lang: "ar-EG", onFinal: (t) => { setUsedVoice(true); setRaw((s) => (s ? s + " " : "") + t); } });

  useEffect(() => {
    if (appointmentId || !upcoming.length) return;
    setAppointmentId(preselect && upcoming.some((a) => a.id === preselect) ? preselect : upcoming[0].id);
  }, [preselect, upcoming, appointmentId]);

  const structure = async () => {
    setBusy("ai"); setError(null);
    try { setStructured(await api<Structured>("/api/intake/structure", { method: "POST", json: { appointmentId, rawText: raw } })); }
    catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  };
  const save = async () => {
    setBusy("save"); setError(null);
    try {
      await api("/api/intake", { method: "POST", json: { appointmentId, rawText: raw, structuredComplaint: structured?.structuredText, inputMode: usedVoice ? "voice" : "text" } });
      setSaved(true); setRaw(""); setStructured(null); setUsedVoice(false); forms.reload();
    } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t("Tell us your complaint", "احكي شكوتك قبل الكشف")} subtitle="احكي شكوتك بكلامك (كتابة أو بالصوت). الذكاء الاصطناعي يرتبها للدكتور وأنت تراجعها قبل ما تتبعت." />
      {saved && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex items-center gap-2 text-sm text-emerald-900" dir="rtl"><CheckCircle2 className="w-5 h-5" />الشكوى اتحفظت ووصلت للدكتور.</div>}
      <Card>
        <div className="space-y-4" dir="rtl">
          <Field label="الميعاد">
            <select className={inputCls} value={appointmentId} onChange={(e) => setAppointmentId(e.target.value)}>
              {upcoming.length === 0 && <option value="">مفيش مواعيد جاية</option>}
              {upcoming.map((a) => <option key={a.id} value={a.id}>{a.doctorName} ({a.doctorSpecialty}) — {formatDate(a.scheduledAt)} {formatTime(a.scheduledAt)}</option>)}
            </select>
          </Field>
          <Field label="احكي شكوتك">
            <textarea rows={5} className={inputCls} value={raw + (speech.interim ? " " + speech.interim : "")} onChange={(e) => setRaw(e.target.value)} placeholder="مثال: عندي صداع بقاله 3 أيام، بيبقى أشد الصبح ومعاه شوية غثيان..." />
          </Field>
          <div className="flex flex-wrap gap-2">
            {speech.supported ? (
              <Button variant="secondary" onClick={speech.listening ? speech.stop : speech.start}>
                {speech.listening ? <><MicOff className="w-4 h-4 text-rose-600" />وقف</> : <><Mic className="w-4 h-4" />سجّل بصوتك (عربي)</>}
              </Button>
            ) : <span className="text-xs text-muted">التسجيل الصوتي محتاج Chrome أو Edge.</span>}
            <Button variant="ai" onClick={structure} loading={busy === "ai"} disabled={raw.trim().length < 3 || !appointmentId}><Sparkles className="w-4 h-4" />رتّبها بالذكاء الاصطناعي</Button>
          </div>
          {speech.error && <ErrorBox error={`Microphone: ${speech.error}`} />}
          {structured && (
            <div className="rounded-xl bg-page border border-line p-4 space-y-2">
              <p className="text-xs font-semibold text-slate-700">راجع وعدّل قبل الحفظ:</p>
              <textarea aria-label="الملخص قبل الحفظ" rows={5} className={inputCls} value={structured.structuredText} onChange={(e) => setStructured({ ...structured, structuredText: e.target.value })} />
              <div dir="ltr"><AIMeta provider={structured.provider} confidence={structured.confidence} note="You confirm before it is sent" /></div>
            </div>
          )}
          <ErrorBox error={error} />
          <div className="flex justify-end"><Button onClick={save} loading={busy === "save"} disabled={!appointmentId || raw.trim().length < 3}>تأكيد وإرسال للدكتور</Button></div>
        </div>
      </Card>
      <Card title="الشكاوى اللي بعتها" icon={<ClipboardList className="w-4 h-4 text-muted" />}>
        {!forms.data?.length ? <Empty>مفيش.</Empty> : (
          <div className="divide-y divide-slate-100" dir="rtl">
            {forms.data.map((f) => (
              <div key={f.id} className="py-3 space-y-1">
                <p className="text-xs text-muted">{formatDate(f.createdAt)} · {f.inputMode === "voice" ? "🎙️ صوت" : "⌨️ كتابة"}</p>
                <p className="text-sm text-slate-800">{f.rawText}</p>
                {f.structuredComplaint && <pre className="text-xs text-muted bg-page p-2 rounded-lg whitespace-pre-wrap font-sans">{f.structuredComplaint}</pre>}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
