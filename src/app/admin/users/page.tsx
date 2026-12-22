"use client";

import React, { useState } from "react";
import { useLang } from "@/components/shared/AppShell";
import { UserPlus } from "lucide-react";
import { api, useApi } from "@/lib/api";
import { formatDate, getStatusColor, cn } from "@/lib/utils";
import { Badge, Button, Card, ErrorBox, Field, Loading, PageHeader, inputCls, TableScroll } from "@/components/ui";

interface U { id: string; name: string; email: string; role: string; status: string; createdAt: string; doctor: { specialty: string } | null; staffAssignments?: { doctorId: string }[] }
const SPECIALTIES = ["Internal Medicine", "Cardiology", "Orthopedics", "Dermatology", "Pediatrics"];

export default function AdminUsers() {
  const { t } = useLang();
  const { data, error, loading, reload } = useApi<U[]>("/api/admin/users");
  const [filter, setFilter] = useState("all");
  const [f, setF] = useState({ name: "", email: "", password: "", role: "doctor", specialty: SPECIALTIES[0], licenseNumber: "", doctorIds: [] as string[] });
  const docs = useApi<{ id: string; name: string; specialty: string }[]>("/api/doctors");
  const isStaff = f.role === "nurse" || f.role === "receptionist";
  const [err, setErr] = useState<string | null>(null);
  const toggle = async (u: U) => {
    try { await api(`/api/admin/users/${u.id}`, { method: "PATCH", json: { status: u.status === "active" ? "inactive" : "active" } }); reload(); } catch (e) { setErr((e as Error).message); }
  };
  const create = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    try { await api("/api/admin/users", { method: "POST", json: f }); setF({ ...f, name: "", email: "", password: "", licenseNumber: "", doctorIds: [] }); reload(); } catch (x) { setErr((x as Error).message); }
  };
  const rows = (data ?? []).filter((u) => filter === "all" || u.role === filter);
  return (
    <div className="space-y-6">
      <PageHeader title={t("Users", "المستخدمين والصلاحيات")} subtitle={t("Patients self-register; staff accounts are created here. Deactivating a user ends their access immediately.", "المرضى بيسجلوا بنفسهم، وحسابات الفريق بتتعمل هنا. إيقاف الحساب بيقفل الدخول فوراً.")} />
      <ErrorBox error={error || err} />
      <Card title={t("Create staff account", "إضافة حساب للفريق")} icon={<UserPlus className="w-4 h-4 text-brand-600" />}>
        <form onSubmit={create} className="grid sm:grid-cols-3 gap-3 items-end">
          <Field label={t("Name", "الاسم")}><input className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></Field>
          <Field label={t("Email", "البريد الإلكتروني")}><input type="email" className={inputCls} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></Field>
          <Field label={t("Temporary password", "كلمة سر مؤقتة")}><input type="password" minLength={8} className={inputCls} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required /></Field>
          <Field label={t("Role", "الدور")}><select className={inputCls} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="doctor">{t("Doctor", "طبيب")}</option><option value="nurse">{t("Nurse", "تمريض")}</option><option value="receptionist">{t("Receptionist", "استقبال")}</option><option value="admin">{t("Admin", "مدير النظام")}</option></select></Field>
          {f.role === "doctor" && <>
            <Field label={t("Specialty", "التخصص")}><select className={inputCls} value={f.specialty} onChange={(e) => setF({ ...f, specialty: e.target.value })}>{SPECIALTIES.map((s) => <option key={s}>{s}</option>)}</select></Field>
            <Field label={t("License number", "رقم الترخيص")}><input className={inputCls} value={f.licenseNumber} onChange={(e) => setF({ ...f, licenseNumber: e.target.value })} required /></Field>
          </>}
          {isStaff && (
            <div className="sm:col-span-3">
              <p className="text-xs font-medium text-muted mb-1">{t("Works for (only these doctors' appointments are visible)", "بيشتغل مع (هيشوف مواعيد الدكاترة دول بس)")}</p>
              <div className="flex flex-wrap gap-2">
                {(docs.data ?? []).map((d) => (
                  <label key={d.id} className="flex items-center gap-1 text-sm border border-line rounded-lg px-2 py-1">
                    <input type="checkbox" checked={f.doctorIds.includes(d.id)} onChange={(e) => setF({ ...f, doctorIds: e.target.checked ? [...f.doctorIds, d.id] : f.doctorIds.filter((x) => x !== d.id) })} />
                    {d.name}
                  </label>
                ))}
              </div>
            </div>
          )}
          <div className="sm:col-span-3 flex justify-end"><Button type="submit" disabled={isStaff && !f.doctorIds.length}>{t("Create", "إضافة")}</Button></div>
        </form>
      </Card>
      <Card>
        <div className="flex flex-wrap gap-2 mb-4">{["all", "patient", "doctor", "nurse", "receptionist", "admin"].map((r) => <button key={r} onClick={() => setFilter(r)} className={cn("px-3 py-1.5 rounded-full text-xs font-medium capitalize", filter === r ? "bg-brand-600 text-white" : "bg-white border border-line text-muted")}>{r === "all" ? t("all", "الكل") : t(r, ({ patient: "مرضى", doctor: "أطباء", nurse: "تمريض", receptionist: "استقبال", admin: "إدارة" } as Record<string, string>)[r] ?? r)}</button>)}</div>
        {loading ? <Loading /> : (
          <TableScroll><table className="w-full min-w-[40rem] text-sm">
            <thead><tr className="text-xs text-muted"><th className="text-start py-2">{t("Name", "الاسم")}</th><th className="text-start">{t("Email", "البريد")}</th><th className="text-start">{t("Role", "الدور")}</th><th className="text-start">{t("Status", "الحالة")}</th><th className="text-start">{t("Created", "اتعمل في")}</th><th /></tr></thead>
            <tbody>{rows.map((u) => (
              <tr key={u.id} className="border-t border-slate-100">
                <td className="py-2 font-medium">{u.name}{u.doctor && <span className="block text-xs text-muted">{u.doctor.specialty}</span>}{!!u.staffAssignments?.length && <span className="block text-xs text-muted">{u.staffAssignments.length} doctor(s)</span>}</td>
                <td>{u.email}</td><td className="capitalize">{u.role}</td><td><Badge className={getStatusColor(u.status)}>{u.status}</Badge></td><td>{formatDate(u.createdAt)}</td>
                <td className="text-end"><Button variant="ghost" className="!px-2 !py-1 text-xs" onClick={() => toggle(u)}>{u.status === "active" ? t("Deactivate", "إيقاف") : t("Activate", "تفعيل")}</Button></td>
              </tr>
            ))}</tbody>
          </table></TableScroll>
        )}
      </Card>
    </div>
  );
}
