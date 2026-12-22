"use client";

import React, { useMemo, useState } from "react";
import { useLang } from "@/components/shared/AppShell";
import { FlaskConical, Home, Building2, Plus, X } from "lucide-react";
import { api, useApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import { clinicToday } from "@/lib/time";
import { matchToCatalog, homeEligible, orderTotal } from "@/lib/labs";
import { Button, Card, Empty, ErrorBox, Field, Loading, PageHeader, inputCls } from "@/components/ui";
import { LabOrderCard } from "@/components/labs/LabOrderCard";
import { PatientImagingOrders } from "@/components/imaging/ImagingOrders";
import type { LabOrderView, LabView } from "@/components/labs/types";

interface Slot { time: string; startsAt: string; free: number; available: boolean }

function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Choose a lab, then either go to the lab or book a home sample visit. */
function BookPanel({ order, labs, onDone }: { order: LabOrderView; labs: LabView[]; onDone: () => void }) {
  const [labId, setLabId] = useState("");
  const [mode, setMode] = useState<"in_lab" | "home">("home");
  const [date, setDate] = useState(addDays(clinicToday(), 1));
  const [time, setTime] = useState("");
  const [area, setArea] = useState("");
  const [address, setAddress] = useState("");
  const [addressNotes, setAddressNotes] = useState("");
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // what each lab would charge and whether it can come to the house
  const options = useMemo(() => labs.map((l) => {
    const m = matchToCatalog(order.items.map((i) => ({ code: i.requestedCode })), l.tests.map((t) => ({ ...t, active: true })));
    const home = l.homeVisits && homeEligible(m.matched.map((x) => x.test));
    return { lab: l, missing: m.missing, home, prices: m.matched.map((x) => x.test.priceEgp) };
  }), [labs, order.items]);
  const chosen = options.find((o) => o.lab.id === labId);
  const effectiveMode = chosen && !chosen.home ? "in_lab" : mode;
  const slots = useApi<Slot[]>(chosen && effectiveMode === "home" ? `/api/labs/${chosen.lab.id}/home-slots?date=${date}` : null);
  const total = chosen ? orderTotal(chosen.prices, effectiveMode, chosen.lab.homeVisitFeeEgp) : null;

  const book = async () => {
    if (!chosen) return;
    setBusy(true); setErr(null);
    try {
      await api(`/api/lab-orders/${order.id}/book`, {
        method: "POST",
        json: effectiveMode === "home"
          ? { labId, mode: "home", date, time, area, address, addressNotes: addressNotes || undefined, contactPhone: phone || undefined, addressConsent: consent }
          : { labId, mode: "in_lab", contactPhone: phone || undefined },
      });
      onDone();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-4 rounded-lg border border-brand-200 bg-brand-50/40 p-4" dir="rtl">
      <p className="text-sm font-semibold text-ink">اختار المعمل وطريقة سحب العينة</p>
      <div className="grid sm:grid-cols-2 gap-2">
        {options.map((o) => (
          <button key={o.lab.id} type="button" disabled={o.missing.length > 0} onClick={() => { setLabId(o.lab.id); setTime(""); setArea(""); }}
            className={cn("text-start rounded-lg border p-3 text-sm bg-white disabled:opacity-50", labId === o.lab.id ? "border-brand-500 ring-2 ring-brand-200" : "border-line")}>
            <p className="font-semibold">{o.lab.nameAr ?? o.lab.name}</p>
            <p className="text-xs text-muted">{o.lab.address}</p>
            {o.missing.length ? <p className="text-xs text-rose-700">مش بيعمل كل التحاليل</p> : (
              <p className="text-xs text-slate-700 mt-1">التحاليل {o.prices.reduce((a, b) => a + b, 0)} ج{o.home ? ` · زيارة منزلية ${o.lab.homeVisitFeeEgp} ج` : " · في المعمل بس"}</p>
            )}
          </button>
        ))}
      </div>
      {chosen && (
        <>
          <div className="flex gap-2">
            <Button type="button" variant={effectiveMode === "home" ? "primary" : "secondary"} disabled={!chosen.home} onClick={() => setMode("home")}><Home className="w-4 h-4" />زيارة منزلية</Button>
            <Button type="button" variant={effectiveMode === "in_lab" ? "primary" : "secondary"} onClick={() => setMode("in_lab")}><Building2 className="w-4 h-4" />هروح المعمل</Button>
          </div>
          {effectiveMode === "home" ? (
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="المنطقة"><select className={inputCls} value={area} onChange={(e) => setArea(e.target.value)}><option value="">اختار…</option>{chosen.lab.areas.map((a) => <option key={a} value={a}>{a}</option>)}</select></Field>
              <Field label="اليوم"><input type="date" className={inputCls} value={date} min={clinicToday()} onChange={(e) => { setDate(e.target.value); setTime(""); }} /></Field>
              <div className="sm:col-span-2">
                <span className="block text-xs font-medium text-slate-700 mb-1.5">الميعاد</span>
                {slots.loading ? <Loading /> : !slots.data?.length ? <p className="text-xs text-muted">مفيش زيارات في اليوم ده، جرّب يوم تاني.</p> : (
                  <div className="flex flex-wrap gap-2">{slots.data.map((s) => (
                    <button key={s.time} type="button" disabled={!s.available} onClick={() => setTime(s.time)}
                      className={cn("px-3 py-1.5 rounded-lg border text-xs", time === s.time ? "bg-brand-600 text-white border-brand-600" : "bg-white border-line", !s.available && "opacity-40 line-through")}>{s.time}</button>
                  ))}</div>
                )}
              </div>
              <Field label="العنوان بالتفصيل"><input className={inputCls} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="الشارع، رقم العمارة، الدور، الشقة" /></Field>
              <Field label="علامة مميزة (اختياري)"><input className={inputCls} value={addressNotes} onChange={(e) => setAddressNotes(e.target.value)} /></Field>
              <Field label="موبايل للتواصل (اختياري)"><input className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" /></Field>
              <label className="sm:col-span-2 flex items-start gap-2 text-xs text-slate-700">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5" />
                موافق إن المعمل ده يشوف عنواني ورقم موبايلي عشان الزيارة دي بس.
              </label>
            </div>
          ) : (
            <p className="text-xs text-muted">روح المعمل في أي وقت في مواعيد العمل. العنوان: {chosen.lab.address} · {chosen.lab.phone}</p>
          )}
          {order.items.some((i) => i.fastingHours) && <p className="text-xs text-amber-800">بعض التحاليل محتاجة صيام، شوف عدد الساعات جنب كل تحليل.</p>}
          {total && <p className="text-sm">الإجمالي: <b>{total.total} ج.م</b>{total.fee ? ` (منها ${total.fee} ج زيارة منزلية)` : ""}، الدفع في المعمل أو للمندوب.</p>}
          <ErrorBox error={err} />
          <Button onClick={book} loading={busy} disabled={effectiveMode === "home" && (!time || !area || !consent || address.trim().length < 8)}>تأكيد الحجز</Button>
        </>
      )}
    </div>
  );
}

function NewRequest({ onDone }: { onDone: () => void }) {
  const codes = useApi<{ code: string; name: string }[]>("/api/labs/test-codes");
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true); setErr(null);
    try { await api("/api/lab-orders", { method: "POST", json: { tests: picked.map((code) => ({ code })) } }); onDone(); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Card title="طلب تحاليل بنفسي" icon={<Plus className="w-4 h-4 text-brand-600" />}>
      {codes.loading ? <Loading /> : (
        <div className="flex flex-wrap gap-2 mb-4">{(codes.data ?? []).map((c) => (
          <button key={c.code} type="button" onClick={() => setPicked((p) => p.includes(c.code) ? p.filter((x) => x !== c.code) : [...p, c.code])}
            className={cn("px-3 py-1.5 rounded-full border text-xs", picked.includes(c.code) ? "bg-brand-600 text-white border-brand-600" : "bg-white border-line")}>{c.name}</button>
        ))}</div>
      )}
      <ErrorBox error={err} />
      <Button onClick={submit} loading={busy} disabled={!picked.length}>كمّل واختار المعمل</Button>
    </Card>
  );
}

export default function PatientLabsPage() {
  const { t } = useLang();
  const orders = useApi<LabOrderView[]>("/api/lab-orders");
  const labs = useApi<LabView[]>("/api/labs");
  const [showNew, setShowNew] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const cancel = async (o: LabOrderView) => {
    const reason = window.prompt("سبب الإلغاء؟");
    if (!reason) return;
    setBusy(o.id); setErr(null);
    try { await api(`/api/lab-orders/${o.id}/cancel`, { method: "POST", json: { reason } }); orders.reload(); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  };

  const list = orders.data ?? [];
  return (
    <div className="space-y-6">
      <PageHeader title={t("Lab tests", "التحاليل")} subtitle="اختار المعمل، وسحب العينة يكون في المعمل أو في البيت. النتيجة بتظهر هنا وفي سجلك الطبي.">
        <Button variant="secondary" onClick={() => setShowNew((s) => !s)}>{showNew ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}طلب جديد</Button>
      </PageHeader>
      {showNew && <NewRequest onDone={() => { setShowNew(false); orders.reload(); }} />}
      <ErrorBox error={orders.error ?? err} />
      {orders.loading ? <Loading /> : !list.length ? (
        <Card><Empty><FlaskConical className="w-6 h-6 mx-auto mb-2 text-slate-300" />مفيش طلبات تحاليل لسه.</Empty></Card>
      ) : list.map((o) => (
        <LabOrderCard key={o.id} order={o} actions={
          <>
            {o.status === "requested" && labs.data && <BookPanel order={o} labs={labs.data} onDone={orders.reload} />}
            {["requested", "booked", "collector_assigned"].includes(o.status) && (
              <Button variant="ghost" className="text-rose-700" loading={busy === o.id} onClick={() => cancel(o)}>إلغاء الطلب</Button>
            )}
          </>
        } />
      ))}
      <PatientImagingOrders />
    </div>
  );
}
