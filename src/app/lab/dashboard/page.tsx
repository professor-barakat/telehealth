"use client";

import React, { useState } from "react";
import { Truck, TestTube, CheckCircle2, ClipboardList } from "lucide-react";
import { api, useApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import { clinicToday } from "@/lib/time";
import { Button, Card, Empty, ErrorBox, Loading, PageHeader, inputCls } from "@/components/ui";
import { LabOrderCard } from "@/components/labs/LabOrderCard";
import type { LabOrderView } from "@/components/labs/types";

interface StaffInfo {
  me: { kind: "manager" | "technician" | "collector"; staffId: string };
  lab: { id: string; name: string; nameAr: string | null };
  staff: { id: string; name: string; kind: string }[];
}

const TABS = [
  { key: "home_today", label: "زيارات النهارده" },
  { key: "booked", label: "محجوز" },
  { key: "collector_assigned", label: "متحدد مندوب" },
  { key: "on_the_way", label: "في الطريق" },
  { key: "sample_collected", label: "العينة وصلت" },
  { key: "processing", label: "جاري التحليل" },
  { key: "resulted", label: "جاهز" },
  { key: "cancelled", label: "ملغي" },
];

function Results({ order, onDone }: { order: LabOrderView; onDone: () => void }) {
  const [vals, setVals] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      const results = order.items.map((i) => {
        const raw = (vals[i.id] ?? "").trim();
        const n = Number(raw.replace(",", "."));
        return raw !== "" && Number.isFinite(n) ? { itemId: i.id, value: n } : { itemId: i.id, valueText: raw || undefined };
      });
      await api(`/api/lab-orders/${order.id}/results`, { method: "POST", json: { results } });
      onDone();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="rounded-lg border border-slate-200 p-3 space-y-2">
      <p className="text-xs font-semibold text-slate-700">Enter results</p>
      {order.items.map((i) => (
        <label key={i.id} className="grid grid-cols-[1fr_8rem_5rem] items-center gap-2 text-sm">
          <span>{i.name}<span className="text-[11px] text-slate-500"> {i.refLow ?? ""}{i.refLow != null || i.refHigh != null ? "–" : ""}{i.refHigh ?? ""}</span></span>
          <input className={inputCls} value={vals[i.id] ?? ""} onChange={(e) => setVals({ ...vals, [i.id]: e.target.value })} />
          <span className="text-xs text-slate-500">{i.unit ?? ""}</span>
        </label>
      ))}
      <ErrorBox error={err} />
      <Button onClick={save} loading={busy}><CheckCircle2 className="w-4 h-4" />Release results</Button>
    </div>
  );
}

export default function LabDashboard() {
  const info = useApi<StaffInfo>("/api/lab/staff");
  const kind = info.data?.me.kind;
  const [tab, setTab] = useState("home_today");
  const url = tab === "home_today" ? `/api/lab-orders?date=${clinicToday()}` : `/api/lab-orders?status=${tab}`;
  const orders = useApi<LabOrderView[]>(info.data ? url : null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pick, setPick] = useState<Record<string, string>>({});

  const act = async (id: string, path: string, json: unknown) => {
    setBusy(id + path); setErr(null);
    try { await api(`/api/lab-orders/${id}/${path}`, { method: "POST", json }); orders.reload(); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  };
  const collectors = (info.data?.staff ?? []).filter((s) => s.kind === "collector");

  const actions = (o: LabOrderView) => {
    const b = (path: string) => busy === o.id + path;
    return (
      <div className="flex flex-wrap items-center gap-2">
        {kind !== "collector" && o.mode === "home" && ["booked", "collector_assigned"].includes(o.status) && (
          <>
            <select aria-label="Collector for this home visit" className={inputCls + " w-56"} value={pick[o.id] ?? ""} onChange={(e) => setPick({ ...pick, [o.id]: e.target.value })}>
              <option value="">Choose collector…</option>
              {collectors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <Button variant="secondary" disabled={!pick[o.id]} loading={b("assign")} onClick={() => act(o.id, "assign", { collectorId: pick[o.id] })}><Truck className="w-4 h-4" />Assign</Button>
          </>
        )}
        {kind !== "technician" && o.status === "collector_assigned" && <Button variant="secondary" loading={b("status")} onClick={() => act(o.id, "status", { to: "on_the_way" })}><Truck className="w-4 h-4" />On the way</Button>}
        {((o.mode === "home" && o.status === "on_the_way") || (o.mode === "in_lab" && o.status === "booked" && kind !== "collector")) && (
          <Button variant="secondary" loading={b("status")} onClick={() => act(o.id, "status", { to: "sample_collected" })}><TestTube className="w-4 h-4" />Sample collected</Button>
        )}
        {kind !== "collector" && o.status === "sample_collected" && <Button variant="secondary" loading={b("status")} onClick={() => act(o.id, "status", { to: "processing" })}>Start processing</Button>}
        {kind !== "collector" && ["booked", "collector_assigned", "on_the_way"].includes(o.status) && (
          <Button variant="ghost" className="text-rose-700" onClick={() => { const r = window.prompt("Reason for cancelling?"); if (r) act(o.id, "cancel", { reason: r }); }}>Cancel</Button>
        )}
        {kind !== "collector" && o.status === "processing" && <div className="w-full"><Results order={o} onDone={orders.reload} /></div>}
      </div>
    );
  };

  if (info.loading) return <Loading />;
  if (info.error) return <ErrorBox error={info.error} />;
  return (
    <div className="space-y-6">
      <PageHeader
        title={`${info.data!.lab.nameAr ?? info.data!.lab.name}`}
        subtitle={kind === "collector" ? "زياراتك المنزلية: العنوان ورقم المريض بيظهروا بس للزيارات المتحددة لك." : "Bookings, home visits, collectors and results for this lab."}
      />
      <div className="flex flex-wrap gap-2">
        {TABS.filter((t) => kind !== "collector" || ["home_today", "collector_assigned", "on_the_way", "sample_collected"].includes(t.key)).map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)} className={cn("px-3 py-1.5 rounded-full text-xs font-medium", tab === t.key ? "bg-violet-600 text-white" : "bg-white border border-slate-200 text-slate-600")}>{t.label}</button>
        ))}
      </div>
      <ErrorBox error={orders.error ?? err} />
      {orders.loading ? <Loading /> : !(orders.data ?? []).length ? (
        <Card><Empty><ClipboardList className="w-6 h-6 mx-auto mb-2 text-slate-300" />Nothing here.</Empty></Card>
      ) : (orders.data ?? []).map((o) => <LabOrderCard key={o.id} order={o} showPatient actions={actions(o)} />)}
    </div>
  );
}
