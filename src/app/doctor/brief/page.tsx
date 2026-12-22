"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Sparkles, AlertTriangle, Video, RefreshCw, HelpCircle, FolderOpen } from "lucide-react";
import { api, useApi, useQueryParam } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import { useLang } from "@/components/shared/AppShell";
import { AIBox, AIMeta, Button, Card, Empty, ErrorBox, Loading, PageHeader, Sources, inputCls, type SourceRef } from "@/components/ui";

interface Apt { id: string; scheduledAt: string; status: string; patientName: string }
interface Cited { text: string; sourceIds: string[] }
interface BriefContent { intakeSummary: string; historySummary: string; keyFindings: Cited[]; riskFlags: Cited[]; suggestedQuestions: string[] }
interface BriefResp { patientName: string; patientId: string; scheduledAt: string; brief: { content: BriefContent; provider: string; model: string; confidence: number | null; sources: SourceRef[]; createdAt: string } | null }

export default function BriefPage() {
  const { t } = useLang();
  const q = useQueryParam("appointment");
  const apts = useApi<Apt[]>("/api/appointments");
  const options = (apts.data ?? []).filter((a) => ["scheduled", "confirmed", "in-progress"].includes(a.status));
  const [id, setId] = useState("");
  useEffect(() => { if (q) setId(q); else if (!id && options[0]) setId(options[0].id); }, [q, options, id]);
  const [data, setData] = useState<BriefResp | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = async () => {
    setBusy(true); setError(null);
    try { setData(await api<BriefResp>(`/api/doctor/brief/${id}`, { method: "POST" })); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  useEffect(() => {
    if (!id) return;
    setData(null); setError(null);
    api<BriefResp>(`/api/doctor/brief/${id}`).then(async (r) => {
      setData(r);
      if (!r.brief) await generate(); // first open → generate automatically
    }).catch((e) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const b = data?.brief?.content;
  const cite = (ids: string[]) => <Sources sources={(data?.brief?.sources ?? []).filter((s) => ids.includes(s.id))} />;
  const pct = data?.brief?.confidence == null ? null : Math.round(data.brief.confidence * 100);
  const initials = (data?.patientName ?? "").split(" ").map((w) => w[0]).slice(0, 2).join("");

  // Built from the d-precheck (web) and dm-precheck (phone) screen designs.
  return (
    <div className="space-y-5">
      <PageHeader title={t("Pre-visit summary", "ملخص ما قبل الكشف")} subtitle={t("AI summary of intake, history, labs and risk flags. Every item shows its source.", "ملخص AI من المحادثة والتاريخ المرضي والتحاليل، وكل نقطة عليها مصدرها")}>
        <select aria-label={t("Appointment", "الموعد")} className={inputCls + " w-72"} value={id} onChange={(e) => setId(e.target.value)}>
          {options.map((a) => <option key={a.id} value={a.id}>{a.patientName} | {formatDateTime(a.scheduledAt)}</option>)}
        </select>
      </PageHeader>
      <ErrorBox error={error} />
      {!id ? <Empty>{t("No upcoming appointments.", "مفيش مواعيد جاية.")}</Empty> : !b ? <Loading label={t("Writing the summary…", "بنكتب الملخص…")} /> : (
        <>
          <div className="bg-white rounded-2xl border border-line p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4">
            <span className="w-14 h-14 rounded-full bg-brand-100 text-brand-700 text-lg font-bold flex items-center justify-center shrink-0">{initials}</span>
            <div className="min-w-0 flex-1">
              <p className="text-lg font-bold text-ink">{data?.patientName}</p>
              <p className="text-[13px] text-muted">{t("Appointment", "الموعد")}: {data && formatDateTime(data.scheduledAt)}</p>
              {b.riskFlags.length > 0 && <div className="flex flex-wrap gap-1.5 mt-2">{b.riskFlags.slice(0, 3).map((f, i) => <span key={i} className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FEE4E2] text-[#B42318]">{f.text.length > 40 ? f.text.slice(0, 40) + "…" : f.text}</span>)}</div>}
            </div>
            <div className="flex flex-wrap gap-2">
              {data?.patientId && <Link href={`/doctor/patients?patient=${data.patientId}`}><Button variant="secondary"><FolderOpen className="w-4 h-4" />{t("Full file", "الملف الكامل")}</Button></Link>}
              <Link href={`/doctor/consultation?appointment=${id}`}><Button><Video className="w-4 h-4" />{t("Start the video call", "ابدأ مكالمة الفيديو")}</Button></Link>
            </div>
          </div>

          <AIBox className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold flex items-center gap-2"><Sparkles className="w-4 h-4 text-[#4F46E5]" />{t("Pre-visit summary", "ملخص ما قبل الكشف")}</h2>
              <AIMeta provider={data?.brief?.provider} model={data?.brief?.model} confidence={data?.brief?.confidence} />
            </div>
            <dl className="divide-y divide-[#DDE0FB] bg-white rounded-xl border border-[#DDE0FB]">
              <div className="p-3 sm:grid sm:grid-cols-[150px_1fr] gap-3"><dt className="text-[13px] font-bold text-[#4338CA]">{t("Main complaint", "الشكوى الرئيسية")}</dt><dd className="text-sm text-ink whitespace-pre-wrap">{b.intakeSummary}<span className="block text-xs text-[#4338CA] mt-1">{t("Source: the patient's words in the assistant chat", "المصدر: كلام المريض في محادثة المساعد")}</span></dd></div>
              {b.keyFindings.map((f, i) => <div key={i} className="p-3 sm:grid sm:grid-cols-[150px_1fr] gap-3"><dt className="text-[13px] font-bold text-[#4338CA]">{t("Finding", "ملاحظة")} {i + 1}</dt><dd className="text-sm text-ink">{f.text}{cite(f.sourceIds)}</dd></div>)}
              {b.riskFlags.length > 0 && <div className="p-3 sm:grid sm:grid-cols-[150px_1fr] gap-3"><dt className="text-[13px] font-bold text-[#B42318] flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" />{t("Danger signs", "علامات خطر")}</dt><dd><ul className="space-y-2">{b.riskFlags.map((f, i) => <li key={i} className="text-sm text-[#7A271A]">{f.text}{cite(f.sourceIds)}</li>)}</ul></dd></div>}
            </dl>
            <div className="flex flex-wrap gap-2">
              <Button variant="ai" onClick={generate} loading={busy}><RefreshCw className="w-4 h-4" />{t("Write the summary again", "اكتب الملخص من جديد")}</Button>
              {pct != null && pct < 60 && <span className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2">{t("Low confidence: check each point with the patient.", "الثقة قليلة: راجع كل نقطة مع المريض.")}</span>}
            </div>
          </AIBox>

          <div className="grid lg:grid-cols-2 gap-5">
            <Card title={<span className="flex items-center gap-2">{t("Medical history summary", "ملخص التاريخ المرضي")}<span className="px-2 py-0.5 rounded-full bg-[#4F46E5] text-white text-[11px]">AI</span></span>}>
              <p className="text-sm text-ink whitespace-pre-wrap leading-7">{b.historySummary}</p>
            </Card>
            {b.suggestedQuestions.length > 0 && (
              <Card title={t("Questions to ask", "أسئلة مقترحة للكشف")} icon={<HelpCircle className="w-4 h-4 text-muted" />}><ul className="list-disc ps-5 text-sm text-ink space-y-1.5">{b.suggestedQuestions.map((q, i) => <li key={i}>{q}</li>)}</ul></Card>
            )}
          </div>
        </>
      )}
    </div>
  );
}
