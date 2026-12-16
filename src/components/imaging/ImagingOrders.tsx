"use client";
// T-087: imaging orders. The doctor orders a study and sees the safety warnings first;
// the patient sees what was ordered and how to prepare.
import React, { useState } from "react";
import { AlertTriangle, ScanLine, Plus, X, Link2 } from "lucide-react";
import { api, useApi } from "@/lib/api";
import { cn, formatDate } from "@/lib/utils";
import { IMAGING_MODALITIES, MODALITY_LABEL, type ImagingWarning, type Modality } from "@/lib/imaging";
import { Badge, Button, Card, Empty, ErrorBox, Field, Loading, inputCls } from "@/components/ui";

export interface ImagingOrderView {
  id: string; number: string; modality: Modality; bodyPart: string; clinicalQuestion: string; urgency: string; contrast: boolean;
  status: string; createdAt: string; cancelReason: string | null; doctorName: string; warnings: ImagingWarning[]; prep: string[];
  study: { id: string; description: string | null; studyDate: string; viewerUrl: string | null; reportText: string | null } | null;
}

const STATUS_CLS: Record<string, string> = {
  requested: "bg-brand-100 text-brand-800", done: "bg-amber-100 text-amber-800", reported: "bg-emerald-100 text-emerald-800", cancelled: "bg-slate-100 text-slate-500",
};
const STATUS_AR: Record<string, string> = { requested: "مطلوب", done: "اتعمل", reported: "التقرير جاهز", cancelled: "ملغي" };

export function WarningList({ warnings }: { warnings: ImagingWarning[] }) {
  if (!warnings.length) return null;
  return (
    // role="list" is on purpose: Safari drops list semantics from a list styled without bullets.
    // eslint-disable-next-line jsx-a11y/no-redundant-roles
    <ul className="space-y-1" role="list">
      {warnings.map((w) => (
        <li key={w.code} className={cn("text-sm flex items-start gap-1.5", w.level === "high" ? "text-red-700 font-semibold" : w.level === "caution" ? "text-amber-800" : "text-slate-600")}>
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden />
          <span>{w.message}</span>
        </li>
      ))}
    </ul>
  );
}

/** Doctor view on the patient page: order form + the patient's orders, with cancel and link-study. */
export function DoctorImagingOrders({ patientId, studies }: { patientId: string; studies: { id: string; modality: string; description: string | null; studyDate: string }[] }) {
  const list = useApi<ImagingOrderView[]>(`/api/imaging-orders?patientId=${encodeURIComponent(patientId)}`);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ modality: "CR" as Modality, bodyPart: "", clinicalQuestion: "", urgency: "routine", contrast: false });
  const [warnings, setWarnings] = useState<ImagingWarning[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const canContrast = form.modality === "CT" || form.modality === "MR";

  const set = (patch: Partial<typeof form>) => { setForm((f) => ({ ...f, ...patch })); setWarnings(null); };
  const check = async () => {
    setBusy("check"); setErr(null);
    try { setWarnings((await api<{ warnings: ImagingWarning[] }>("/api/imaging-orders/check", { method: "POST", json: { patientId, modality: form.modality, contrast: canContrast && form.contrast } })).warnings); }
    catch (x) { setErr((x as Error).message); } finally { setBusy(null); }
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (warnings === null) return check();
    setBusy("save"); setErr(null);
    try {
      await api("/api/imaging-orders", { method: "POST", json: { patientId, ...form, contrast: canContrast && form.contrast } });
      setOpen(false); setWarnings(null); setForm({ modality: "CR", bodyPart: "", clinicalQuestion: "", urgency: "routine", contrast: false }); list.reload();
    } catch (x) { setErr((x as Error).message); } finally { setBusy(null); }
  };
  const act = async (id: string, json: Record<string, string>) => {
    setBusy(id); setErr(null);
    try { await api(`/api/imaging-orders/${id}`, { method: "PATCH", json }); list.reload(); }
    catch (x) { setErr((x as Error).message); } finally { setBusy(null); }
  };
  const cancel = (id: string) => { const reason = window.prompt("Reason for cancelling?"); if (reason && reason.trim().length >= 2) void act(id, { action: "cancel", reason }); };
  const linked = new Set((list.data ?? []).map((o) => o.study?.id).filter(Boolean));

  return (
    <Card title="Imaging orders" icon={<ScanLine className="w-4 h-4 text-brand-600" />}
      actions={!open && <Button variant="secondary" className="!px-2 !py-1 text-xs" onClick={() => setOpen(true)}><Plus className="w-3.5 h-3.5" />Order imaging</Button>}>
      <ErrorBox error={err ?? list.error} />
      {open && (
        <form onSubmit={submit} className="mb-4 rounded-lg border border-slate-200 p-3 space-y-3">
          <div className="grid sm:grid-cols-3 gap-3">
            <Field label="Modality"><select className={inputCls} value={form.modality} onChange={(e) => set({ modality: e.target.value as Modality })}>{IMAGING_MODALITIES.map((m) => <option key={m} value={m}>{MODALITY_LABEL[m].en} ({m})</option>)}</select></Field>
            <Field label="Body part"><input className={inputCls} value={form.bodyPart} onChange={(e) => set({ bodyPart: e.target.value })} required minLength={2} maxLength={120} placeholder="e.g. Chest, Left knee" /></Field>
            <Field label="Urgency"><select className={inputCls} value={form.urgency} onChange={(e) => set({ urgency: e.target.value })}><option value="routine">Routine</option><option value="urgent">Urgent</option></select></Field>
          </div>
          <Field label="Clinical question"><textarea className={inputCls} rows={2} value={form.clinicalQuestion} onChange={(e) => set({ clinicalQuestion: e.target.value })} required minLength={3} maxLength={1000} placeholder="What should the study answer?" /></Field>
          {canContrast && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.contrast} onChange={(e) => set({ contrast: e.target.checked })} />With contrast</label>}
          {warnings !== null && (warnings.length ? <WarningList warnings={warnings} /> : <p className="text-sm text-emerald-700">No safety warnings from the record.</p>)}
          <div className="flex gap-2">
            <Button type="submit" loading={busy === "check" || busy === "save"}>{warnings === null ? "Check safety" : warnings.some((w) => w.level === "high") ? "Order anyway" : "Place order"}</Button>
            <Button type="button" variant="ghost" onClick={() => { setOpen(false); setWarnings(null); }}><X className="w-4 h-4" />Close</Button>
          </div>
        </form>
      )}
      {list.loading ? <Loading /> : !list.data?.length ? <Empty>No imaging orders.</Empty> : (
        <div className="divide-y divide-slate-100">
          {list.data.map((o) => (
            <div key={o.id} className="py-2 text-sm space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p><b>{MODALITY_LABEL[o.modality]?.en ?? o.modality}</b> · {o.bodyPart}{o.contrast && " · contrast"} <span className="text-xs text-slate-500">{o.number} · {formatDate(o.createdAt)}</span>{o.urgency === "urgent" && <Badge className="ms-2 bg-red-100 text-red-800">urgent</Badge>}</p>
                <Badge className={STATUS_CLS[o.status]}>{o.status}</Badge>
              </div>
              <p className="text-xs text-slate-600">{o.clinicalQuestion}</p>
              <WarningList warnings={o.warnings} />
              {o.study && <p className="text-xs text-slate-600">Study: {o.study.description ?? o.modality} · {formatDate(o.study.studyDate)}{o.study.reportText && <> · Report: {o.study.reportText}</>}</p>}
              {o.cancelReason && <p className="text-xs text-slate-500">Cancelled: {o.cancelReason}</p>}
              {o.status === "requested" && (
                <div className="flex flex-wrap items-center gap-2">
                  {studies.filter((s) => !linked.has(s.id)).length > 0 && (
                    <select aria-label="Link an arrived study" className={cn(inputCls, "!w-auto !py-1 text-xs")} defaultValue="" onChange={(e) => e.target.value && act(o.id, { action: "link", studyId: e.target.value })}>
                      <option value="">Link arrived study…</option>
                      {studies.filter((s) => !linked.has(s.id)).map((s) => <option key={s.id} value={s.id}>{s.modality} {s.description ?? ""} · {formatDate(s.studyDate)}</option>)}
                    </select>
                  )}
                  <Button variant="ghost" className="!px-2 !py-1 text-xs" loading={busy === o.id} onClick={() => cancel(o.id)}>Cancel</Button>
                  {busy === o.id && <Link2 className="w-3.5 h-3.5 text-slate-500" aria-hidden />}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

/** Patient view: what was ordered, its state, and the preparation notes in Arabic. */
export function PatientImagingOrders() {
  const list = useApi<ImagingOrderView[]>("/api/imaging-orders");
  if (list.loading) return <Loading />;
  if (!list.data?.length) return null;
  return (
    <Card title="طلبات الأشعة" icon={<ScanLine className="w-4 h-4 text-brand-600" />}>
      <ErrorBox error={list.error} />
      <div className="divide-y divide-slate-100" dir="rtl">
        {list.data.map((o) => (
          <div key={o.id} className="py-2 text-sm space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p><b>{MODALITY_LABEL[o.modality]?.ar ?? o.modality}</b> · {o.bodyPart}{o.contrast && " · بالصبغة"} <span className="text-xs text-slate-500">{o.number}</span></p>
              <Badge className={STATUS_CLS[o.status]}>{STATUS_AR[o.status] ?? o.status}</Badge>
            </div>
            <p className="text-xs text-slate-500">د. {o.doctorName} · {formatDate(o.createdAt)}</p>
            {o.status === "requested" && o.prep.length > 0 && <ul className="text-xs text-slate-600 list-disc ps-5">{o.prep.map((p) => <li key={p}>{p}</li>)}</ul>}
            {o.study?.reportText && <p className="text-xs text-slate-600">التقرير: {o.study.reportText}</p>}
          </div>
        ))}
      </div>
    </Card>
  );
}
