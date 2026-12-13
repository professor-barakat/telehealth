"use client";

import React from "react";
import Link from "next/link";
import { CalendarPlus, Video, Bell, Check, AlertTriangle, ClipboardList, MessageCircleHeart, FileText, Stethoscope } from "lucide-react";
import { api, useApi } from "@/lib/api";
import { formatDate, formatTime, formatDateTime, getStatusColor } from "@/lib/utils";
import { Badge, Card, Empty, ErrorBox, Loading, PageHeader, Button } from "@/components/ui";
import { useLang } from "@/components/shared/AppShell";

interface Overview {
  name: string;
  upcoming: { id: string; scheduledAt: string; status: string; doctorName: string; doctorSpecialty: string; hasIntake: boolean }[];
  reminders: { id: string; title: string; message: string; dueAt: string; kind: string }[];
  vitalAlerts: { code: string; level: string; message: string; messageAr: string }[];
  documents: number;
  lastVisit: { date: string; doctorName: string; summary: { summaryAr: string; medicationsAr: string[]; warningSignsAr: string[] } | null } | null;
}

export default function PatientDashboard() {
  const { t } = useLang();
  const { data, error, loading, reload } = useApi<Overview>("/api/patient/overview");
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  if (!data) return null;

  const done = async (id: string) => { await api(`/api/reminders/${id}`, { method: "PATCH" }); reload(); };
  const next = data.upcoming[0];

  return (
    <div className="space-y-6">
      <PageHeader title={t(`Welcome, ${data.name.split(" ")[0]}`, `أهلًا ${data.name.split(" ")[0]}`)} subtitle={t("Your care at a glance", "صحتك في نظرة واحدة")}>
        <Link href="/patient/appointments"><Button><CalendarPlus className="w-4 h-4" />{t("Book appointment", "احجز ميعاد")}</Button></Link>
      </PageHeader>

      {data.vitalAlerts.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4" dir="rtl">
          <p className="font-semibold text-amber-900 flex items-center gap-2 mb-2"><AlertTriangle className="w-4 h-4" />تنبيه على قراءاتك</p>
          <ul className="text-sm text-amber-900 space-y-1 list-disc ps-5">
            {data.vitalAlerts.map((a, i) => <li key={i}>{a.messageAr}</li>)}
          </ul>
          <p className="text-xs text-amber-800 mt-2">لو حاسس بأعراض شديدة روح أقرب طوارئ. وإلا احجز متابعة مع دكتورك.</p>
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-6">
        <Card title={t("Next appointment", "الميعاد الجاي")} icon={<Stethoscope className="w-4 h-4 text-emerald-600" />} className="lg:col-span-2">
          {!next ? (
            <Empty>{t("No upcoming appointments.", "مفيش مواعيد جاية.")}</Empty>
          ) : (
            <div className="space-y-4">
              {data.upcoming.map((a) => (
                <div key={a.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b last:border-0 border-slate-100 pb-3 last:pb-0">
                  <div>
                    <div className="flex items-center gap-2"><p className="font-semibold text-slate-900">{a.doctorName}</p><Badge className={getStatusColor(a.status)}>{a.status}</Badge></div>
                    <p className="text-xs text-slate-500">{a.doctorSpecialty} · {formatDate(a.scheduledAt)} {formatTime(a.scheduledAt)}</p>
                  </div>
                  <div className="flex gap-2">
                    {!a.hasIntake && <Link href={`/patient/intake?appointment=${a.id}`}><Button variant="secondary"><ClipboardList className="w-4 h-4" />{t("Fill intake", "املأ الشكوى")}</Button></Link>}
                    <Link href={`/patient/consultation?appointment=${a.id}`}><Button><Video className="w-4 h-4" />{t("Join", "ادخل الكشف")}</Button></Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title={t("Reminders", "التذكيرات")} icon={<Bell className="w-4 h-4 text-amber-600" />}>
          {data.reminders.length === 0 ? <Empty>{t("Nothing due.", "مفيش حاجة دلوقتي.")}</Empty> : (
            <ul className="space-y-2" dir="rtl">
              {data.reminders.map((r) => (
                <li key={r.id} className="flex items-start justify-between gap-2 rounded-lg bg-slate-50 p-2.5">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{r.title}</p>
                    <p className="text-xs text-slate-600">{r.message}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5" dir="ltr">{formatDateTime(r.dueAt)}</p>
                  </div>
                  <button onClick={() => done(r.id)} className="p-1.5 rounded-md bg-emerald-100 text-emerald-700 hover:bg-emerald-200" title="Done"><Check className="w-4 h-4" /></button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <Card title="ملخص آخر زيارة" icon={<FileText className="w-4 h-4 text-blue-600" />} className="lg:col-span-2">
          {!data.lastVisit?.summary ? <Empty>لسه مفيش زيارات موقّعة من الدكتور.</Empty> : (
            <div dir="rtl" className="space-y-2 text-sm text-slate-800">
              <p className="text-xs text-slate-500">{data.lastVisit.doctorName} · {formatDate(data.lastVisit.date)}</p>
              <p className="leading-relaxed">{data.lastVisit.summary.summaryAr}</p>
              {data.lastVisit.summary.medicationsAr.length > 0 && <ul className="list-disc ps-5 text-slate-700">{data.lastVisit.summary.medicationsAr.map((m, i) => <li key={i}>{m}</li>)}</ul>}
              <Link href="/patient/history" className="text-xs text-blue-600 font-medium">السجل الكامل ←</Link>
            </div>
          )}
        </Card>
        <Card title="عندك سؤال عن علاجك؟" icon={<MessageCircleHeart className="w-4 h-4 text-indigo-600" />}>
          <p className="text-sm text-slate-600 mb-3" dir="rtl">المساعد الذكي بيجاوبك من ملاحظات دكتورك والروشتة بس، وبينبهك لو محتاج طوارئ.</p>
          <Link href="/patient/assistant"><Button variant="ai" className="w-full">اسأل المساعد</Button></Link>
        </Card>
      </div>
    </div>
  );
}
