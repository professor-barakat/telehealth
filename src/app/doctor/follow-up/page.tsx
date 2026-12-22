"use client";

import React, { useEffect, useState } from "react";
import { useLang } from "@/components/shared/AppShell";
import { CalendarCheck, Plus } from "lucide-react";
import { api, useApi, useQueryParam } from "@/lib/api";
import { formatDate, getStatusColor } from "@/lib/utils";
import { clinicToday } from "@/lib/time";
import { Badge, Button, Card, Empty, ErrorBox, Field, PageHeader, inputCls } from "@/components/ui";

interface Patient { id: string; name: string }
interface FU { id: string; patientName: string; instructions: string; dueDate: string | null; status: string; createdAt: string }

export default function FollowUpPage() {
  const { t } = useLang();
  const qp = useQueryParam("patient");
  const qa = useQueryParam("appointment");
  const patients = useApi<Patient[]>("/api/doctor/patients");
  const list = useApi<FU[]>("/api/followups");
  const [patientId, setPatientId] = useState("");
  const [instructions, setInstructions] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (qp) setPatientId(qp); else if (!patientId && patients.data?.[0]) setPatientId(patients.data[0].id); }, [qp, patients.data, patientId]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await api("/api/followups", { method: "POST", json: { patientId, appointmentId: qa || undefined, instructions, dueDate: dueDate || undefined } }); setInstructions(""); setDueDate(""); list.reload(); }
    catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t("Follow-ups", "المتابعة")} subtitle={t("Plans you create are shown to the patient, used by their AI assistant, and trigger a reminder the day before.", "خطة المتابعة بتظهر للمريض، والمساعد بيجاوب منها، وبيوصله تذكير قبلها بيوم.")} />
      <Card title={t("New follow-up", "متابعة جديدة")} icon={<Plus className="w-4 h-4 text-brand-600" />}>
        <form onSubmit={create} className="grid sm:grid-cols-4 gap-3 items-end">
          <Field label={t("Patient", "المريض")}><select className={inputCls} value={patientId} onChange={(e) => setPatientId(e.target.value)}>{(patients.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
          <div className="sm:col-span-2"><Field label={t("Instructions", "التعليمات")}><input className={inputCls} value={instructions} onChange={(e) => setInstructions(e.target.value)} required minLength={5} /></Field></div>
          <Field label="Due date"><input type="date" className={inputCls} min={clinicToday()} value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></Field>
          <div className="sm:col-span-4 flex justify-end"><Button type="submit" loading={busy}>Create</Button></div>
        </form>
        <ErrorBox error={err} />
      </Card>
      <Card title={t("All follow-ups", "كل المتابعات")} icon={<CalendarCheck className="w-4 h-4 text-muted" />}>
        {!list.data?.length ? <Empty>None.</Empty> : (
          <div className="divide-y divide-slate-100">{list.data.map((f) => (
            <div key={f.id} className="py-3 flex items-center justify-between gap-3 text-sm">
              <div><p className="font-medium">{f.patientName}</p><p className="text-muted">{f.instructions}</p></div>
              <div className="text-end"><Badge className={getStatusColor(f.status)}>{f.status}</Badge><p className="text-xs text-muted mt-1">{f.dueDate ? formatDate(f.dueDate) : "no date"}</p></div>
            </div>
          ))}</div>
        )}
      </Card>
    </div>
  );
}
