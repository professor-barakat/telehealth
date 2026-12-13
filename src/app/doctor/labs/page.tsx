"use client";

import React, { useState } from "react";
import { FlaskConical, Send } from "lucide-react";
import { api, useApi, useQueryParam } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button, Card, Empty, ErrorBox, Field, Loading, PageHeader, inputCls } from "@/components/ui";
import { LabOrderCard } from "@/components/labs/LabOrderCard";
import type { LabOrderView } from "@/components/labs/types";

interface Pt { id: string; name: string; age: number }

export default function DoctorLabsPage() {
  const q = useQueryParam("patient");
  const patients = useApi<Pt[]>("/api/doctor/patients");
  const codes = useApi<{ code: string; name: string; unit: string }[]>("/api/labs/test-codes");
  const [patientId, setPatientId] = useState("");
  const pid = patientId || q || "";
  const orders = useApi<LabOrderView[]>(pid ? `/api/lab-orders?patientId=${pid}` : "/api/lab-orders");
  const [picked, setPicked] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true); setErr(null);
    try {
      await api("/api/lab-orders", { method: "POST", json: { patientId: pid, tests: picked.map((code) => ({ code })), clinicalNotes: notes || undefined } });
      setPicked([]); setNotes(""); orders.reload();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Lab Orders" subtitle="Order tests; the patient chooses the lab and a home or in-lab sample. Results land in the record as verified, LOINC-coded observations." />
      <Card title="New order" icon={<FlaskConical className="w-4 h-4 text-violet-600" />}>
        <div className="grid sm:grid-cols-2 gap-3 mb-4">
          <Field label="Patient">
            <select className={inputCls} value={pid} onChange={(e) => setPatientId(e.target.value)}>
              <option value="">Select…</option>
              {(patients.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.name} ({p.age})</option>)}
            </select>
          </Field>
          <Field label="Clinical notes (lab sees these, patient does not)"><input className={inputCls} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        </div>
        {codes.loading ? <Loading /> : (
          <div className="flex flex-wrap gap-2 mb-4">{(codes.data ?? []).map((c) => (
            <button key={c.code} type="button" onClick={() => setPicked((p) => p.includes(c.code) ? p.filter((x) => x !== c.code) : [...p, c.code])}
              className={cn("px-3 py-1.5 rounded-full border text-xs", picked.includes(c.code) ? "bg-violet-600 text-white border-violet-600" : "bg-white border-slate-200")}>{c.name}</button>
          ))}</div>
        )}
        <ErrorBox error={err} />
        <Button onClick={submit} loading={busy} disabled={!pid || !picked.length}><Send className="w-4 h-4" />Send order ({picked.length})</Button>
      </Card>
      <ErrorBox error={orders.error} />
      {orders.loading ? <Loading /> : !(orders.data ?? []).length ? <Card><Empty>No lab orders yet.</Empty></Card>
        : (orders.data ?? []).map((o) => <LabOrderCard key={o.id} order={o} showPatient />)}
    </div>
  );
}
