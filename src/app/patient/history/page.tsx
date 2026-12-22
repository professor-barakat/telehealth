"use client";

import React, { useState } from "react";
import { useLang } from "@/components/shared/AppShell";
import { History, Pill, Activity, Plus, AlertTriangle } from "lucide-react";
import { api, useApi } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import { VITALS } from "@/lib/vitals";
import { Button, Card, Empty, ErrorBox, Field, Loading, PageHeader, inputCls } from "@/components/ui";
import { VitalsChart } from "@/components/VitalsChart";

interface Summary { summaryAr: string; medicationsAr: string[]; warningSignsAr: string[]; followUpAr: string }
interface HistoryData {
  visits: { id: string; date: string; doctorName: string; specialty: string; summary: Summary | null; note: { assessment: string; plan: string } | null; followUps: { id: string; instructions: string; dueDate: string | null }[] }[];
  prescriptions: { id: string; date: string; doctorName: string; items: { id: string; medication: string; dosage: string; frequency: string; durationDays: number; instructions: string | null }[] }[];
}
interface Obs { observations: { id: string; code: string; value: number; takenAt: string; verified: boolean; source: string }[]; alerts: { messageAr: string; level: string }[] }

const SELF_LOG = ["bp_systolic", "bp_diastolic", "heart_rate", "glucose", "temperature", "spo2", "weight"];

export default function PatientHistoryPage() {
  const { t } = useLang();
  const hist = useApi<HistoryData>("/api/patient/history");
  const me = useApi<{ patientId: string }>("/api/patient/overview");
  const obs = useApi<Obs>(me.data ? `/api/patients/${me.data.patientId}/observations` : null);
  const [code, setCode] = useState("bp_systolic");
  const [value, setValue] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const addReading = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!me.data) return;
    setSaving(true); setErr(null);
    try { await api(`/api/patients/${me.data.patientId}/observations`, { method: "POST", json: { code, value: Number(value) } }); setValue(""); obs.reload(); }
    catch (x) { setErr((x as Error).message); } finally { setSaving(false); }
  };

  const codes = [...new Set((obs.data?.observations ?? []).map((o) => o.code))];

  return (
    <div className="space-y-6">
      <PageHeader title={t("My medical file", "ملفي الطبي")} subtitle="زياراتك اللي الدكتور وقّعها، روشتاتك، ومتابعة قراءاتك." />

      <Card title="قراءاتي (ضغط، سكر، نبض…)" icon={<Activity className="w-4 h-4 text-brand-600" />}>
        {obs.data?.alerts.length ? (
          <div className="mb-4 rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900" dir="rtl">
            <p className="font-semibold flex items-center gap-1.5"><AlertTriangle className="w-4 h-4" />تنبيهات</p>
            <ul className="list-disc ps-5">{obs.data.alerts.map((a, i) => <li key={i}>{a.messageAr}</li>)}</ul>
          </div>
        ) : null}
        <form onSubmit={addReading} className="flex flex-wrap items-end gap-2 mb-5">
          <Field label="القياس"><select className={inputCls} value={code} onChange={(e) => setCode(e.target.value)}>{VITALS.filter((v) => SELF_LOG.includes(v.code)).map((v) => <option key={v.code} value={v.code}>{v.labelAr} ({v.unit})</option>)}</select></Field>
          <Field label="القيمة"><input className={inputCls} type="number" step="any" value={value} onChange={(e) => setValue(e.target.value)} required /></Field>
          <Button type="submit" loading={saving}><Plus className="w-4 h-4" />سجّل</Button>
        </form>
        <ErrorBox error={err} />
        {!codes.length ? <Empty>مفيش قراءات لسه.</Empty> : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {codes.map((c) => <VitalsChart key={c} code={c} points={obs.data!.observations.filter((o) => o.code === c)} />)}
          </div>
        )}
      </Card>

      <Card title="زياراتي" icon={<History className="w-4 h-4 text-brand-600" />}>
        {hist.loading ? <Loading /> : !hist.data?.visits.length ? <Empty>مفيش زيارات مكتملة.</Empty> : (
          <div className="space-y-5" dir="rtl">
            {hist.data.visits.map((v) => (
              <div key={v.id} className="border-b last:border-0 border-slate-100 pb-4">
                <p className="text-sm font-semibold text-ink">{v.doctorName} · {v.specialty}</p>
                <p className="text-xs text-muted mb-2" dir="ltr">{formatDate(v.date)}</p>
                {v.summary ? (
                  <div className="space-y-2 text-sm text-slate-800">
                    <p className="leading-relaxed">{v.summary.summaryAr}</p>
                    {v.summary.medicationsAr.length > 0 && <div><p className="font-medium">الأدوية:</p><ul className="list-disc ps-5">{v.summary.medicationsAr.map((m, i) => <li key={i}>{m}</li>)}</ul></div>}
                    {v.summary.warningSignsAr.length > 0 && <div className="rounded-lg bg-rose-50 border border-rose-200 p-2 text-rose-900"><p className="font-medium">امتى تروح الطوارئ:</p><ul className="list-disc ps-5">{v.summary.warningSignsAr.map((m, i) => <li key={i}>{m}</li>)}</ul></div>}
                    {v.summary.followUpAr && <p><b>المتابعة:</b> {v.summary.followUpAr}</p>}
                    <p className="text-[11px] text-muted">ملخص مبسّط اتعمل بالذكاء الاصطناعي من ملاحظات الدكتور الموقّعة.</p>
                  </div>
                ) : v.note ? <p className="text-sm text-slate-700" dir="ltr">{v.note.assessment}</p> : <p className="text-sm text-muted">لسه الدكتور ما وقّعش الملاحظات.</p>}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title="روشتاتي" icon={<Pill className="w-4 h-4 text-purple-600" />}>
        {!hist.data?.prescriptions.length ? <Empty>مفيش روشتات.</Empty> : (
          <div className="space-y-4">
            {hist.data.prescriptions.map((r) => (
              <div key={r.id}>
                <p className="text-xs text-muted">{formatDate(r.date)} · {r.doctorName} · <a href={`/print/rx/${r.id}`} target="_blank" className="text-brand-600">طباعة / PDF</a></p>
                <ul className="text-sm text-slate-800 mt-1 space-y-0.5">{r.items.map((i) => <li key={i.id}>• <b>{i.medication}</b> {i.dosage} — {i.frequency} × {i.durationDays}d{i.instructions ? ` (${i.instructions})` : ""}</li>)}</ul>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
