"use client";
// T-039: the patient moves an appointment to another free slot with the same doctor.
import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { clinicToday } from "@/lib/time";
import { cn } from "@/lib/utils";
import { Button, Field, inputCls } from "@/components/ui";

interface Slot { time: string; startsAt: string; available: boolean }

export function Reschedule({ appointmentId, doctorId, onDone, onCancel }: { appointmentId: string; doctorId: string; onDone: (text: string) => void; onCancel: () => void }) {
  const [date, setDate] = useState(clinicToday());
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    api<{ slots: Slot[] }>(`/api/doctors/${doctorId}/slots?date=${date}`)
      .then((r) => { if (live) { setSlots(r.slots); setTime(null); } })
      .catch(() => { if (live) setSlots([]); });
    return () => { live = false; };
  }, [doctorId, date]);

  const save = async () => {
    if (!time) return;
    setBusy(true); setErr(null);
    try {
      await api(`/api/appointments/${appointmentId}/reschedule`, { method: "POST", json: { date, time } });
      onDone(`الميعاد اتنقل ليوم ${date} الساعة ${time} (بتوقيت القاهرة).`);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  const free = (slots ?? []).filter((s) => s.available);
  return (
    <div dir="rtl" className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-3">
      <Field label="اختار يوم جديد">
        <input type="date" className={inputCls} min={clinicToday()} value={date} onChange={(e) => { setSlots(null); setDate(e.target.value); }} />
      </Field>
      {slots === null ? <p className="text-xs text-slate-500">بندور على المواعيد الفاضية...</p> : !free.length ? <p className="text-xs text-slate-600">مفيش مواعيد فاضية اليوم ده. جرب يوم تاني.</p> : (
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="المواعيد الفاضية">
          {free.map((s) => (
            <button key={s.time} type="button" role="radio" aria-checked={time === s.time} onClick={() => setTime(s.time)}
              className={cn("px-3 py-1.5 rounded-lg text-xs border", time === s.time ? "bg-emerald-600 text-white border-emerald-600" : "bg-white border-slate-200 hover:bg-slate-100")}>{s.time}</button>
          ))}
        </div>
      )}
      {err && <p className="text-sm text-rose-700">{err}</p>}
      <div className="flex gap-2">
        <Button onClick={save} loading={busy} disabled={!time}>انقل الميعاد</Button>
        <Button variant="ghost" onClick={onCancel}>رجوع</Button>
      </div>
    </div>
  );
}
