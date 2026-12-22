"use client";

// T-036: AI monitor v2. Health per service, circuit state, prompt versions, token use and the
// metadata of each output (never its clinical content), with filters.
import React, { useState } from "react";
import { useLang } from "@/components/shared/AppShell";
import { Cpu, ShieldAlert, Zap } from "lucide-react";
import { useApi } from "@/lib/api";
import { cn, formatDateTime, getStatusColor } from "@/lib/utils";
import { Badge, Card, Empty, ErrorBox, Loading, PageHeader, inputCls } from "@/components/ui";

interface Out {
  id: string; serviceType: string; status: string; provider: string; model: string; confidence: number | null; reviewStatus: string;
  error: string | null; latencyMs: number | null; createdAt: string; promptVersion: string | null; fallbackUsed: boolean; redactions: number; guardrailFlags: unknown[] | null;
}
interface Health {
  serviceType: string; calls: number; failed: number; fallback: number; avgConfidence: number | null; lowConfidence: number;
  reviewed: number; approved: number; edited: number; rejected: number; p50LatencyMs: number | null; p90LatencyMs: number | null;
  flagged: number; redactions: number; promptVersions: string[];
}
interface Resp {
  provider: string; model: string; days: number;
  circuit: { state: string; recentFailures: number; openedAt: number | null };
  prompts: { serviceType: string; version: string; firstSeen: string; chars: number }[];
  health: Health[];
  tokens: Record<string, Record<string, number>>;
  outputs: Out[];
}

const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : "—");
const ms = (v: number | null) => (v == null ? "—" : v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${v} ms`);

export default function AIMonitor() {
  const { t } = useLang();
  const [f, setF] = useState({ status: "", service: "", review: "", fallback: false, days: "30" });
  const qs = new URLSearchParams({ days: f.days, ...(f.status && { status: f.status }), ...(f.service && { service: f.service }), ...(f.review && { review: f.review }), ...(f.fallback && { fallback: "1" }) });
  const { data, error, loading } = useApi<Resp>(`/api/admin/ai?${qs}`);
  const services = data?.health.map((h) => h.serviceType) ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title={t("AI monitor", "خدمات الذكاء الاصطناعي")} subtitle={t("Health of each AI service and the metadata of every output. Clinical content is never shown here.", "حالة كل خدمة AI وبيانات كل مخرج. المحتوى الطبي نفسه مش بيظهر هنا.")} />
      <div className="rounded-2xl border border-brand-200 bg-brand-50 p-4 text-sm text-brand-800 flex items-start gap-2"><ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" /><p><b>{t("Fixed rule:", "قاعدة ثابتة:")}</b> {t("no AI output reaches a patient before a doctor approves it. It can't be switched off here.", "مفيش أي مخرج من الذكاء الاصطناعي بيوصل للمريض قبل اعتماد الطبيب، ومينفعش تتقفل من هنا.")}</p></div>
      <ErrorBox error={error} />
      {data && (
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-[#C7CBFB] bg-[#F3F4FF] p-4 text-sm text-[#1E1B4B] flex items-start gap-2">
            <Cpu className="w-4 h-4 mt-0.5" /><div>Provider <b>{data.provider}</b> · model <b>{data.model}</b>{data.provider === "mock" && <p className="text-xs mt-1">Set ANTHROPIC_API_KEY to use Claude.</p>}</div>
          </div>
          <div className={cn("rounded-2xl border p-4 text-sm flex items-start gap-2", data.circuit.state === "closed" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-rose-200 bg-rose-50 text-rose-900")}>
            <Zap className="w-4 h-4 mt-0.5" /><div>Circuit <b>{data.circuit.state}</b> · {data.circuit.recentFailures} recent failure(s){data.circuit.state !== "closed" && <p className="text-xs mt-1">Services are answering from the rule-based fallback.</p>}</div>
          </div>
          <div className="rounded-2xl border border-line bg-white p-4 text-sm text-ink flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 mt-0.5" /><div><b>{data.health.reduce((s, h) => s + h.flagged, 0)}</b> outputs with guardrail flags · <b>{data.health.reduce((s, h) => s + h.redactions, 0)}</b> identifiers removed before sending, last {data.days} days</div>
          </div>
        </div>
      )}

      <Card title={`${t("Service health", "الخدمات")} | ${t("last", "آخر")} ${data?.days ?? f.days} ${t("days", "يوم")}`}>
        {loading && !data ? <Loading /> : !data?.health.length ? <Empty>{t("No AI calls in this period.", "مفيش طلبات AI في الفترة دي.")}</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-xs text-muted text-start bg-[#F7FAFB]">
                <th className="text-start py-2 px-1">{t("Service", "الخدمة")}</th><th className="text-start">{t("Calls", "مرات الاستخدام")}</th><th className="text-start">{t("Failed", "فشل")}</th><th className="text-start">{t("Fallback", "بديل محلي")}</th>
                <th className="text-start">{t("Avg conf.", "متوسط الثقة")}</th><th className="text-start">{t("Reviewed", "اتراجع")}</th><th className="text-start">{t("Edited", "اتعدل")}</th><th className="text-start">{t("Rejected", "اترفض")}</th>
                <th className="text-start">p50 / p90</th><th className="text-start">Flags</th><th className="text-start">Tokens (cached)</th>
              </tr></thead>
              <tbody>{data.health.map((h) => {
                const t = data.tokens[h.serviceType];
                const tokensIn = t ? (t.input ?? 0) + (t.cacheRead ?? 0) + (t.cacheWrite ?? 0) : 0;
                return (
                  <tr key={h.serviceType} className="border-t border-slate-100">
                    <td className="py-2 font-medium">{h.serviceType}</td>
                    <td>{h.calls}</td>
                    <td className={cn(h.failed && "text-rose-700 font-semibold")}>{h.failed} <span className="text-xs text-muted">{pct(h.failed, h.calls)}</span></td>
                    <td className={cn(h.fallback && "text-amber-700")}>{pct(h.fallback, h.calls)}</td>
                    <td className={cn(h.avgConfidence != null && h.avgConfidence < 0.5 && "text-rose-600 font-semibold")}>{h.avgConfidence != null ? `${Math.round(h.avgConfidence * 100)}%` : "—"}{h.lowConfidence > 0 && <span className="block text-[10px] text-muted">{h.lowConfidence} below 50%</span>}</td>
                    <td>{pct(h.reviewed, h.calls)}</td>
                    <td>{pct(h.edited, h.reviewed)}</td>
                    <td className={cn(h.rejected && "text-rose-700")}>{pct(h.rejected, h.reviewed)}</td>
                    <td className="text-xs">{ms(h.p50LatencyMs)} / {ms(h.p90LatencyMs)}</td>
                    <td>{h.flagged || "—"}</td>
                    <td className="text-xs">{t ? <>{tokensIn.toLocaleString()} in · {(t.output ?? 0).toLocaleString()} out<span className="block text-[10px] text-muted">{pct(t.cacheRead ?? 0, tokensIn)} from cache</span></> : "—"}</td>
                  </tr>
                );
              })}</tbody>
            </table>
            <p className="text-xs text-muted mt-2">Edited and rejected are shares of reviewed drafts. Token counts are since this server started.</p>
          </div>
        )}
      </Card>

      {data && data.prompts.length > 0 && (
        <Card title={t("Prompt versions in use", "نسخ التعليمات المستخدمة")}>
          <ul className="text-xs text-muted grid sm:grid-cols-2 gap-1">{data.prompts.map((p) => <li key={p.version}><code>{p.version}</code> · {p.chars} chars · since {formatDateTime(p.firstSeen)}</li>)}</ul>
        </Card>
      )}

      <Card title={t("Outputs", "المخرجات")}>
        <div className="flex flex-wrap items-end gap-2 mb-4 text-xs">
          <select aria-label="Service" className={inputCls + " !w-auto"} value={f.service} onChange={(e) => setF({ ...f, service: e.target.value })}><option value="">{t("All services", "كل الخدمات")}</option>{services.map((s) => <option key={s}>{s}</option>)}</select>
          <select aria-label="Status" className={inputCls + " !w-auto"} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="">{t("Any status", "أي حالة")}</option><option>completed</option><option>failed</option></select>
          <select aria-label="Review" className={inputCls + " !w-auto"} value={f.review} onChange={(e) => setF({ ...f, review: e.target.value })}><option value="">{t("Any review", "أي مراجعة")}</option><option>pending</option><option>approved</option><option>edited</option><option>rejected</option></select>
          <select aria-label="Period" className={inputCls + " !w-auto"} value={f.days} onChange={(e) => setF({ ...f, days: e.target.value })}><option value="7">7 {t("days", "أيام")}</option><option value="30">30 {t("days", "يوم")}</option><option value="90">90 {t("days", "يوم")}</option></select>
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={f.fallback} onChange={(e) => setF({ ...f, fallback: e.target.checked })} />{t("Fallback only", "البديل المحلي بس")}</label>
        </div>
        {loading && !data ? <Loading /> : !data?.outputs.length ? <Empty>{t("No outputs match.", "مفيش نتايج مطابقة.")}</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-xs text-muted"><th className="text-start py-2">{t("Time", "الوقت")}</th><th className="text-start">{t("Service", "الخدمة")}</th><th className="text-start">{t("Status", "الحالة")}</th><th className="text-start">{t("Model", "النموذج")}</th><th className="text-start">{t("Confidence", "الثقة")}</th><th className="text-start">{t("Review", "المراجعة")}</th><th className="text-start">{t("Latency", "الوقت المستغرق")}</th><th className="text-start">{t("Prompt", "التعليمات")}</th><th className="text-start">{t("Notes", "ملاحظات")}</th></tr></thead>
              <tbody>{data.outputs.map((o) => (
                <tr key={o.id} className="border-t border-slate-100">
                  <td className="py-2 text-xs whitespace-nowrap">{formatDateTime(o.createdAt)}</td>
                  <td>{o.serviceType}</td>
                  <td><Badge className={getStatusColor(o.status)}>{o.status}</Badge>{o.error && <span className="block text-[10px] text-rose-600">{o.error}</span>}</td>
                  <td className="text-xs">{o.model}</td>
                  <td className={cn("text-xs", o.confidence != null && o.confidence < 0.5 && "text-rose-600 font-semibold")}>{o.confidence != null ? `${Math.round(o.confidence * 100)}%` : "—"}</td>
                  <td><Badge className={getStatusColor(o.reviewStatus)}>{o.reviewStatus}</Badge></td>
                  <td className="text-xs">{ms(o.latencyMs)}</td>
                  <td className="text-[10px] text-muted"><code>{o.promptVersion?.split("@")[1] ?? "—"}</code></td>
                  <td className="text-[10px] space-x-1">
                    {o.fallbackUsed && <Badge className="bg-amber-100 text-amber-800">fallback</Badge>}
                    {Array.isArray(o.guardrailFlags) && o.guardrailFlags.length > 0 && <Badge className="bg-rose-100 text-rose-800">{o.guardrailFlags.length} flag(s)</Badge>}
                    {o.redactions > 0 && <Badge className="bg-slate-100 text-slate-700">{o.redactions} removed</Badge>}
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
