"use client";

// T-039: the doctor's profile, weekly hours and time off, saved to the server.
import React, { useEffect, useState } from "react";
import { useLang } from "@/components/shared/AppShell";
import { User, Clock, Plus, Trash2, CheckCircle2, CalendarOff } from "lucide-react";
import { api, useApi } from "@/lib/api";
import { Button, Card, ErrorBox, Field, Loading, inputCls } from "@/components/ui";
import { SecurityCard } from "@/components/shared/SecurityCard";

const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
interface Window { dayOfWeek: number; startTime: string; endTime: string; slotMinutes: number }
interface TimeOff { id: string; startsAt: string; endsAt: string; reason: string | null }
interface Schedule { name: string; specialty: string; licenseNumber: string; bio: string | null; yearsOfExperience: number | null; consultationFee: number | null; availability: Window[]; timeOff: TimeOff[] }
interface Affected { id: string; scheduledAt: string; patient: string }

const fmt = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Africa/Cairo", dateStyle: "medium", timeStyle: "short" });

export default function DoctorSettingsPage() {
  const { t } = useLang();
  const sched = useApi<Schedule>("/api/doctor/schedule");
  const [bio, setBio] = useState("");
  const [fee, setFee] = useState("");
  const [years, setYears] = useState("");
  const [slots, setSlots] = useState<Window[]>([]);
  const [newWin, setNewWin] = useState<Window>({ dayOfWeek: 1, startTime: "09:00", endTime: "13:00", slotMinutes: 30 });
  const [off, setOff] = useState({ fromDate: "", fromTime: "00:00", toDate: "", toTime: "23:59", reason: "" });
  const [affected, setAffected] = useState<Affected[] | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const d = sched.data;
    if (!d) return;
    setBio(d.bio ?? ""); setFee(d.consultationFee?.toString() ?? ""); setYears(d.yearsOfExperience?.toString() ?? ""); setSlots(d.availability);
  }, [sched.data]);

  const act = async (label: string, fn: () => Promise<void>) => {
    setErr(null); setSaved(null);
    try { await fn(); setSaved(label); setTimeout(() => setSaved(null), 3000); } catch (e) { setErr((e as Error).message); }
  };

  if (sched.loading) return <Loading />;
  if (sched.error) return <ErrorBox error={sched.error} />;
  const d = sched.data!;

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-ink">{t("Profile & Availability Settings", "الملف الشخصي والمواعيد المتاحة")}</h1>
        <p className="text-sm text-muted">{d.name} · {d.specialty} · licence {d.licenseNumber}</p>
      </div>
      <ErrorBox error={err} />
      {saved && <p className="text-sm text-emerald-700 flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" />{saved}</p>}

      <Card title={t("Profile", "الملف الشخصي")} icon={<User className="w-4 h-4 text-brand-600" />}>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Consultation fee (EGP)"><input className={inputCls} inputMode="numeric" value={fee} onChange={(e) => setFee(e.target.value.replace(/\D/g, ""))} /></Field>
          <Field label="Years of experience"><input className={inputCls} inputMode="numeric" value={years} onChange={(e) => setYears(e.target.value.replace(/\D/g, ""))} /></Field>
        </div>
        <div className="mt-3"><Field label={t("Bio", "نبذة")}><textarea className={inputCls} rows={3} value={bio} onChange={(e) => setBio(e.target.value)} /></Field></div>
        <div className="mt-3 flex justify-end">
          <Button onClick={() => act("Profile saved", async () => { await api("/api/doctor/schedule", { method: "PATCH", json: { bio, ...(fee ? { consultationFee: Number(fee) } : {}), ...(years ? { yearsOfExperience: Number(years) } : {}) } }); })}>Save profile</Button>
        </div>
      </Card>

      <Card title={t("Weekly hours (Cairo time)", "ساعات العمل الأسبوعية (بتوقيت القاهرة)")} icon={<Clock className="w-4 h-4 text-brand-600" />}>
        <div className="space-y-2">
          {slots.length === 0 && <p className="text-sm text-muted">No hours yet. Patients cannot book you until you add some.</p>}
          {slots.map((s, i) => (
            <div key={`${s.dayOfWeek}-${s.startTime}-${i}`} className="flex items-center justify-between text-sm border border-slate-100 rounded-lg px-3 py-2">
              <span>{dayNames[s.dayOfWeek]} · {s.startTime}–{s.endTime} · {s.slotMinutes} min slots</span>
              <button type="button" aria-label={`Remove ${dayNames[s.dayOfWeek]} ${s.startTime}–${s.endTime}`} onClick={() => setSlots(slots.filter((_, j) => j !== i))} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mt-4 items-end">
          <Field label="Day"><select className={inputCls} value={newWin.dayOfWeek} onChange={(e) => setNewWin({ ...newWin, dayOfWeek: Number(e.target.value) })}>{dayNames.map((n, i) => <option key={n} value={i}>{n}</option>)}</select></Field>
          <Field label={t("From", "من")}><input type="time" className={inputCls} value={newWin.startTime} onChange={(e) => setNewWin({ ...newWin, startTime: e.target.value })} /></Field>
          <Field label={t("To", "إلى")}><input type="time" className={inputCls} value={newWin.endTime} onChange={(e) => setNewWin({ ...newWin, endTime: e.target.value })} /></Field>
          <Field label="Slot"><select className={inputCls} value={newWin.slotMinutes} onChange={(e) => setNewWin({ ...newWin, slotMinutes: Number(e.target.value) })}>{[10, 15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m} min</option>)}</select></Field>
          <Button variant="secondary" onClick={() => setSlots([...slots, newWin].sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime)))}><Plus className="w-4 h-4" />Add</Button>
        </div>
        <div className="mt-4 flex justify-end">
          <Button onClick={() => act("Weekly hours saved. Booked appointments stay as they are.", async () => { await api("/api/doctor/schedule", { method: "PUT", json: { availability: slots } }); sched.reload(); })}>Save hours</Button>
        </div>
      </Card>

      <Card title={t("Time off", "الإجازات")} icon={<CalendarOff className="w-4 h-4 text-amber-600" />}>
        <div className="space-y-2">
          {d.timeOff.length === 0 && <p className="text-sm text-muted">No time off planned.</p>}
          {d.timeOff.map((t) => (
            <div key={t.id} className="flex items-center justify-between text-sm border border-slate-100 rounded-lg px-3 py-2">
              <span>{fmt(t.startsAt)} → {fmt(t.endsAt)}{t.reason ? ` · ${t.reason}` : ""}</span>
              <button type="button" aria-label={`Remove time off from ${fmt(t.startsAt)}`} onClick={() => act("Time off removed", async () => { await api(`/api/doctor/time-off/${t.id}`, { method: "DELETE" }); sched.reload(); })} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
          <Field label="From date"><input type="date" className={inputCls} value={off.fromDate} onChange={(e) => setOff({ ...off, fromDate: e.target.value, toDate: off.toDate || e.target.value })} /></Field>
          <Field label="From time"><input type="time" className={inputCls} value={off.fromTime} onChange={(e) => setOff({ ...off, fromTime: e.target.value })} /></Field>
          <Field label="To date"><input type="date" className={inputCls} value={off.toDate} onChange={(e) => setOff({ ...off, toDate: e.target.value })} /></Field>
          <Field label="To time"><input type="time" className={inputCls} value={off.toTime} onChange={(e) => setOff({ ...off, toTime: e.target.value })} /></Field>
        </div>
        <div className="mt-2"><Field label="Reason (only you and admins see it)"><input className={inputCls} value={off.reason} onChange={(e) => setOff({ ...off, reason: e.target.value })} /></Field></div>
        <div className="mt-3 flex justify-end">
          <Button disabled={!off.fromDate || !off.toDate} onClick={() => act("Time off added", async () => {
            const r = await api<{ affected: Affected[] }>("/api/doctor/time-off", { method: "POST", json: { ...off, reason: off.reason || undefined } });
            setAffected(r.affected); sched.reload();
          })}>Block this time</Button>
        </div>
        {affected && affected.length > 0 && (
          <div className="mt-3 rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">
            <p className="font-medium">{affected.length} booked appointment(s) fall inside this time. Move or cancel each one from your schedule so the patient is told:</p>
            <ul className="list-disc ms-5 mt-1">{affected.map((a) => <li key={a.id}>{fmt(a.scheduledAt)} · {a.patient}</li>)}</ul>
          </div>
        )}
      </Card>

      <SecurityCard />
    </div>
  );
}
