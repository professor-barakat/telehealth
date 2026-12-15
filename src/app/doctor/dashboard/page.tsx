"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AlertTriangle, UserX, Sparkles, Video, FolderOpen, ChevronDown, ChevronUp, ListOrdered } from "lucide-react";
import { api, useApi } from "@/lib/api";
import { cn, formatDate, formatTime } from "@/lib/utils";
import { Badge, Button, Card, Empty, ErrorBox, Loading, PageHeader } from "@/components/ui";

interface Row {
  id: string; scheduledAt: string; status: string; checkedInAt: string | null; type: string; reason: string | null; isToday: boolean; queueDay: string;
  patientId: string; patientName: string; age: number; gender: string; allergies: string[]; hasIntake: boolean;
  triage: { urgency: string; specialty: string; redFlags: string[] } | null;
  risk: { score: number; level: "high" | "medium" | "low"; reasons: string[] };
  noShow: { probability: number; level: "high" | "medium" | "low"; factors: string[] };
}

interface Overbook { date: string; booked: number; freeSlots: number; expectedNoShows: number; suggestExtra: number }

// T-067: expected no-shows for the queue day, and a suggestion to add patients when the day is full.
function OverbookHint({ date }: { date: string }) {
  const { data } = useApi<Overbook>(`/api/doctor/overbooking?date=${date}`);
  if (!data || data.booked === 0 || data.expectedNoShows < 0.5) return null;
  return (
    <div className="rounded-xl border border-purple-200 bg-purple-50 p-3 text-sm text-purple-900 flex items-start gap-2">
      <UserX className="w-4 h-4 mt-0.5 shrink-0" />
      <p>
        About <b>{data.expectedNoShows}</b> of {data.booked} patients on {data.date} may not come.
        {data.suggestExtra > 0 ? <> The day is full, so you could add <b>{data.suggestExtra}</b> extra booking{data.suggestExtra > 1 ? "s" : ""}.</> : data.freeSlots > 0 ? <> {data.freeSlots} slot{data.freeSlots > 1 ? "s are" : " is"} still free.</> : null}
        {" "}Likely no-shows get an extra reminder 3 hours before.
      </p>
    </div>
  );
}

const riskCls = { high: "bg-rose-100 text-rose-800", medium: "bg-amber-100 text-amber-800", low: "bg-emerald-100 text-emerald-800" };

export default function DoctorDashboard() {
  const { data, error, loading, reload } = useApi<Row[]>("/api/doctor/queue");
  const [open, setOpen] = useState<string | null>(null);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  const today = (data ?? []).filter((r) => r.isToday);
  const upcoming = (data ?? []).filter((r) => !r.isToday);
  const markNoShow = async (id: string) => { await api(`/api/appointments/${id}`, { method: "PATCH", json: { status: "no-show" } }); reload(); };

  const RowView = ({ r, rank }: { r: Row; rank?: number }) => (
    <div className="py-3">
      <div className="flex flex-col lg:flex-row lg:items-center gap-3 justify-between">
        <div className="flex items-start gap-3">
          {rank !== undefined && <span className="w-7 h-7 rounded-full bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center shrink-0">{rank}</span>}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold text-slate-900">{r.patientName}</p>
              <span className="text-xs text-slate-500">{r.age}y {r.gender}</span>
              <Badge className={riskCls[r.risk.level]}>risk {r.risk.level} · {r.risk.score}</Badge>
              {r.checkedInAt && <Badge className="bg-emerald-100 text-emerald-800">arrived</Badge>}
              {r.triage && <Badge className={r.triage.urgency === "emergency" ? "bg-red-600 text-white" : r.triage.urgency === "urgent" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-700"}>triage: {r.triage.urgency}</Badge>}
              {r.allergies.length > 0 && <Badge className="bg-rose-50 text-rose-700 border border-rose-200"><AlertTriangle className="w-3 h-3" />{r.allergies.join(", ")}</Badge>}
              {r.noShow.level !== "low" && <Badge className="bg-purple-100 text-purple-800"><UserX className="w-3 h-3" />no-show {Math.round(r.noShow.probability * 100)}%</Badge>}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">{formatDate(r.scheduledAt)} {formatTime(r.scheduledAt)} · {r.type}{r.reason ? ` · ${r.reason}` : ""}{!r.hasIntake && " · no intake yet"}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setOpen(open === r.id ? null : r.id)} className="text-xs text-slate-500 inline-flex items-center gap-1">why? {open === r.id ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}</button>
          <Link href={`/doctor/brief?appointment=${r.id}`}><Button variant="ai"><Sparkles className="w-4 h-4" />Brief</Button></Link>
          <Link href={`/doctor/patients?patient=${r.patientId}`}><Button variant="secondary"><FolderOpen className="w-4 h-4" />Record</Button></Link>
          <Link href={`/doctor/consultation?appointment=${r.id}`}><Button><Video className="w-4 h-4" />Start</Button></Link>
          {new Date(r.scheduledAt) < new Date() && r.status !== "in-progress" && <Button variant="ghost" onClick={() => markNoShow(r.id)}>No-show</Button>}
        </div>
      </div>
      {open === r.id && (
        <div className="mt-2 ms-10 grid sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded-lg bg-slate-50 p-3"><p className="font-semibold text-slate-700 mb-1">Risk factors</p>{r.risk.reasons.length ? <ul className="list-disc ps-4 text-slate-600">{r.risk.reasons.map((x, i) => <li key={i}>{x}</li>)}</ul> : <p className="text-slate-500">None</p>}</div>
          <div className="rounded-lg bg-slate-50 p-3"><p className="font-semibold text-slate-700 mb-1">No-show factors ({Math.round(r.noShow.probability * 100)}%)</p>{r.noShow.factors.length ? <ul className="list-disc ps-4 text-slate-600">{r.noShow.factors.map((x, i) => <li key={i}>{x}</li>)}</ul> : <p className="text-slate-500">None</p>}<p className="text-slate-400 mt-1">Consider a reminder call for high-risk no-shows.</p></div>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Patient queue" subtitle="Sorted by clinical risk (triage urgency, red flags, abnormal vitals, age, chronic disease) — not just by time." />
      <div className="grid sm:grid-cols-4 gap-4">
        {[
          ["In queue", today.length, "text-blue-700"],
          ["High risk", today.filter((r) => r.risk.level === "high").length, "text-rose-700"],
          ["Likely no-show", (data ?? []).filter((r) => r.noShow.level === "high").length, "text-purple-700"],
          ["Missing intake", today.filter((r) => !r.hasIntake).length, "text-amber-700"],
        ].map(([l, v, c]) => <div key={l as string} className="bg-white rounded-xl border border-slate-200 p-4"><p className="text-xs text-slate-500">{l}</p><p className={cn("text-2xl font-bold", c as string)}>{v}</p></div>)}
      </div>
      {today[0] && <OverbookHint date={today[0].queueDay} />}
      <Card title={`Queue for ${today[0]?.queueDay === new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date()) ? "today" : today[0]?.queueDay ?? "today"} — risk-sorted`} icon={<ListOrdered className="w-4 h-4 text-blue-600" />}>
        {!today.length ? <Empty>No appointments today.</Empty> : <div className="divide-y divide-slate-100">{today.map((r, i) => <RowView key={r.id} r={r} rank={i + 1} />)}</div>}
      </Card>
      <Card title="Later this week">
        {!upcoming.length ? <Empty>Nothing scheduled.</Empty> : <div className="divide-y divide-slate-100">{upcoming.map((r) => <RowView key={r.id} r={r} />)}</div>}
      </Card>
    </div>
  );
}
