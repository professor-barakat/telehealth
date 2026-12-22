"use client";

// T-041 / T-115: organizations on the platform and what each still needs before it goes live.
import React, { useState } from "react";
import { useLang } from "@/components/shared/AppShell";
import { Building2, CheckCircle2, Circle, UserPlus } from "lucide-react";
import { api, useApi } from "@/lib/api";
import { Badge, Button, Card, Empty, ErrorBox, Field, Loading, PageHeader, inputCls } from "@/components/ui";

interface Step { key: string; label: string; done: boolean; required: boolean; hint: string }
interface Org { id: string; name: string; nameAr: string | null; type: "hospital" | "radiology_center" | "lab"; city: string | null; status: string; counts: { patients: number; tests: number; staff: number }; checklist: Step[]; ready: boolean }

const TYPE = { hospital: "Hospital", radiology_center: "Imaging center", lab: "Lab" } as const;
const COLOR: Record<string, string> = { active: "bg-emerald-100 text-emerald-800", onboarding: "bg-amber-100 text-amber-800", inactive: "bg-slate-200 text-slate-700" };

function Manager({ org, done }: { org: Org; done: () => void }) {
  const [f, setF] = useState({ name: "", email: "", password: "", phone: "" });
  const [err, setErr] = useState<string | null>(null);
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    try { await api(`/api/admin/tenants/${org.id}/staff`, { method: "POST", json: { ...f, kind: "manager", phone: f.phone || undefined } }); setF({ name: "", email: "", password: "", phone: "" }); done(); }
    catch (x) { setErr((x as Error).message); }
  };
  return (
    <form onSubmit={save} className="grid sm:grid-cols-4 gap-2 items-end mt-2">
      <input aria-label="Manager name" className={inputCls} placeholder="Manager name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <input aria-label="Email" className={inputCls} placeholder="Email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
      <input aria-label="First password (8+)" className={inputCls} placeholder="First password (8+)" type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
      <Button type="submit"><UserPlus className="w-4 h-4" />Create manager</Button>
      <div className="sm:col-span-4"><ErrorBox error={err} /></div>
    </form>
  );
}

function OrgRow({ org, done }: { org: Org; done: () => void }) {
  const [err, setErr] = useState<string | null>(null);
  const [city, setCity] = useState(org.city ?? "");
  const set = async (json: object) => {
    setErr(null);
    try { await api(`/api/admin/tenants/${org.id}`, { method: "PATCH", json }); done(); } catch (e) { setErr((e as Error).message); }
  };
  const needsManager = org.type === "lab" && org.checklist.some((s) => s.key === "manager" && !s.done);
  return (
    <div className="py-4 space-y-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <b>{org.name}</b>{org.nameAr && <span dir="rtl" className="text-muted">{org.nameAr}</span>}
        <Badge>{TYPE[org.type]}</Badge><Badge className={COLOR[org.status]}>{org.status}</Badge>
        <span className="text-xs text-muted">{org.type === "lab" ? `${org.counts.tests} tests · ${org.counts.staff} staff` : `${org.counts.patients} patients`}</span>
      </div>
      <ul className="grid sm:grid-cols-2 gap-1">
        {org.checklist.map((s) => (
          <li key={s.key} className="flex items-start gap-1.5" title={s.hint}>
            {s.done ? <CheckCircle2 className="w-4 h-4 text-brand-600 shrink-0" /> : <Circle className="w-4 h-4 text-muted shrink-0" />}
            <span>{s.label}{!s.required && <span className="text-muted"> (optional)</span>}{!s.done && <span className="block text-xs text-muted">{s.hint}</span>}</span>
          </li>
        ))}
      </ul>
      {!org.city && (
        <div className="flex gap-2"><input aria-label="City" className={inputCls + " sm:w-60"} placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} /><Button variant="secondary" disabled={city.trim().length < 2} onClick={() => set({ city })}>Save city</Button></div>
      )}
      {needsManager && <Manager org={org} done={done} />}
      <div className="flex gap-2">
        {org.status !== "active" && <Button disabled={!org.ready} onClick={() => set({ status: "active" })}>Go live</Button>}
        {org.status !== "inactive" && <Button variant="secondary" onClick={() => set({ status: "inactive" })}>Switch off</Button>}
      </div>
      <ErrorBox error={err} />
    </div>
  );
}

export default function Organizations() {
  const { t } = useLang();
  const { data, error, loading, reload } = useApi<Org[]>("/api/admin/tenants");
  const [f, setF] = useState({ name: "", nameAr: "", type: "lab", city: "" });
  const [err, setErr] = useState<string | null>(null);
  const create = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    try { await api("/api/admin/tenants", { method: "POST", json: { ...f, nameAr: f.nameAr || undefined } }); setF({ name: "", nameAr: "", type: "lab", city: "" }); reload(); }
    catch (x) { setErr((x as Error).message); }
  };
  return (
    <div className="space-y-6">
      <PageHeader title={t("Organizations", "المستشفيات والمراكز")} subtitle={t("Hospitals, imaging centers and labs. A new one starts in onboarding and can't take bookings or send data until it goes live. Switching one off stops its API keys at once.", "المستشفيات ومراكز الأشعة والمعامل. الجديد بيبدأ في التجهيز ومياخدش حجوزات لحد ما يتفعل، والإيقاف بيقفل مفاتيح الربط فوراً.")} />
      <ErrorBox error={error || err} />
      <Card title={t("Add an organization", "إضافة مستشفى أو مركز")} icon={<Building2 className="w-4 h-4 text-brand-600" />}>
        <form onSubmit={create} className="grid sm:grid-cols-5 gap-3 items-end">
          <Field label={t("Name", "الاسم")}><input className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Arabic name"><input className={inputCls} dir="rtl" value={f.nameAr} onChange={(e) => setF({ ...f, nameAr: e.target.value })} /></Field>
          <Field label={t("Type", "النوع")}><select className={inputCls} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}><option value="lab">Lab</option><option value="hospital">Hospital</option><option value="radiology_center">Imaging center</option></select></Field>
          <Field label="City"><input className={inputCls} value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></Field>
          <Button type="submit" disabled={f.name.trim().length < 2 || f.city.trim().length < 2}>Add</Button>
        </form>
      </Card>
      <Card title={t("All organizations", "كل المستشفيات والمراكز")}>
        {loading ? <Loading /> : !data?.length ? <Empty>None yet.</Empty> : <div className="divide-y divide-slate-100">{data.map((o) => <OrgRow key={o.id} org={o} done={reload} />)}</div>}
      </Card>
    </div>
  );
}
