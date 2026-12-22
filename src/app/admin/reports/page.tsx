"use client";
// T-167: monthly hospital report. Pick a month, read it here, download it as Excel,
// or print it (the browser's "Save as PDF" makes the PDF; the menu and header are hidden in print).
import React, { useState } from "react";
import { useLang } from "@/components/shared/AppShell";
import { Download, Printer } from "lucide-react";
import { useApi } from "@/lib/api";
import { clinicToday } from "@/lib/time";
import { Button, Card, Empty, ErrorBox, Field, Loading, PageHeader, inputCls } from "@/components/ui";

interface Report {
  month: string; from: string; to: string;
  kpis: {
    appointments: { total: number; completed: number; cancelled: number; noShow: number; noShowRate: number; cancelRate: number; medianLeadDays: number; bySpecialty: { specialty: string; count: number }[]; series: { bucket: string; booked: number; completed: number; cancelled: number; noShow: number }[] };
    labs: { ordered: number; booked: number; homeShare: number; resulted: number; medianTurnaroundHours: number };
    revenue: { paidEgp: number; refundedEgp: number; netEgp: number; series: { bucket: string; paidEgp: number }[] };
    newPatients: number;
  };
  doctors: { doctor: string; specialty: string; department: string; booked: number; completed: number; noShow: number; cancelled: number; noShowRate: number; rating: number | null }[];
  imaging: Record<string, number>;
}

const egp = (n: number) => n.toLocaleString("en-EG", { maximumFractionDigits: 2 });

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="rounded-lg border border-line p-3"><p className="text-xs text-muted">{label}</p><p className="text-lg font-semibold">{value}</p></div>;
}

export default function MonthlyReportPage() {
  const { t } = useLang();
  const [month, setMonth] = useState(clinicToday().slice(0, 7));
  const r = useApi<Report>(`/api/admin/reports/monthly?month=${month}`);
  const d = r.data;
  const imagingTotal = d ? Object.values(d.imaging).reduce((a, b) => a + b, 0) : 0;

  return (
    <div className="space-y-6" data-print="page">
      <PageHeader title={t("Monthly report", "التقرير الشهري")} subtitle={d ? `${d.from} to ${d.to}` : "Appointments, labs, imaging, money and doctors for one month"}>
        <div className="flex flex-wrap items-end gap-2" data-print="hide">
          <Field label={t("Month", "الشهر")}><input type="month" className={inputCls} value={month} max={clinicToday().slice(0, 7)} onChange={(e) => e.target.value && setMonth(e.target.value)} /></Field>
          <a href={`/api/admin/reports/monthly?month=${month}&format=xlsx`}><Button variant="secondary" type="button"><Download className="w-4 h-4" />Excel</Button></a>
          <Button type="button" onClick={() => window.print()}><Printer className="w-4 h-4" />Print / PDF</Button>
        </div>
      </PageHeader>
      <ErrorBox error={r.error} />
      {r.loading ? <Loading /> : !d ? null : (
        <>
          <Card title={t("Summary", "الملخص")}>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Stat label="Appointments" value={d.kpis.appointments.total} />
              <Stat label="Completed" value={d.kpis.appointments.completed} />
              <Stat label="No-show rate" value={`${d.kpis.appointments.noShowRate}%`} />
              <Stat label="Cancel rate" value={`${d.kpis.appointments.cancelRate}%`} />
              <Stat label="New patients" value={d.kpis.newPatients} />
              <Stat label="Lab orders" value={`${d.kpis.labs.ordered} (${d.kpis.labs.homeShare}% home)`} />
              <Stat label="Imaging orders" value={imagingTotal} />
              <Stat label="Net revenue (EGP)" value={egp(d.kpis.revenue.netEgp)} />
            </div>
          </Card>
          <Card title={t("Doctors", "الأطباء")}>
            {!d.doctors.length ? <Empty>No appointments this month.</Empty> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <caption className="sr-only">Appointments per doctor</caption>
                  <thead><tr className="text-start text-xs text-muted border-b border-line">{["Doctor", "Specialty", "Booked", "Completed", "No-show", "Cancelled", "No-show %", "Rating"].map((h) => <th key={h} scope="col" className="py-2 pe-3 text-start font-medium">{h}</th>)}</tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {d.doctors.map((x) => <tr key={x.doctor}><td className="py-1.5 pe-3">{x.doctor}</td><td className="pe-3">{x.specialty}</td><td className="pe-3">{x.booked}</td><td className="pe-3">{x.completed}</td><td className="pe-3">{x.noShow}</td><td className="pe-3">{x.cancelled}</td><td className="pe-3">{x.noShowRate}</td><td>{x.rating ?? "—"}</td></tr>)}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          <Card title={t("Weeks", "الأسابيع")}>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Appointments and money per week</caption>
                <thead><tr className="text-xs text-muted border-b border-line">{["Week of", "Booked", "Completed", "Cancelled", "No-show", "Paid (EGP)"].map((h) => <th key={h} scope="col" className="py-2 pe-3 text-start font-medium">{h}</th>)}</tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {d.kpis.appointments.series.map((w, i) => <tr key={w.bucket}><td className="py-1.5 pe-3">{w.bucket}</td><td className="pe-3">{w.booked}</td><td className="pe-3">{w.completed}</td><td className="pe-3">{w.cancelled}</td><td className="pe-3">{w.noShow}</td><td>{egp(d.kpis.revenue.series[i]?.paidEgp ?? 0)}</td></tr>)}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
