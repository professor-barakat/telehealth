"use client";

import React, { useState } from "react";
import { AlertTriangle, CalendarPlus, CheckCircle2, HeartPulse, Search, X } from "lucide-react";
import { api, useApi } from "@/lib/api";
import { clinicToday } from "@/lib/time";
import { Badge, Button, Card, Empty, ErrorBox, Field, Loading, PageHeader, inputCls } from "@/components/ui";

interface Vital { code: string; value: number; unit: string | null; takenAt: string }
interface Row {
  id: string; time: string; status: string; type: string; checkedInAt: string | null;
  doctor: { id: string; name: string };
  patient: { id: string; name: string; mrn: string | null; phone?: string | null };
  reason?: string | null; urgency?: string | null; allergies?: string[]; vitals?: Vital[];
}
interface Day { role: "nurse" | "receptionist"; doctors: { id: string; name: string }[]; rows: Row[] }

const STATUS_AR: Record<string, string> = {
  scheduled: "محجوز", confirmed: "مؤكد", "in-progress": "مع الدكتور", completed: "خلص", "no-show": "ما حضرش",
};

const VITAL_FIELDS: { code: string; label: string; step?: string }[] = [
  { code: "bp_systolic", label: "الضغط الانقباضي" }, { code: "bp_diastolic", label: "الضغط الانبساطي" },
  { code: "heart_rate", label: "النبض" }, { code: "spo2", label: "الأكسجين %" },
  { code: "temperature", label: "الحرارة", step: "0.1" }, { code: "respiratory_rate", label: "التنفس/دقيقة" },
  { code: "weight", label: "الوزن كجم", step: "0.1" }, { code: "glucose", label: "السكر" },
];

function VitalsForm({ row, onDone }: { row: Row; onDone: () => void }) {
  const [vals, setVals] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [alerts, setAlerts] = useState<string[] | null>(null);
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      const body = Object.fromEntries(Object.entries(vals).filter(([, v]) => v.trim() !== "").map(([k, v]) => [k, Number(v)]));
      const r = await api<{ saved: number; alerts: string[] }>(`/api/clinic/appointments/${row.id}/vitals`, { method: "POST", json: body });
      setAlerts(r.alerts);
      if (!r.alerts.length) onDone();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="mt-3 rounded-lg border border-slate-200 p-3 space-y-2">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {VITAL_FIELDS.map((f) => (
          <label key={f.code} className="text-xs text-slate-600">
            {f.label}
            <input type="number" step={f.step ?? "1"} className={inputCls} value={vals[f.code] ?? ""} onChange={(e) => setVals({ ...vals, [f.code]: e.target.value })} />
          </label>
        ))}
      </div>
      <ErrorBox error={err} />
      {alerts && alerts.length > 0 && (
        <p className="flex items-center gap-1 text-sm text-red-700"><AlertTriangle className="w-4 h-4" />اتبعت للدكتور فورًا: {alerts.join("، ")}</p>
      )}
      <div className="flex gap-2">
        <Button onClick={save} loading={busy}>حفظ القياسات</Button>
        {alerts && <Button variant="secondary" onClick={onDone}>تمام</Button>}
      </div>
    </div>
  );
}

function BookForm({ doctors, onDone }: { doctors: { id: string; name: string }[]; onDone: () => void }) {
  const [system, setSystem] = useState<"national_id" | "mrn">("national_id");
  const [value, setValue] = useState("");
  const [patient, setPatient] = useState<{ patientId: string; name: string } | null>(null);
  const [doctorId, setDoctorId] = useState(doctors[0]?.id ?? "");
  const [date, setDate] = useState(clinicToday());
  const [time, setTime] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const slots = useApi<{ slots: { time: string; available: boolean }[] }>(patient && doctorId ? `/api/doctors/${doctorId}/slots?date=${date}` : null);
  const find = async () => {
    setErr(null); setPatient(null);
    try { setPatient(await api(`/api/mpi/lookup?system=${system}&value=${encodeURIComponent(value)}`)); } catch (e) { setErr((e as Error).message); }
  };
  const book = async () => {
    if (!patient || !time) return;
    setBusy(true); setErr(null);
    try {
      await api("/api/clinic/appointments", { method: "POST", json: { patientId: patient.patientId, doctorId, date, time } });
      onDone();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Card title="حجز لمريض" icon={<CalendarPlus className="w-4 h-4" />}>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2 items-end">
          <select aria-label="ID type" className={inputCls + " w-40"} value={system} onChange={(e) => setSystem(e.target.value as "national_id" | "mrn")}>
            <option value="national_id">الرقم القومي</option>
            <option value="mrn">رقم الملف</option>
          </select>
          <input aria-label="اكتب الرقم" className={inputCls + " w-56"} value={value} onChange={(e) => setValue(e.target.value)} placeholder="اكتب الرقم" />
          <Button variant="secondary" onClick={find}><Search className="w-4 h-4" />بحث</Button>
        </div>
        {patient && (
          <>
            <p className="text-sm">المريض: <b>{patient.name}</b></p>
            <div className="grid sm:grid-cols-3 gap-2">
              <Field label="الدكتور">
                <select className={inputCls} value={doctorId} onChange={(e) => { setDoctorId(e.target.value); setTime(""); }}>
                  {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </Field>
              <Field label="اليوم"><input type="date" className={inputCls} value={date} min={clinicToday()} onChange={(e) => { setDate(e.target.value); setTime(""); }} /></Field>
              <Field label="الميعاد">
                <select className={inputCls} value={time} onChange={(e) => setTime(e.target.value)}>
                  <option value="">اختار</option>
                  {(slots.data?.slots ?? []).filter((s) => s.available).map((s) => <option key={s.time} value={s.time}>{s.time}</option>)}
                </select>
              </Field>
            </div>
            <Button onClick={book} loading={busy} disabled={!time}>احجز</Button>
          </>
        )}
        <ErrorBox error={err} />
      </div>
    </Card>
  );
}

export default function ClinicToday() {
  const [date, setDate] = useState(clinicToday());
  const day = useApi<Day>(`/api/clinic/day?date=${date}`);
  const [open, setOpen] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [booking, setBooking] = useState(false);
  const nurse = day.data?.role === "nurse";
  const doctors = day.data?.doctors ?? [];

  const act = async (url: string, init: Parameters<typeof api>[1]) => {
    setErr(null);
    try { await api(url, init); day.reload(); } catch (e) { setErr((e as Error).message); }
  };

  return (
    <div className="space-y-4" dir="rtl">
      <PageHeader title={nurse ? "تمريض: مواعيد اليوم" : "الاستقبال: مواعيد اليوم"} subtitle="مواعيد الدكاترة اللي انت معاهم بس">
        <input aria-label="Day" type="date" className={inputCls + " w-44"} value={date} onChange={(e) => setDate(e.target.value)} />
        {!nurse && day.data && <Button variant="secondary" onClick={() => setBooking((b) => !b)}><CalendarPlus className="w-4 h-4" />حجز جديد</Button>}
      </PageHeader>
      {booking && !nurse && <BookForm doctors={doctors} onDone={() => { setBooking(false); day.reload(); }} />}
      <ErrorBox error={err ?? day.error} />
      {day.loading && !day.data ? <Loading /> : !day.data?.rows.length ? <Empty>مفيش مواعيد في اليوم ده.</Empty> : (
        <div className="space-y-2">
          {day.data.rows.map((r) => (
            <Card key={r.id}>
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono text-sm w-14">{r.time}</span>
                <div className="flex-1 min-w-48">
                  <p className="font-medium">{r.patient.name} {r.patient.mrn && <span className="text-xs text-slate-500">#{r.patient.mrn}</span>}</p>
                  <p className="text-xs text-slate-500">{r.doctor.name}{r.patient.phone ? ` · ${r.patient.phone}` : ""}{r.reason ? ` · ${r.reason}` : ""}</p>
                  {nurse && r.allergies && r.allergies.length > 0 && <p className="text-xs text-red-700">حساسية: {r.allergies.join("، ")}</p>}
                  {nurse && r.vitals && r.vitals.length > 0 && (
                    <p className="text-xs text-slate-600"><HeartPulse className="inline w-3 h-3" /> {r.vitals.map((v) => `${v.code} ${v.value}`).join(" · ")}</p>
                  )}
                </div>
                {r.urgency && <Badge className={r.urgency === "urgent" || r.urgency === "emergency" ? "bg-red-50 text-red-700" : "bg-slate-50 text-slate-600"}>{r.urgency}</Badge>}
                <Badge className={r.checkedInAt ? "bg-emerald-50 text-emerald-700" : "bg-slate-50 text-slate-600"}>{r.checkedInAt ? "وصل" : STATUS_AR[r.status] ?? r.status}</Badge>
                {!r.checkedInAt && ["scheduled", "confirmed"].includes(r.status) && date === clinicToday() && (
                  <Button variant="secondary" onClick={() => act(`/api/clinic/appointments/${r.id}/check-in`, { method: "POST" })}><CheckCircle2 className="w-4 h-4" />وصل</Button>
                )}
                {nurse && (r.checkedInAt || r.status === "in-progress") && !["completed", "no-show"].includes(r.status) && (
                  <Button variant="secondary" onClick={() => setOpen(open === r.id ? null : r.id)}><HeartPulse className="w-4 h-4" />القياسات</Button>
                )}
                {!nurse && ["scheduled", "confirmed"].includes(r.status) && (
                  <Button variant="ghost" onClick={() => { if (window.confirm(`إلغاء ميعاد ${r.patient.name}؟`)) act(`/api/clinic/appointments/${r.id}`, { method: "PATCH", json: { action: "cancel" } }); }}><X className="w-4 h-4" />إلغاء</Button>
                )}
              </div>
              {open === r.id && <VitalsForm row={r} onDone={() => { setOpen(null); day.reload(); }} />}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
