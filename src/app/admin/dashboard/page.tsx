"use client";

import React from "react";
import { Cpu, FileSearch } from "lucide-react";
import { useApi } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import { Card, ErrorBox, Loading, PageHeader, Stat, TableScroll } from "@/components/ui";
import { KpiPanel } from "@/components/admin/KpiPanel";
import { useLang } from "@/components/shared/AppShell";

interface Stats {
  patients: number; doctors: number; aptsToday: number; completedToday: number; aiTotal: number; aiFailed: number; overrides: number; escalations: number;
  aiByService: { serviceType: string; count: number; avgConfidence: number | null; avgLatencyMs: number | null }[];
  soapReview: Record<string, number>;
  recentAudit: { id: string; action: string; resource: string; details: string | null; userName: string; createdAt: string }[];
}

// Operations dashboard, built from the a-dashboard (web) and am-dashboard (phone) screen designs.
export default function AdminDashboard() {
  const { t, date } = useLang();
  const { data, error, loading } = useApi<Stats>("/api/admin/stats");
  if (loading) return <Loading />;
  if (error || !data) return <ErrorBox error={error} />;
  const totalReviewed = Object.values(data.soapReview).reduce((a, b) => a + b, 0);
  return (
    <div className="space-y-6">
      <PageHeader title={t("Operations dashboard", "لوحة التشغيل")} subtitle={`${date(new Date(), { weekday: "long", day: "numeric", month: "long" })} | ${t("live numbers from the database", "أرقام حية من قاعدة البيانات")}`} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Stat label={t("Appointments today", "مواعيد اليوم")} value={`${data.completedToday}/${data.aptsToday}`} note={t("completed / booked", "تمت / محجوزة")} tone="brand" href="/admin/departments" />
        <Stat label={t("Patients", "المرضى")} value={data.patients} href="/admin/patients" />
        <Stat label={t("Doctors", "الأطباء")} value={data.doctors} href="/admin/users" />
        <Stat label={t("AI outputs", "مخرجات الذكاء الاصطناعي")} value={data.aiTotal} tone="ai" href="/admin/ai-monitor" />
        <Stat label={t("AI failures", "أخطاء الذكاء الاصطناعي")} value={data.aiFailed} tone={data.aiFailed ? "warn" : "default"} href="/admin/ai-monitor" />
        <Stat label={t("Rx safety overrides", "تجاوزات تنبيه الروشتة")} value={data.overrides} tone={data.overrides ? "warn" : "default"} href="/admin/audit" />
        <Stat label={t("Chatbot escalations", "تحويلات من المساعد للطبيب")} value={data.escalations} />
        <Stat label={t("Drafts reviewed", "مسودات تمت مراجعتها")} value={totalReviewed} tone="ai" />
      </div>
      <KpiPanel />
      <div className="grid lg:grid-cols-2 gap-6">
        <Card title={t("AI services (quality oversight)", "خدمات الذكاء الاصطناعي ومراقبة الجودة")} icon={<Cpu className="w-4 h-4 text-indigo-600" />}>
          <TableScroll><table className="w-full text-sm">
            <thead><tr className="bg-[#F7FAFB] text-muted text-[13px]"><th scope="col" className="text-start px-2 py-2 font-semibold">{t("Service", "الخدمة")}</th><th scope="col" className="px-2 font-semibold">{t("Calls", "الطلبات")}</th><th scope="col" className="px-2 font-semibold">{t("Avg conf.", "متوسط الثقة")}</th><th scope="col" className="px-2 font-semibold">{t("Avg latency", "متوسط الوقت")}</th></tr></thead>
            <tbody>{data.aiByService.map((s) => <tr key={s.serviceType} className="border-t border-[#E8EEF1]"><td className="px-2 py-2 font-medium">{s.serviceType}</td><td className="text-center">{s.count}</td><td className="text-center">{s.avgConfidence != null ? `${Math.round(s.avgConfidence * 100)}%` : "—"}</td><td className="text-center">{s.avgLatencyMs != null ? `${Math.round(s.avgLatencyMs)} ms` : "—"}</td></tr>)}</tbody>
          </table></TableScroll>
          <p className="text-xs text-muted mt-3">{t("SOAP drafts reviewed", "مسودات الزيارة اللي اتراجعت")}: {totalReviewed} | {Object.entries(data.soapReview).map(([k, v]) => `${k}: ${v}`).join(" · ") || t("none yet", "لسه مفيش")}. {t("A high edited or rejected share means the drafts need prompt tuning.", "لو نسبة التعديل أو الرفض عالية، المسودات محتاجة ضبط.")}</p>
        </Card>
        <Card title={t("Recent activity", "آخر النشاط")} icon={<FileSearch className="w-4 h-4 text-muted" />}>
          <div className="divide-y divide-slate-100">{data.recentAudit.map((a) => <div key={a.id} className="py-2 text-sm"><p><b>{a.userName}</b> · {a.action} · {a.resource}</p><p className="text-xs text-muted">{a.details} · {formatDateTime(a.createdAt)}</p></div>)}</div>
        </Card>
      </div>
    </div>
  );
}
