"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AlertTriangle, UserX, Sparkles, Video, FolderOpen, ChevronDown, ChevronUp, ListOrdered } from "lucide-react";
import { api, useApi } from "@/lib/api";
import { formatDate, formatTime } from "@/lib/utils";
import { Badge, Button, Card, Empty, ErrorBox, Loading, PageHeader, Stat } from "@/components/ui";
import { useLang } from "@/components/shared/AppShell";

interface Row {
  id: string; scheduledAt: string; status: string; checkedInAt: string | null; type: string; reason: string | null; isToday: boolean; queueDay: string;
  patientId: string; patientName: string; age: number; gender: string; allergies: string[]; hasIntake: boolean;
  triage: { urgency: string; specialty: string; redFlags: string[] } | null;
  risk: { score: number; level: "high" | "medium" | "low"; reasons: string[] };
  noShow: { probability: number; level: "high" | "medium" | "low"; factors: string[] };
}

interface Overbook { date: string; booked: number; freeSlots: number; expectedNoShows: number; suggestExtra: number }

// T-067: expected no-shows for the queue day, and a suggestion to add patients when the day is full.
function OverbookHint({ date }: { date: string }) {
  const { data } = useApi<Overbook>(`/api/doctor/overbooking?date=${date}`);
  if (!data || data.booked === 0 || data.expectedNoShows < 0.5) return null;
  return (
    <div className="rounded-2xl border border-purple-200 bg-purple-50 p-3 text-sm text-purple-900 flex items-start gap-2">
      <UserX className="w-4 h-4 mt-0.5 shrink-0" />
      <p>
        About <b>{data.expectedNoShows}</b> of {data.booked} patients on {data.date} may not come.
        {data.suggestExtra > 0 ? <> The day is full, so you could add <b>{data.suggestExtra}</b> extra booking{data.suggestExtra > 1 ? "s" : ""}.</> : data.freeSlots > 0 ? <> {data.freeSlots} slot{data.freeSlots > 1 ? "s are" : " is"} still free.</> : null}
        {" "}Likely no-shows get an extra reminder 3 hours before.
      </p>
    </div>
  );
}

const riskCls = { high: "bg-rose-100 text-rose-800", medium: "bg-amber-100 text-amber-800", low: "bg-emerald-100 text-emerald-800" };
const riskAr = { high: "عالي", medium: "متوسط", low: "منخفض" };

// Doctor's day, built from the d-dashboard (web) and dm-home (phone) screen designs:
// stat tiles, "start next visit", then the risk-sorted list (a table on wide screens, cards on phones).
export default function DoctorDashboard() {
  const { t, date } = useLang();
  const { data, error, loading, reload } = useApi<Row[]>("/api/doctor/queue");
  const [open, setOpen] = useState<string | null>(null);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  const today = (data ?? []).filter((r) => r.isToday);
  const upcoming = (data ?? []).filter((r) => !r.isToday);
  const markNoShow = async (id: string) => { await api(`/api/appointments/${id}`, { method: "PATCH", json: { status: "no-show" } }); reload(); };
  const next = today.find((r) => r.status !== "in-progress") ?? today[0];
  const isToday = today[0]?.queueDay === new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date());
  const typeLabel = (x: string) => (x === "video" ? t("Video", "فيديو") : x === "in-person" || x === "clinic" ? t("Clinic", "عيادة") : x);

  const status = (r: Row) =>
    r.status === "in-progress" ? { l: t("In the visit", "في الكشف"), c: "bg-brand-100 text-brand-700" }
    : r.checkedInAt ? { l: t("Waiting", "في الانتظار"), c: "bg-[#FEF3C7] text-[#713F12]" }
    : !r.hasIntake ? { l: t("Intake missing", "بيانات ناقصة"), c: "bg-slate-100 text-slate-700" }
    : { l: t("Confirmed", "مؤكد"), c: "bg-[#DCFCE7] text-[#166534]" };

  const badges = (r: Row) => (
    <span className="flex flex-wrap items-center gap-1.5">
      <Badge className={riskCls[r.risk.level]}>{t(`risk ${r.risk.level}`, `خطورة ${riskAr[r.risk.level]}`)} · {r.risk.score}</Badge>
      {r.triage && r.triage.urgency !== "routine" && <Badge className={r.triage.urgency === "emergency" ? "bg-red-600 text-white" : "bg-amber-100 text-amber-800"}>{r.triage.urgency === "emergency" ? t("emergency", "طارئ") : t("urgent", "عاجل")}</Badge>}
      {r.allergies.length > 0 && <Badge className="bg-rose-50 text-rose-700 border border-rose-200"><AlertTriangle className="w-3 h-3" />{t("Allergy", "حساسية")}: {r.allergies.join(", ")}</Badge>}
      {r.noShow.level !== "low" && <Badge className="bg-purple-100 text-purple-800"><UserX className="w-3 h-3" />{t("no-show", "احتمال عدم حضور")} {Math.round(r.noShow.probability * 100)}%</Badge>}
    </span>
  );

  const actions = (r: Row) => (
    <div className="flex flex-wrap gap-2">
      <button onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id} className="text-xs text-muted inline-flex items-center gap-1 min-h-11 px-1">{t("why?", "ليه؟")} {open === r.id ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}</button>
      <Link href={`/doctor/brief?appointment=${r.id}`}><Button variant="ai"><Sparkles className="w-4 h-4" />{t("AI summary", "ملخص AI")}</Button></Link>
      <Link href={`/doctor/patients?patient=${r.patientId}`}><Button variant="secondary"><FolderOpen className="w-4 h-4" />{t("File", "الملف")}</Button></Link>
      <Link href={`/doctor/consultation?appointment=${r.id}`}><Button><Video className="w-4 h-4" />{t("Start", "ابدأ")}</Button></Link>
      {new Date(r.scheduledAt) < new Date() && r.status !== "in-progress" && <Button variant="ghost" onClick={() => markNoShow(r.id)}>{t("No-show", "لم يحضر")}</Button>}
    </div>
  );

  const why = (r: Row) => open !== r.id ? null : (
    <div className="mt-2 grid sm:grid-cols-2 gap-3 text-xs">
      <div className="rounded-xl bg-page p-3"><p className="font-semibold text-ink mb-1">{t("Risk factors", "أسباب الخطورة")}</p>{r.risk.reasons.length ? <ul className="list-disc ps-4 text-muted">{r.risk.reasons.map((x, i) => <li key={i}>{x}</li>)}</ul> : <p className="text-muted">{t("None", "لا يوجد")}</p>}</div>
      <div className="rounded-xl bg-page p-3"><p className="font-semibold text-ink mb-1">{t("No-show factors", "أسباب احتمال عدم الحضور")} ({Math.round(r.noShow.probability * 100)}%)</p>{r.noShow.factors.length ? <ul className="list-disc ps-4 text-muted">{r.noShow.factors.map((x, i) => <li key={i}>{x}</li>)}</ul> : <p className="text-muted">{t("None", "لا يوجد")}</p>}</div>
    </div>
  );

  const complaint = (r: Row) => r.reason ?? (r.triage ? r.triage.specialty : t("No intake yet", "لم يكمل البيانات"));

  /** Wide screens: the table of the web design. */
  const table = (rows: Row[], ranked?: boolean) => (
    <div className="hidden lg:block overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-[#F7FAFB] text-muted text-[13px]">
            {ranked && <th scope="col" className="px-3 py-2.5 text-start font-semibold">#</th>}
            <th scope="col" className="px-3 py-2.5 text-start font-semibold">{t("Time", "الوقت")}</th>
            <th scope="col" className="px-3 py-2.5 text-start font-semibold">{t("Patient", "المريض")}</th>
            <th scope="col" className="px-3 py-2.5 text-start font-semibold">{t("Type", "النوع")}</th>
            <th scope="col" className="px-3 py-2.5 text-start font-semibold">{t("Complaint (from the assistant)", "الشكوى من ملخص المساعد")}</th>
            <th scope="col" className="px-3 py-2.5 text-start font-semibold">{t("Status", "الحالة")}</th>
            <th scope="col" className="px-3 py-2.5"><span className="sr-only">{t("Actions", "إجراءات")}</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const st = status(r);
            return (
              <React.Fragment key={r.id}>
                <tr className="border-b border-[#E8EEF1] align-top">
                  {ranked && <td className="px-3 py-3"><span className="w-7 h-7 rounded-full bg-brand-100 text-brand-700 text-xs font-bold inline-flex items-center justify-center">{i + 1}</span></td>}
                  <td className="px-3 py-3 font-semibold whitespace-nowrap">{ranked ? formatTime(r.scheduledAt) : `${formatDate(r.scheduledAt)} ${formatTime(r.scheduledAt)}`}</td>
                  <th scope="row" className="px-3 py-3 text-start font-semibold">
                    <span className="block">{r.patientName}، {r.age}</span>
                    <span className="block mt-1">{badges(r)}</span>
                  </th>
                  <td className="px-3 py-3">{typeLabel(r.type)}</td>
                  <td className="px-3 py-3 text-muted">{complaint(r)}</td>
                  <td className="px-3 py-3"><Badge className={st.c}>{st.l}</Badge></td>
                  <td className="px-3 py-3">{actions(r)}</td>
                </tr>
                {open === r.id && <tr><td colSpan={ranked ? 7 : 6} className="px-3 pb-3">{why(r)}</td></tr>}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  /** Phones and tablets: the cards of the dm-home design. */
  const cards = (rows: Row[], ranked?: boolean) => (
    <div className="lg:hidden divide-y divide-slate-100">
      {rows.map((r, i) => {
        const st = status(r);
        return (
          <div key={r.id} className="py-3 space-y-2">
            <div className="flex items-start gap-3">
              {ranked && <span className="w-7 h-7 rounded-full bg-brand-100 text-brand-700 text-xs font-bold flex items-center justify-center shrink-0">{i + 1}</span>}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-ink">{r.patientName}، {r.age}</p>
                  <Badge className={st.c}>{st.l}</Badge>
                </div>
                <p className="text-[13px] text-muted">{formatTime(r.scheduledAt)} | {typeLabel(r.type)} | {complaint(r)}</p>
                <div className="mt-1.5">{badges(r)}</div>
              </div>
            </div>
            {actions(r)}
            {why(r)}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Today's appointments", "مواعيد اليوم")}
        subtitle={`${date(new Date(), { weekday: "long", day: "numeric", month: "long", year: "numeric" })} | ${t("sorted by clinical risk, not only by time", "مرتبة حسب الخطورة الطبية، مش بالوقت بس")}`}
      >
        {next && <Link href={`/doctor/brief?appointment=${next.id}`}><Button><Video className="w-4 h-4" />{t("Start the next visit", "ابدأ الكشف التالي")}</Button></Link>}
      </PageHeader>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Stat label={t("Today's appointments", "مواعيد اليوم")} value={today.length} tone="brand" />
        <Stat label={t("In the waiting room", "في غرفة الانتظار")} value={today.filter((r) => r.checkedInAt && r.status !== "in-progress").length} />
        <Stat label={t("High risk", "خطورة عالية")} value={today.filter((r) => r.risk.level === "high").length} tone={today.some((r) => r.risk.level === "high") ? "warn" : "default"} />
        <Stat label={t("Intake missing", "بيانات ناقصة")} value={today.filter((r) => !r.hasIntake).length} note={<Link href="/doctor/soap" className="text-indigo-700 font-semibold">{t("Drafts to review", "مسودات تنتظر اعتمادك")}</Link>} />
      </div>

      {today[0] && <OverbookHint date={today[0].queueDay} />}

      <Card title={isToday || !today[0] ? t("Patient list", "قائمة المرضى") : `${t("Patient list", "قائمة المرضى")} | ${today[0].queueDay}`} icon={<ListOrdered className="w-4 h-4 text-brand-600" />}>
        {!today.length ? <Empty>{t("No appointments today.", "مفيش مواعيد النهارده.")}</Empty> : <>{table(today, true)}{cards(today, true)}</>}
      </Card>
      <Card title={t("Later this week", "باقي الأسبوع")}>
        {!upcoming.length ? <Empty>{t("Nothing scheduled.", "مفيش مواعيد.")}</Empty> : <>{table(upcoming)}{cards(upcoming)}</>}
      </Card>
    </div>
  );
}
