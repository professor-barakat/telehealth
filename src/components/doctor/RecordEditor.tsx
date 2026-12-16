"use client";
// T-024: the treating doctor edits allergies, chronic conditions, regular medicines and blood type.
// One entry per line; the server trims, removes repeats, audits the change and re-checks the medicines.
import React, { useState } from "react";
import { AlertTriangle, Pencil } from "lucide-react";
import { api } from "@/lib/api";
import { Button, Field, inputCls } from "@/components/ui";

const BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
interface Alert { severity: string; kind: string; message: string }
export interface ClinicalLists { bloodType: string | null; allergies: string[]; chronicConditions: string[]; currentMedications: string[] }

const lines = (s: string) => s.split(/[\n,]/).map((x) => x.trim()).filter(Boolean);

export function RecordEditor({ patientId, value, onSaved }: { patientId: string; value: ClinicalLists; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ allergies: "", chronicConditions: "", currentMedications: "", bloodType: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);

  const start = () => {
    setForm({
      allergies: value.allergies.join("\n"), chronicConditions: value.chronicConditions.join("\n"),
      currentMedications: value.currentMedications.join("\n"), bloodType: value.bloodType ?? "",
    });
    setErr(null); setAlerts([]); setOpen(true);
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      const r = await api<{ changed: boolean; alerts: Alert[] }>(`/api/doctor/patients/${patientId}`, {
        method: "PATCH",
        json: { allergies: lines(form.allergies), chronicConditions: lines(form.chronicConditions), currentMedications: lines(form.currentMedications), bloodType: form.bloodType || null },
      });
      setAlerts(r.alerts); setOpen(false); onSaved();
    } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };

  const area = (k: "allergies" | "chronicConditions" | "currentMedications", label: string) => (
    <Field label={label}>
      <textarea className={inputCls + " min-h-24"} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} placeholder="One per line" aria-label={label} />
    </Field>
  );

  return (
    <div className="w-full">
      {!open && <button onClick={start} className="text-xs text-brand-700 inline-flex items-center gap-1 hover:underline"><Pencil className="w-3.5 h-3.5" />Edit allergies, conditions and medicines</button>}
      {alerts.length > 0 && (
        <div role="alert" className="mt-2 rounded-lg border border-rose-200 bg-rose-50 p-3 space-y-1">
          <p className="text-xs font-semibold text-rose-800">Check the current medicines against the updated record</p>
          {alerts.map((a, i) => <p key={i} className="text-sm text-rose-800 flex items-start gap-1.5"><AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />{a.message}</p>)}
        </div>
      )}
      {open && (
        <form onSubmit={save} className="mt-3 grid sm:grid-cols-3 gap-3">
          {area("allergies", "Allergies")}
          {area("chronicConditions", "Chronic conditions")}
          {area("currentMedications", "Regular medicines")}
          <Field label="Blood type">
            <select className={inputCls} value={form.bloodType} onChange={(e) => setForm({ ...form, bloodType: e.target.value })}>
              <option value="">Unknown</option>{BLOOD.map((b) => <option key={b}>{b}</option>)}
            </select>
          </Field>
          <div className="sm:col-span-3 flex items-center gap-2">
            <Button type="submit" loading={busy}>Save to record</Button>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            {err && <span className="text-sm text-rose-700">{err}</span>}
          </div>
        </form>
      )}
    </div>
  );
}
