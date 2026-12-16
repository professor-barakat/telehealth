"use client";

import React, { useState } from "react";
import Link from "next/link";
import { UserPlus } from "lucide-react";
import { api } from "@/lib/api";
import { Button, ErrorBox, Field, inputCls } from "@/components/ui";

export default function RegisterPage() {
  const [f, setF] = useState({ name: "", email: "", password: "", phone: "", dateOfBirth: "", gender: "male", allergies: "", consentTelehealth: false, consentAiProcessing: true });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const set = (k: string, v: unknown) => setF((s) => ({ ...s, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await api("/api/auth/register", {
        method: "POST",
        json: { ...f, allergies: f.allergies.split(/[,،]/).map((a) => a.trim()).filter(Boolean) },
      });
      await api("/api/auth/login", { method: "POST", json: { email: f.email, password: f.password } });
      window.location.assign("/patient/dashboard"); // full reload so the new session cookie is used
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6" dir="rtl">
      <form onSubmit={submit} className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
        <h1 className="text-xl font-bold text-slate-900">إنشاء حساب مريض</h1>
        <ErrorBox error={error} />
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="الاسم بالكامل"><input className={inputCls} value={f.name} onChange={(e) => set("name", e.target.value)} required /></Field>
          <Field label="رقم الموبايل"><input className={inputCls} value={f.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
          <Field label="الإيميل"><input className={inputCls} type="email" dir="ltr" value={f.email} onChange={(e) => set("email", e.target.value)} required /></Field>
          <Field label="كلمة السر (8 حروف على الأقل)"><input className={inputCls} type="password" dir="ltr" minLength={8} value={f.password} onChange={(e) => set("password", e.target.value)} required /></Field>
          <Field label="تاريخ الميلاد"><input className={inputCls} type="date" value={f.dateOfBirth} onChange={(e) => set("dateOfBirth", e.target.value)} required /></Field>
          <Field label="النوع">
            <select className={inputCls} value={f.gender} onChange={(e) => set("gender", e.target.value)}><option value="male">ذكر</option><option value="female">أنثى</option></select>
          </Field>
        </div>
        <Field label="حساسية من أدوية (افصل بفاصلة)" hint="مثال: بنسلين، أسبرين — مهم جدًا عشان الدكتور يتنبه وهو بيكتب الروشتة">
          <input className={inputCls} value={f.allergies} onChange={(e) => set("allergies", e.target.value)} />
        </Field>
        <label className="flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" className="mt-1" checked={f.consentTelehealth} onChange={(e) => set("consentTelehealth", e.target.checked)} required />أوافق على تلقي الرعاية الطبية عن بُعد وعلى سياسة الخصوصية.</label>
        <label className="flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" className="mt-1" checked={f.consentAiProcessing} onChange={(e) => set("consentAiProcessing", e.target.checked)} />أوافق على استخدام الذكاء الاصطناعي في ترتيب شكوتي وتلخيص زياراتي (الدكتور هو اللي بيراجع ويقرر دايمًا).</label>
        <Button type="submit" loading={loading} className="w-full"><UserPlus className="w-4 h-4" />إنشاء الحساب</Button>
        <p className="text-xs text-slate-500 text-center">عندك حساب؟ <Link href="/login" className="text-brand-600 font-medium">سجل دخول</Link></p>
      </form>
    </div>
  );
}
