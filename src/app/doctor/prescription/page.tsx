"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useLang } from "@/components/shared/AppShell";
import { Plus, Trash2, ShieldAlert, ShieldCheck, Pill, Send } from "lucide-react";
import { api, useApi, useQueryParam, HttpError } from "@/lib/api";
import { cn, formatDate } from "@/lib/utils";
import { Badge, Button, Card, Empty, ErrorBox, Field, PageHeader, inputCls } from "@/components/ui";

interface Patient { id: string; name: string; age: number; allergies: string[] }
interface Item { medication: string; dosage: string; frequency: string; timesPerDay: number; durationDays: number; instructions: string }
interface Alert { severity: "severe" | "moderate" | "minor"; kind: string; drugs: string[]; message: string; messageAr: string }
interface Check { alerts: Alert[]; unknownDrugs: string[]; checkedAgainst: { allergies: string[]; currentDrugs: string[]; conditions?: string[]; egfr?: number | null } }
interface Rx { id: string; createdAt: string; items: (Item & { id: string })[]; overrideReason: string | null; doctor: { user: { name: string } } }

const blank = (): Item => ({ medication: "", dosage: "", frequency: "", timesPerDay: 1, durationDays: 7, instructions: "" });
const sevCls = { severe: "border-red-300 bg-red-50 text-red-900", moderate: "border-amber-300 bg-amber-50 text-amber-900", minor: "border-line bg-page text-slate-700" };

export default function PrescriptionPage() {
  const { t } = useLang();
  const qp = useQueryParam("patient");
  const qa = useQueryParam("appointment");
  const patients = useApi<Patient[]>("/api/doctor/patients");
  const [patientId, setPatientId] = useState("");
  useEffect(() => { if (qp) setPatientId(qp); else if (!patientId && patients.data?.[0]) setPatientId(patients.data[0].id); }, [qp, patients.data, patientId]);
  const history = useApi<Rx[]>(patientId ? `/api/prescriptions?patientId=${patientId}` : null);
  const [items, setItems] = useState<Item[]>([blank()]);
  const [notes, setNotes] = useState("");
  const [check, setCheck] = useState<Check | null>(null);
  const [override, setOverride] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [printed, setPrinted] = useState<string | null>(null);
  const patient = patients.data?.find((p) => p.id === patientId);

  // Live safety check (debounced) whenever the list of medicines changes
  const meds = useMemo(() => items.map((i) => i.medication.trim()).filter((m) => m.length > 2), [items]);
  // T-062: doses go along so the server can check daily limits
  const dosesKey = JSON.stringify(items.filter((i) => i.medication.trim().length > 2 && i.dosage.trim()).map((i) => ({ medication: i.medication.trim(), dosage: i.dosage.trim(), timesPerDay: i.timesPerDay })));
  useEffect(() => {
    if (!patientId || !meds.length) { setCheck(null); return; }
    const t = setTimeout(() => api<Check>("/api/prescriptions/check", { method: "POST", json: { patientId, medications: meds, doses: JSON.parse(dosesKey) } }).then(setCheck).catch(() => {}), 400);
    return () => clearTimeout(t);
  }, [patientId, meds, dosesKey]);

  const severe = check?.alerts.some((a) => a.severity === "severe") ?? false;
  const update = (i: number, k: keyof Item, v: string | number) => setItems((s) => s.map((it, j) => (j === i ? { ...it, [k]: v } : it)));

  const submit = async () => {
    setBusy(true); setErr(null); setDone(null);
    try {
      const r = await api<{ remindersCreated: number; prescription: { id: string; number: string } }>("/api/prescriptions", {
        method: "POST",
        json: { patientId, appointmentId: qa || undefined, notes: notes || undefined, items: items.filter((i) => i.medication.trim()).map((i) => ({ ...i, instructions: i.instructions || undefined })), overrideReason: severe ? override : undefined },
      });
      setDone(`Prescription ${r.prescription.number} signed and saved. ${r.remindersCreated} dose reminders were scheduled for the patient.`);
      setPrinted(r.prescription.id);
      setItems([blank()]); setNotes(""); setOverride(""); history.reload();
    } catch (e) { setErr(e instanceof HttpError && e.status === 422 ? "Severe alerts — enter an override reason (min. 10 characters) to proceed." : (e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t("Prescription", "الروشتة")} subtitle={t("Live allergy, interaction, duplicate-therapy, age, condition, kidney and daily-dose checks against the patient's allergies, chronic medicines and active prescriptions.", "فحص مباشر للحساسية والتداخلات والتكرار والسن والكلى والجرعة اليومية، مقابل حساسية المريض وأدويته.")}>
        <select aria-label="Patient" className={inputCls + " w-64"} value={patientId} onChange={(e) => setPatientId(e.target.value)}>
          {(patients.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.name} ({p.age}y)</option>)}
        </select>
      </PageHeader>
      {patient && (
        <div className="flex flex-wrap gap-2 text-xs">
          <Badge className={patient.allergies.length ? "bg-rose-100 text-rose-800" : "bg-emerald-100 text-emerald-800"}>Allergies: {patient.allergies.join(", ") || "none recorded"}</Badge>
          {check?.checkedAgainst.currentDrugs.length ? <Badge className="bg-slate-100 text-slate-700">Current: {check.checkedAgainst.currentDrugs.join(", ")}</Badge> : null}
          {check?.checkedAgainst.conditions?.length ? <Badge className="bg-slate-100 text-slate-700">Conditions: {check.checkedAgainst.conditions.join(", ")}</Badge> : null}
          {check?.checkedAgainst.egfr != null ? <Badge className={check.checkedAgainst.egfr < 60 ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-700"}>eGFR {check.checkedAgainst.egfr} (from latest creatinine)</Badge> : null}
        </div>
      )}
      <div className="grid lg:grid-cols-3 gap-6">
        <Card title={t("Medicines", "الأدوية")} icon={<Pill className="w-4 h-4 text-purple-600" />} className="lg:col-span-2">
          <div className="space-y-4">
            {items.map((it, i) => (
              <div key={i} className="grid sm:grid-cols-6 gap-2 items-end border-b border-slate-100 pb-4">
                <div className="sm:col-span-2"><Field label="Medicine (generic or brand)"><input className={inputCls} value={it.medication} onChange={(e) => update(i, "medication", e.target.value)} placeholder="e.g. Augmentin" /></Field></div>
                <Field label={t("Dose", "الجرعة")}><input className={inputCls} value={it.dosage} onChange={(e) => update(i, "dosage", e.target.value)} placeholder="1 g" /></Field>
                <Field label="Times/day"><input type="number" min={1} max={6} className={inputCls} value={it.timesPerDay} onChange={(e) => update(i, "timesPerDay", Number(e.target.value))} /></Field>
                <Field label="Days"><input type="number" min={1} max={365} className={inputCls} value={it.durationDays} onChange={(e) => update(i, "durationDays", Number(e.target.value))} /></Field>
                <button onClick={() => setItems((s) => s.filter((_, j) => j !== i))} className="p-2 text-muted hover:text-rose-600 justify-self-end" aria-label="Remove"><Trash2 className="w-4 h-4" /></button>
                <div className="sm:col-span-3"><Field label="Frequency (shown to patient)"><input className={inputCls} value={it.frequency} onChange={(e) => update(i, "frequency", e.target.value)} placeholder="Every 12 hours after meals" /></Field></div>
                <div className="sm:col-span-3"><Field label={t("Instructions", "التعليمات")}><input className={inputCls} value={it.instructions} onChange={(e) => update(i, "instructions", e.target.value)} /></Field></div>
              </div>
            ))}
            <Button variant="secondary" onClick={() => setItems((s) => [...s, blank()])}><Plus className="w-4 h-4" />Add medicine</Button>
            <Field label={t("Notes", "ملاحظات")}><textarea rows={2} className={inputCls} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
          </div>
        </Card>
        <div className="space-y-4">
          <Card title={t("Safety check", "فحص الأمان")} icon={severe ? <ShieldAlert className="w-4 h-4 text-red-600" /> : <ShieldCheck className="w-4 h-4 text-brand-600" />}>
            {!check ? <Empty>Type a medicine to check.</Empty> : (
              <div className="space-y-2">
                {!check.alerts.length && <p className="text-sm text-emerald-700">No known allergy or interaction issues.</p>}
                {check.alerts.map((a, i) => (
                  <div key={i} className={cn("rounded-lg border p-2.5 text-xs", sevCls[a.severity])}>
                    <p className="font-bold uppercase">{a.severity} · {a.kind}</p>
                    <p>{a.message}</p>
                    <p dir="rtl" className="opacity-80">{a.messageAr}</p>
                  </div>
                ))}
                {check.unknownDrugs.length > 0 && <p className="text-[11px] text-muted">Not in the local drug list (not checked): {check.unknownDrugs.join(", ")}</p>}
                <p className="text-[10px] text-muted">Rule-based teaching subset — production needs a licensed drug database.</p>
              </div>
            )}
          </Card>
          {severe && <Field label="Override reason (required for severe alerts — audited)"><textarea rows={2} className={inputCls} value={override} onChange={(e) => setOverride(e.target.value)} /></Field>}
          <ErrorBox error={err} />
          {done && <p className="text-sm text-emerald-700">{done} {printed && <a href={`/print/rx/${printed}`} target="_blank" className="underline">Print / PDF</a>}</p>}
          <Button className="w-full" onClick={submit} loading={busy} disabled={!patientId || !items.some((i) => i.medication.trim() && i.dosage && i.frequency) || (severe && override.length < 10)}><Send className="w-4 h-4" />{severe ? "Prescribe with override" : "Prescribe"}</Button>
        </div>
      </div>
      <Card title={t("Previous prescriptions", "الروشتات السابقة")}>
        {!history.data?.length ? <Empty>None.</Empty> : (
          <div className="space-y-3">{history.data.map((r) => (
            <div key={r.id} className="text-sm"><p className="text-xs text-muted">{formatDate(r.createdAt)} · {r.doctor.user.name}{r.overrideReason && <Badge className="ms-2 bg-red-100 text-red-800">override: {r.overrideReason}</Badge>}</p>
              <ul>{r.items.map((i) => <li key={i.id}>• <b>{i.medication}</b> {i.dosage} — {i.frequency}, {i.durationDays}d</li>)}</ul></div>
          ))}</div>
        )}
      </Card>
    </div>
  );
}
