"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, XCircle, Save, Pill, CalendarCheck, Tag, AlertCircle, Check, RefreshCw } from "lucide-react";
import { useLang } from "@/components/shared/AppShell";
import { api, useApi, useQueryParam } from "@/lib/api";
import { cn, formatDateTime, getStatusColor } from "@/lib/utils";
import { AIMeta, Badge, Button, Card, Empty, ErrorBox, Loading, PageHeader, inputCls } from "@/components/ui";

interface Apt { id: string; scheduledAt: string; status: string; patientName: string }
interface Icd { code: string; description: string; confidence?: number; accepted: boolean }
interface Note { id: string; subjective: string; objective: string; assessment: string; plan: string; icd10: Icd[]; status: string; version: number; signedAt: string | null }
interface Resp { appointment: { id: string; patientId: string; patientName: string; scheduledAt: string }; note: Note | null; ai: { provider: string; model: string; confidence: number | null; missingInfo: string[] } | null }

const FIELDS = [
  ["subjective", "S", "Subjective | what the patient said", "Subjective | ما ذكره المريض"],
  ["objective", "O", "Objective | exam and measurements", "Objective | الفحص والقياسات"],
  ["assessment", "A", "Assessment", "Assessment | التقييم"],
  ["plan", "P", "Plan", "Plan | الخطة"],
] as const;

export default function SoapPage() {
  const { t } = useLang();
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
  // Per-part review from the d-soap design: each part is approved on its own before signing.
  const [ok, setOk] = useState<Record<string, boolean>>({});
  useEffect(() => { setOk({}); }, [note?.id, note?.version]);
  const allOk = FIELDS.every(([k]) => ok[k]);
  const statusAr: Record<string, string> = { draft: "مسودة", signed: "معتمد", rejected: "مرفوض", edited: "معدّل" };

  return (
    <div className="space-y-5">
      <PageHeader
        title={data?.appointment ? `${t("Visit review", "مراجعة الزيارة")}: ${data.appointment.patientName}` : t("Visit review", "مراجعة الزيارة")}
        subtitle={t("Review each part and approve it. Nothing reaches the patient before you sign.", "راجع كل جزء واعتمده. مفيش حاجة هتوصل للمريض قبل اعتمادك.")}
      >
        <select aria-label={t("Appointment", "الموعد")} className={inputCls + " w-72"} value={id} onChange={(e) => setId(e.target.value)}>
          <option value="">{t("Select appointment…", "اختار الموعد…")}</option>
          {(apts.data ?? []).filter((a) => a.status !== "cancelled").map((a) => <option key={a.id} value={a.id}>{a.patientName} | {formatDateTime(a.scheduledAt)}</option>)}
        </select>
      </PageHeader>
      <ErrorBox error={error || err} />
      {!id ? <Empty>{t("Select an appointment.", "اختار موعد عشان تراجع الزيارة.")}</Empty> : loading && !data ? <Loading /> : !note ? (
        <Card><Empty>{t("No draft yet.", "لسه مفيش مسودة.")} <Button variant="ai" onClick={regenerate} loading={busy === "gen"}>{t("Write an AI draft", "اكتب مسودة AI")}</Button></Empty></Card>
      ) : (
        <div className="grid xl:grid-cols-[1fr_380px] gap-5 items-start">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-line rounded-2xl p-4">
              <div className="space-y-1.5">
                <p className="text-sm font-semibold text-ink">{t("Version", "النسخة")} {note.version} <Badge className={getStatusColor(note.status)}>{t(note.status, statusAr[note.status] ?? note.status)}</Badge></p>
                {data?.ai && <AIMeta provider={data.ai.provider} model={data.ai.model} confidence={data.ai.confidence} note={t("Draft: your sign-off is needed", "مسودة: محتاجة اعتمادك")} />}
              </div>
              {!locked && <Button variant="ai" onClick={regenerate} loading={busy === "gen"}><RefreshCw className="w-4 h-4" />{t("Write again", "إعادة الصياغة")}</Button>}
            </div>
            {data?.ai?.missingInfo?.length ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 flex gap-2"><AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /><span><b>{t("Missing from the record", "ناقص في التوثيق")}:</b> {data.ai.missingInfo.join("، ")}</span></div>
            ) : null}
            {FIELDS.map(([k, letter, en, arTitle]) => (
              <div key={k} className={cn("bg-white rounded-2xl border p-4 space-y-2", ok[k] || locked ? "border-brand-200" : "border-line")}>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="w-9 h-9 rounded-xl bg-brand-100 text-brand-700 font-bold flex items-center justify-center">{letter}</span>
                  <label htmlFor={`soap-${k}`} className="font-bold text-ink flex-1">{t(en, arTitle)}</label>
                  {(ok[k] || locked) && <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#DCFCE7] text-[#166534]">{t("Approved", "معتمد")}</span>}
                </div>
                <textarea id={`soap-${k}`} aria-label={t(en, arTitle)} rows={k === "plan" ? 5 : 3} disabled={locked} className={inputCls} value={note[k]} onChange={(e) => { setNote({ ...note, [k]: e.target.value }); setOk({ ...ok, [k]: false }); }} />
                {!locked && <div className="flex justify-end"><Button variant={ok[k] ? "secondary" : "primary"} onClick={() => setOk({ ...ok, [k]: !ok[k] })}>{ok[k] ? t("Undo approval", "إلغاء الاعتماد") : <><Check className="w-4 h-4" />{t("Approve this part", "اعتماد الجزء")}</>}</Button></div>}
              </div>
            ))}
          </div>

          <div className="space-y-4 xl:sticky xl:top-4">
            <Card title={t("Diagnosis codes (ICD-10)", "أكواد التشخيص ICD-10")} icon={<Tag className="w-4 h-4 text-indigo-600" />}>
              {!note.icd10.length ? <Empty>{t("No codes suggested.", "مفيش أكواد مقترحة.")}</Empty> : (
                <div className="flex flex-col gap-2">
                  {note.icd10.map((c, i) => (
                    <button key={c.code} disabled={locked} onClick={() => setNote({ ...note, icd10: note.icd10.map((x, j) => (j === i ? { ...x, accepted: !x.accepted } : x)) })}
                      className={cn("text-start px-3 py-2 rounded-xl border text-xs min-h-11", c.accepted ? "bg-emerald-50 border-emerald-300 text-emerald-900" : "bg-white border-line text-muted")}>
                      <b>{c.code}</b> {c.description}{c.confidence != null && <span> · {Math.round(c.confidence * 100)}%</span>}
                      <span className="block text-[11px] mt-0.5">{c.accepted ? t("✓ accepted", "✓ مقبول") : t("tap to accept", "اضغط للقبول")}</span>
                    </button>
                  ))}
                </div>
              )}
            </Card>
            {locked ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 space-y-3">
                <p className="text-sm text-emerald-900 flex items-center gap-2"><CheckCircle2 className="w-5 h-5 shrink-0" />{t("Signed. The patient now sees a plain summary of this note.", "اتعتمد. المريض دلوقتي شايف ملخص مبسط للزيارة.")}</p>
                <div className="flex flex-wrap gap-2">
                  <Link href={`/doctor/prescription?patient=${data?.appointment.patientId}&appointment=${id}`}><Button variant="secondary"><Pill className="w-4 h-4" />{t("Prescription", "الروشتة")}</Button></Link>
                  <Link href={`/doctor/follow-up?patient=${data?.appointment.patientId}&appointment=${id}`}><Button variant="secondary"><CalendarCheck className="w-4 h-4" />{t("Follow-up", "المتابعة")}</Button></Link>
                </div>
              </div>
            ) : (
              <Card>
                <div className="space-y-2">
                  <Button className="w-full" onClick={() => act("sign")} loading={busy === "sign"} disabled={!allOk}><CheckCircle2 className="w-4 h-4" />{allOk ? t("Sign and send to the patient", "اعتماد وإرسال للمريض") : `${t("Approve all parts first", "اعتمد كل الأجزاء الأول")} (${FIELDS.filter(([k]) => ok[k]).length}/4)`}</Button>
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="secondary" onClick={() => act("save")} loading={busy === "save"}><Save className="w-4 h-4" />{t("Save", "حفظ")}</Button>
                    <Button variant="secondary" onClick={() => act("reject")} loading={busy === "reject"}><XCircle className="w-4 h-4" />{t("Reject draft", "رفض المسودة")}</Button>
                  </div>
                  <Link href={`/doctor/prescription?patient=${data?.appointment.patientId}&appointment=${id}`} className="block"><Button variant="ghost" className="w-full"><Pill className="w-4 h-4" />{t("Write the prescription", "اكتب الروشتة")}</Button></Link>
                  <p className="text-xs text-muted">{t("Write the prescription before signing so it is in the patient's summary.", "اكتب الروشتة قبل الاعتماد عشان تظهر في ملخص المريض.")}</p>
                </div>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
