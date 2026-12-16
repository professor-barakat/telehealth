"use client";

// Patient home, built from the p-home screen design: greeting, next appointment card,
// "what do you need today" tiles, lab results and visit summary. Data: /api/patient/overview and /api/lab-orders.
import React from "react";
import Link from "next/link";
import { CalendarPlus, Video, Bell, Check, AlertTriangle, ClipboardList, MessageCircleHeart, FileText, FlaskConical, FolderHeart, Pill, ChevronLeft } from "lucide-react";
import { api, useApi } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import { Empty, ErrorBox, Loading } from "@/components/ui";
import { useLang } from "@/components/shared/AppShell";
import type { LabOrderView } from "@/components/labs/types";

interface Overview {
  name: string;
  upcoming: { id: string; scheduledAt: string; status: string; doctorName: string; doctorSpecialty: string; hasIntake: boolean }[];
  reminders: { id: string; title: string; message: string; dueAt: string; kind: string }[];
  vitalAlerts: { code: string; level: string; message: string; messageAr: string }[];
  documents: number;
  lastVisit: { date: string; doctorName: string; summary: { summaryAr: string; medicationsAr: string[]; warningSignsAr: string[] } | null } | null;
}

function initial(name: string) {
  return name.replace(/^(د\.|Dr\.?)\s*/i, "").trim().charAt(0) || "؟";
}

/** "in 25 minutes" / "بعد 25 دقيقة", or the date when it is more than a day away. */
function startsIn(iso: string, ar: boolean, date: (d: string, o?: Intl.DateTimeFormatOptions) => string) {
  const mins = Math.round((new Date(iso).getTime() - Date.now()) / 60000);
  if (mins <= 0) return ar ? "موعدك بدأ" : "Your visit has started";
  if (mins < 60) return ar ? `موعدك القادم يبدأ بعد ${mins} دقيقة` : `Your next visit starts in ${mins} min`;
  if (mins < 24 * 60) return ar ? `موعدك القادم بعد ${Math.round(mins / 60)} ساعة` : `Your next visit is in ${Math.round(mins / 60)} h`;
  return (ar ? "موعدك القادم " : "Your next visit ") + date(iso, { weekday: "long", day: "numeric", month: "long" });
}

export default function PatientDashboard() {
  const { t, ar, date } = useLang();
  const { data, error, loading, reload } = useApi<Overview>("/api/patient/overview");
  const labs = useApi<LabOrderView[]>("/api/lab-orders");
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  if (!data) return null;

  const done = async (id: string) => { await api(`/api/reminders/${id}`, { method: "PATCH" }); reload(); };
  const next = data.upcoming[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? t("Good morning", "صباح الخير") : t("Good evening", "مساء الخير");
  const ready = (labs.data ?? []).filter((o) => o.status === "resulted").slice(0, 2);
  const openLabs = (labs.data ?? []).filter((o) => !["resulted", "cancelled"].includes(o.status));

  const tiles = [
    { href: "/patient/intake", icon: <CalendarPlus className="w-6 h-6" />, title: t("Book a visit", "احجز كشف"), sub: t("Video or at the clinic", "فيديو أو في العيادة") },
    { href: "/patient/labs", icon: <FlaskConical className="w-6 h-6" />, title: t("Book lab tests", "حجز تحاليل"), sub: t("At the lab or at home", "في المعمل أو في البيت") },
    { href: "/patient/history", icon: <FolderHeart className="w-6 h-6" />, title: t("My medical file", "ملفي الطبي"), sub: t("Reports and results", "التقارير والنتائج") },
    { href: "/patient/history#prescriptions", icon: <Pill className="w-6 h-6" />, title: t("My prescriptions", "روشتاتي"), sub: t("Last visit and medicine times", "آخر زيارة ومواعيد الدواء") },
  ];

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div>
        <p className="text-sm text-muted">{greeting}</p>
        <h1 className="text-2xl font-bold text-ink">{data.name}</h1>
      </div>

      {data.vitalAlerts.length > 0 && (
        <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <p className="font-semibold text-amber-900 flex items-center gap-2 mb-2"><AlertTriangle className="w-4 h-4" />{t("About your readings", "تنبيه على قراءاتك")}</p>
          <ul className="text-sm text-amber-900 space-y-1 list-disc ps-5">
            {data.vitalAlerts.map((a, i) => <li key={i}>{ar ? a.messageAr : a.message}</li>)}
          </ul>
          <p className="text-xs text-amber-800 mt-2">{t("If you feel severe symptoms go to the nearest emergency department. Otherwise book a follow-up.", "لو حاسس بأعراض شديدة روح أقرب طوارئ. وإلا احجز متابعة مع دكتورك.")}</p>
        </div>
      )}

      {/* Next appointment: the teal card of the design */}
      {next ? (
        <section className="rounded-2xl bg-brand-600 text-white p-5 space-y-4" aria-label={t("Next appointment", "موعدك القادم")}>
          <p className="text-sm font-semibold text-brand-100">{startsIn(next.scheduledAt, ar, date)}</p>
          <div className="flex items-center gap-3">
            <span className="w-12 h-12 rounded-full bg-white/15 flex items-center justify-center text-lg font-bold shrink-0">{initial(next.doctorName)}</span>
            <div className="min-w-0">
              <p className="font-bold text-lg truncate">{next.doctorName}</p>
              <p className="text-sm text-brand-100">{next.doctorSpecialty} | {t("Video visit", "كشف فيديو")} | {date(next.scheduledAt, { weekday: "long", hour: "numeric", minute: "2-digit" })}</p>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            <Link href={`/patient/consultation?appointment=${next.id}`} className="flex items-center justify-center gap-2 min-h-12 rounded-xl bg-white text-brand-700 font-semibold hover:bg-brand-50">
              <Video className="w-5 h-5" />{t("Enter the waiting room", "ادخل غرفة الانتظار")}
            </Link>
            {!next.hasIntake && (
              <Link href={`/patient/intake?appointment=${next.id}`} className="flex items-center justify-center gap-2 min-h-12 rounded-xl border border-white/40 text-white font-semibold hover:bg-white/10">
                <ClipboardList className="w-5 h-5" />{t("Tell the doctor your complaint", "اكتب شكوتك للطبيب")}
              </Link>
            )}
          </div>
          {data.upcoming.length > 1 && (
            <Link href="/patient/appointments" className="block text-sm text-brand-100 hover:text-white">
              {t(`${data.upcoming.length - 1} more upcoming`, `عندك ${data.upcoming.length - 1} مواعيد تانية`)}
            </Link>
          )}
        </section>
      ) : (
        <section className="rounded-2xl border border-line bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="font-bold text-ink">{t("No upcoming appointments", "مفيش مواعيد جاية")}</p>
            <p className="text-sm text-muted">{t("Tell the assistant how you feel and pick a time.", "احكي للمساعد بتحس بإيه واختار ميعاد.")}</p>
          </div>
          <Link href="/patient/appointments" className="inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl bg-brand-600 text-white font-semibold hover:bg-brand-700"><CalendarPlus className="w-4 h-4" />{t("Book a visit", "احجز كشف")}</Link>
        </section>
      )}

      {/* What do you need today? */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-ink">{t("What do you need today?", "ماذا تحتاج اليوم؟")}</h2>
        <div className="grid grid-cols-2 gap-3">
          {tiles.map((x) => (
            <Link key={x.href} href={x.href} className="rounded-2xl border border-line bg-white p-4 flex flex-col gap-3 hover:border-brand-300">
              <span className="w-11 h-11 rounded-xl bg-brand-100 text-brand-600 flex items-center justify-center">{x.icon}</span>
              <span>
                <span className="block font-bold text-ink">{x.title}</span>
                <span className="block text-[13px] text-muted">{x.sub}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Lab results ready, and lab orders still open */}
      {(ready.length > 0 || openLabs.length > 0) && (
        <section className="space-y-2">
          {ready.map((o) => (
            <Link key={o.id} href="/patient/labs" className="flex items-center gap-3 rounded-2xl border border-line bg-white p-4 hover:border-brand-300">
              <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#DCFCE7] text-[#166534] shrink-0">{t("Ready", "جاهزة")}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-ink truncate">{t("Result:", "نتيجة:")} {o.items.map((i) => (ar ? i.nameAr : i.name)).join("، ")}</span>
                <span className="block text-[13px] text-muted">{(ar ? o.lab?.nameAr : null) ?? o.lab?.name ?? ""}{o.resultedAt ? ` | ${date(o.resultedAt, { day: "numeric", month: "long" })}` : ""}</span>
              </span>
              <ChevronLeft className="w-5 h-5 text-muted ltr:rotate-180 shrink-0" aria-hidden />
            </Link>
          ))}
          {openLabs.slice(0, 1).map((o) => (
            <Link key={o.id} href="/patient/labs" className="flex items-center gap-3 rounded-2xl border border-line bg-white p-4 hover:border-brand-300">
              <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FEF3C7] text-[#713F12] shrink-0">{ar ? o.statusLabel.ar : o.statusLabel.en}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-ink truncate">{t("Lab order", "طلب تحاليل")} {o.number}</span>
                <span className="block text-[13px] text-muted">{o.doctorName ?? ""}</span>
              </span>
              <ChevronLeft className="w-5 h-5 text-muted ltr:rotate-180 shrink-0" aria-hidden />
            </Link>
          ))}
        </section>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-line bg-white p-4 space-y-3">
          <h2 className="font-bold text-ink flex items-center gap-2"><Bell className="w-4 h-4 text-amber-600" />{t("Reminders", "التذكيرات")}</h2>
          {data.reminders.length === 0 ? <Empty>{t("Nothing due.", "مفيش حاجة دلوقتي.")}</Empty> : (
            <ul className="space-y-2">
              {data.reminders.map((r) => (
                <li key={r.id} className="flex items-start justify-between gap-2 rounded-xl bg-page p-3">
                  <div>
                    <p className="text-sm font-semibold text-ink">{r.title}</p>
                    <p className="text-xs text-muted">{r.message}</p>
                    <p className="text-[11px] text-muted mt-0.5" dir="ltr">{formatDateTime(r.dueAt)}</p>
                  </div>
                  <button onClick={() => done(r.id)} className="w-10 h-10 shrink-0 flex items-center justify-center rounded-xl bg-[#DCFCE7] text-[#166534] hover:bg-emerald-200" aria-label={t("Done", "تم")}><Check className="w-4 h-4" /></button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-white p-4 space-y-3">
          <h2 className="font-bold text-ink flex items-center gap-2"><FileText className="w-4 h-4 text-brand-600" />{t("Last visit summary", "ملخص آخر زيارة")}</h2>
          {!data.lastVisit?.summary ? <Empty>{t("No visit signed by a doctor yet.", "لسه مفيش زيارات موقّعة من الدكتور.")}</Empty> : (
            <div dir="rtl" className="space-y-2 text-sm text-ink">
              <p className="text-xs text-muted">{data.lastVisit.doctorName} · {date(data.lastVisit.date, { day: "numeric", month: "long" })}</p>
              <p className="leading-relaxed">{data.lastVisit.summary.summaryAr}</p>
              {data.lastVisit.summary.medicationsAr.length > 0 && <ul className="list-disc ps-5 text-muted">{data.lastVisit.summary.medicationsAr.map((m, i) => <li key={i}>{m}</li>)}</ul>}
              <Link href="/patient/history" className="text-sm text-brand-600 font-semibold">{t("Full file", "الملف الكامل")}</Link>
            </div>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-[#C7CBFB] bg-[#F3F4FF] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <MessageCircleHeart className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-[#1E1B4B]">{t("A question about your treatment?", "عندك سؤال عن علاجك؟")}</p>
            <p className="text-sm text-[#4338CA]">{t("The assistant answers only from your doctor's signed notes and prescription.", "المساعد بيجاوبك من ملاحظات دكتورك والروشتة بس، وبينبهك لو محتاج طوارئ.")}</p>
          </div>
        </div>
        <Link href="/patient/assistant" className="inline-flex items-center justify-center min-h-11 px-4 rounded-xl bg-white border border-[#C7CBFB] text-indigo-700 font-semibold hover:bg-indigo-50 shrink-0">{t("Ask the assistant", "اسأل المساعد")}</Link>
      </section>
    </div>
  );
}
