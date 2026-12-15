"use client";

// T-041: the lab manager sets hours, home-visit rules, the test price list and the team.
import React, { useState } from "react";
import { FlaskConical, Settings, Users } from "lucide-react";
import { api, useApi } from "@/lib/api";
import { Badge, Button, Card, ErrorBox, Field, Loading, PageHeader, inputCls, TableScroll } from "@/components/ui";

interface S { address: string | null; phone: string | null; dayStart: string; dayEnd: string; workDays: number[]; homeVisits: boolean; homeVisitFeeEgp: number; areas: string[]; slotMinutes: number; visitsPerSlot: number }
interface T { id: string; code: string; loinc: string | null; name: string; nameAr: string; sampleType: string; priceEgp: number; turnaroundHours: number; fastingHours: number | null; homeCollection: boolean; active: boolean }
interface Me { me: { kind: string }; staff: { id: string; name: string; kind: string }[] }

const DAYS = ["الأحد", "الاتنين", "التلات", "الأربع", "الخميس", "الجمعة", "السبت"];
const EMPTY: S = { address: "", phone: "", dayStart: "07:00", dayEnd: "13:00", workDays: [0, 1, 2, 3, 4, 6], homeVisits: true, homeVisitFeeEgp: 100, areas: [], slotMinutes: 60, visitsPerSlot: 2 };
const NEW_TEST = { code: "", loinc: "", name: "", nameAr: "", sampleType: "blood", priceEgp: 0, turnaroundHours: 24, homeCollection: true, active: true };

function SettingsForm({ initial }: { initial: S }) {
  const [s, setS] = useState<S>(initial);
  const [areas, setAreas] = useState(initial.areas.join("، "));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(null);
    const list = areas.split(/[،,\n]/).map((a) => a.trim()).filter(Boolean);
    try { await api("/api/lab/settings", { method: "PUT", json: { ...s, address: s.address ?? "", phone: s.phone || undefined, areas: list } }); setMsg({ ok: true, text: "اتحفظ." }); }
    catch (x) { setMsg({ ok: false, text: (x as Error).message }); }
  };
  return (
    <form onSubmit={save} className="grid sm:grid-cols-2 gap-3">
      <Field label="العنوان"><input className={inputCls} value={s.address ?? ""} onChange={(e) => setS({ ...s, address: e.target.value })} /></Field>
      <Field label="تليفون المعمل"><input className={inputCls} dir="ltr" value={s.phone ?? ""} onChange={(e) => setS({ ...s, phone: e.target.value })} /></Field>
      <Field label="بيفتح"><input className={inputCls} type="time" value={s.dayStart} onChange={(e) => setS({ ...s, dayStart: e.target.value })} /></Field>
      <Field label="بيقفل"><input className={inputCls} type="time" value={s.dayEnd} onChange={(e) => setS({ ...s, dayEnd: e.target.value })} /></Field>
      <div className="sm:col-span-2 flex flex-wrap gap-3 text-sm">
        {DAYS.map((d, i) => (
          <label key={d} className="inline-flex items-center gap-1">
            <input type="checkbox" checked={s.workDays.includes(i)} onChange={(e) => setS({ ...s, workDays: e.target.checked ? [...s.workDays, i].sort() : s.workDays.filter((x) => x !== i) })} />{d}
          </label>
        ))}
      </div>
      <label className="sm:col-span-2 inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={s.homeVisits} onChange={(e) => setS({ ...s, homeVisits: e.target.checked })} />بنعمل زيارات منزلية</label>
      {s.homeVisits && (
        <>
          <Field label="المناطق اللي بنغطيها (افصل بفاصلة)"><input className={inputCls} value={areas} onChange={(e) => setAreas(e.target.value)} /></Field>
          <Field label="رسوم الزيارة (جنيه)"><input className={inputCls} type="number" min={0} value={s.homeVisitFeeEgp} onChange={(e) => setS({ ...s, homeVisitFeeEgp: Number(e.target.value) })} /></Field>
          <Field label="مدة الفترة (دقيقة)"><input className={inputCls} type="number" min={15} step={15} value={s.slotMinutes} onChange={(e) => setS({ ...s, slotMinutes: Number(e.target.value) })} /></Field>
          <Field label="عدد المندوبين في نفس الوقت"><input className={inputCls} type="number" min={1} value={s.visitsPerSlot} onChange={(e) => setS({ ...s, visitsPerSlot: Number(e.target.value) })} /></Field>
        </>
      )}
      <div className="sm:col-span-2 flex items-center gap-3">
        <Button type="submit">احفظ</Button>
        {msg && <span className={`text-sm ${msg.ok ? "text-emerald-700" : "text-rose-700"}`}>{msg.text}</span>}
      </div>
    </form>
  );
}

interface ImportSummary { rows: number; added: string[]; changed: { code: string; fields: { field: string; from: unknown; to: unknown }[] }[]; unchanged: number; errors: { line: number; code: string; problems: string[] }[]; applied: boolean }

/** T-041: download the list, edit it in Excel, upload it, check what changes, then save. */
function PriceListFile({ onSaved }: { onSaved: () => void }) {
  const [csv, setCsv] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [sum, setSum] = useState<ImportSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const send = async (text: string, apply: boolean) => {
    setBusy(true); setErr(null);
    try {
      const r = await api<ImportSummary>("/api/lab/tests/import", { method: "POST", json: { csv: text, apply } });
      setSum(r);
      if (r.applied) { onSaved(); setCsv(null); }
    } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 500_000) { setErr("الملف كبير، الحد 500 كيلوبايت."); return; }
    const text = await file.text();
    setFileName(file.name); setCsv(text); setSum(null);
    void send(text, false);
  };
  return (
    <div className="rounded-lg border border-dashed border-slate-300 p-3 space-y-2">
      <p className="text-sm font-medium">قائمة الأسعار كملف</p>
      <p className="text-xs text-slate-500">نزّل القائمة، عدّل الأسعار أو زوّد تحاليل في Excel، واحفظها CSV، وارفعها. هتشوف التغييرات قبل ما تتحفظ. التحاليل اللي مش في الملف بتفضل زي ما هي.</p>
      <div className="flex flex-wrap items-center gap-2">
        <a href="/api/lab/tests?format=csv"><Button type="button" variant="secondary">نزّل القائمة</Button></a>
        <label className="inline-flex items-center gap-2 px-3 py-2 text-sm rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50 focus-within:ring-2 focus-within:ring-blue-500">
          ارفع ملف CSV<input type="file" accept=".csv,text/csv" className="sr-only" onChange={pick} />
        </label>
        {fileName && <span className="text-xs text-slate-500" dir="ltr">{fileName}</span>}
      </div>
      <ErrorBox error={err} />
      {sum && (
        <div className="text-sm space-y-1" aria-live="polite">
          <p>{sum.applied ? "اتحفظ: " : "لو حفظت: "}{sum.added.length} تحليل جديد، {sum.changed.length} اتغير، {sum.unchanged} زي ما هو{sum.errors.length ? `، و${sum.errors.length} سطر فيه مشكلة ومش هيتحفظ` : ""}.</p>
          {sum.changed.length > 0 && <ul className="text-xs text-slate-600 list-disc ps-5" dir="ltr">{sum.changed.slice(0, 20).map((c) => <li key={c.code}><b>{c.code}</b>: {c.fields.map((f) => `${f.field} ${String(f.from ?? "—")} → ${String(f.to ?? "—")}`).join(", ")}</li>)}{sum.changed.length > 20 && <li>…</li>}</ul>}
          {sum.errors.length > 0 && <ul className="text-xs text-rose-700 list-disc ps-5" dir="ltr">{sum.errors.slice(0, 20).map((e) => <li key={e.line}>Line {e.line}{e.code && ` (${e.code})`}: {e.problems.join("; ")}</li>)}{sum.errors.length > 20 && <li>…</li>}</ul>}
          {!sum.applied && csv && (sum.added.length > 0 || sum.changed.length > 0) && <Button type="button" loading={busy} onClick={() => send(csv, true)}>احفظ التغييرات</Button>}
        </div>
      )}
    </div>
  );
}

function Tests({ manager }: { manager: boolean }) {
  const { data, error, loading, reload } = useApi<T[]>("/api/lab/tests");
  const [f, setF] = useState(NEW_TEST);
  const [err, setErr] = useState<string | null>(null);
  const save = async (json: object) => {
    setErr(null);
    try { await api("/api/lab/tests", { method: "PUT", json }); setF(NEW_TEST); reload(); } catch (x) { setErr((x as Error).message); }
  };
  const toJson = (t: T) => ({ code: t.code, loinc: t.loinc ?? undefined, name: t.name, nameAr: t.nameAr, sampleType: t.sampleType, priceEgp: t.priceEgp, turnaroundHours: t.turnaroundHours, fastingHours: t.fastingHours ?? undefined, homeCollection: t.homeCollection, active: t.active });
  return (
    <div className="space-y-3">
      <ErrorBox error={error || err} />
      {loading ? <Loading /> : (
        <TableScroll><table className="w-full text-sm">
          <thead><tr className="text-xs text-slate-500"><th className="text-start">الكود</th><th className="text-start">التحليل</th><th>السعر</th><th>النتيجة بعد</th><th /></tr></thead>
          <tbody>
            {(data ?? []).map((t) => (
              <tr key={t.id} className={`border-t border-slate-100 ${t.active ? "" : "opacity-50"}`}>
                <td dir="ltr" className="py-1.5 text-start">{t.code}</td>
                <td>{t.nameAr} <span className="text-xs text-slate-500" dir="ltr">{t.name}</span></td>
                <td className="text-center">{t.priceEgp} ج</td>
                <td className="text-center">{t.turnaroundHours} س</td>
                <td className="text-end">{manager && <button className="text-xs text-blue-600 hover:underline" onClick={() => save({ ...toJson(t), active: !t.active })}>{t.active ? "إيقاف" : "تشغيل"}</button>}</td>
              </tr>
            ))}
          </tbody>
        </table></TableScroll>
      )}
      {manager && (
        <form onSubmit={(e) => { e.preventDefault(); save({ ...f, loinc: f.loinc || undefined }); }} className="grid sm:grid-cols-6 gap-2 items-end">
          <input aria-label="Code" className={inputCls} dir="ltr" placeholder="Code" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} />
          <input aria-label="LOINC" className={inputCls} dir="ltr" placeholder="LOINC" value={f.loinc} onChange={(e) => setF({ ...f, loinc: e.target.value })} />
          <input aria-label="الاسم بالعربي" className={inputCls} placeholder="الاسم بالعربي" value={f.nameAr} onChange={(e) => setF({ ...f, nameAr: e.target.value })} />
          <input aria-label="English name" className={inputCls} dir="ltr" placeholder="English name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <input aria-label="السعر" className={inputCls} type="number" min={0} placeholder="السعر" value={f.priceEgp || ""} onChange={(e) => setF({ ...f, priceEgp: Number(e.target.value) })} />
          <Button type="submit" disabled={!f.code || !f.name || !f.nameAr}>أضف أو عدّل</Button>
        </form>
      )}
      {manager && <PriceListFile onSaved={reload} />}
    </div>
  );
}

function Team({ info, reload }: { info: Me; reload: () => void }) {
  const [f, setF] = useState({ name: "", email: "", password: "", kind: "collector", phone: "" });
  const [err, setErr] = useState<string | null>(null);
  const add = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    try { await api("/api/lab/staff", { method: "POST", json: { ...f, phone: f.phone || undefined } }); setF({ name: "", email: "", password: "", kind: "collector", phone: "" }); reload(); }
    catch (x) { setErr((x as Error).message); }
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">{info.staff.map((s) => <Badge key={s.id}>{s.name} · {s.kind}</Badge>)}</div>
      <form onSubmit={add} className="grid sm:grid-cols-6 gap-2 items-end">
        <input aria-label="الاسم" className={inputCls} placeholder="الاسم" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input aria-label="Email" className={inputCls} dir="ltr" type="email" placeholder="Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <input aria-label="كلمة سر أولى" className={inputCls} type="password" placeholder="كلمة سر أولى" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        <input aria-label="Mobile" className={inputCls} dir="ltr" placeholder="Mobile" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        <select aria-label="الوظيفة" className={inputCls} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="collector">مندوب سحب</option><option value="technician">فني</option><option value="manager">مدير</option></select>
        <Button type="submit">أضف</Button>
      </form>
      <ErrorBox error={err} />
    </div>
  );
}

export default function LabSettingsPage() {
  const info = useApi<Me>("/api/lab/staff");
  const settings = useApi<S | null>("/api/lab/settings");
  const manager = info.data?.me.kind === "manager";
  if (info.loading || settings.loading) return <Loading />;
  return (
    <div className="space-y-6" dir="rtl">
      <PageHeader title="إعدادات المعمل" subtitle={manager ? "المعمل مش هيظهر للمرضى غير بعد ما الإدارة تفعّله، والتفعيل محتاج العنوان والأسعار." : "مدير المعمل بس اللي يقدر يغيّر الحاجات دي."} />
      <ErrorBox error={info.error || settings.error} />
      {manager && <Card title="المواعيد والزيارات المنزلية" icon={<Settings className="w-4 h-4 text-violet-600" />}><SettingsForm initial={{ ...EMPTY, ...(settings.data ?? {}), areas: (settings.data?.areas as string[]) ?? [] }} /></Card>}
      <Card title="قائمة التحاليل والأسعار" icon={<FlaskConical className="w-4 h-4 text-violet-600" />}><Tests manager={manager} /></Card>
      {manager && info.data && <Card title="فريق المعمل" icon={<Users className="w-4 h-4 text-violet-600" />}><Team info={info.data} reload={info.reload} /></Card>}
    </div>
  );
}
