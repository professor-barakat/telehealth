"use client";

import React, { useEffect, useState } from "react";
import { Save, ShieldCheck } from "lucide-react";
import { api, useApi } from "@/lib/api";
import { Button, Card, ErrorBox, Field, Loading, PageHeader, inputCls } from "@/components/ui";

interface Profile { name: string; email: string; phone: string | null; dateOfBirth: string; gender: string; bloodType: string | null; allergies: string[]; chronicConditions: string[]; currentMedications: string[]; consentTranscription: boolean; consentAiProcessing: boolean }
const split = (s: string) => s.split(/[,،\n]/).map((x) => x.trim()).filter(Boolean);

export default function PatientSettingsPage() {
  const { data, loading, error } = useApi<Profile>("/api/patient/profile");
  const [f, setF] = useState({ phone: "", allergies: "", chronicConditions: "", currentMedications: "", consentTranscription: false, consentAiProcessing: true });
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (data) setF({ phone: data.phone ?? "", allergies: data.allergies.join("، "), chronicConditions: data.chronicConditions.join("، "), currentMedications: data.currentMedications.join("، "), consentTranscription: data.consentTranscription, consentAiProcessing: data.consentAiProcessing });
  }, [data]);
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;

  const save = async () => {
    setErr(null); setSaved(false);
    try {
      await api("/api/patient/profile", { method: "PATCH", json: { phone: f.phone, allergies: split(f.allergies), chronicConditions: split(f.chronicConditions), currentMedications: split(f.currentMedications), consentTranscription: f.consentTranscription, consentAiProcessing: f.consentAiProcessing } });
      setSaved(true);
    } catch (e) { setErr((e as Error).message); }
  };

  return (
    <div className="space-y-6 max-w-2xl" dir="rtl">
      <PageHeader title="الإعدادات" subtitle={`${data?.name} · ${data?.email}`} />
      <Card title="بياناتي الطبية">
        <div className="space-y-3">
          <Field label="الموبايل"><input className={inputCls} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
          <Field label="حساسية من أدوية" hint="بتستخدم في تنبيهات الروشتة تلقائيًا"><input className={inputCls} value={f.allergies} onChange={(e) => setF({ ...f, allergies: e.target.value })} /></Field>
          <Field label="أمراض مزمنة"><input className={inputCls} value={f.chronicConditions} onChange={(e) => setF({ ...f, chronicConditions: e.target.value })} /></Field>
          <Field label="أدوية بتاخدها بانتظام" hint="مهمة لاكتشاف التداخلات الدوائية"><input className={inputCls} value={f.currentMedications} onChange={(e) => setF({ ...f, currentMedications: e.target.value })} /></Field>
        </div>
      </Card>
      <Card title="الموافقات والخصوصية" icon={<ShieldCheck className="w-4 h-4 text-indigo-600" />}>
        <div className="space-y-3 text-sm">
          <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={f.consentTranscription} onChange={(e) => setF({ ...f, consentTranscription: e.target.checked })} />موافق افتراضيًا على تفريغ المكالمات نصيًا (تقدر تغيرها في كل كشف).</label>
          <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={f.consentAiProcessing} onChange={(e) => setF({ ...f, consentAiProcessing: e.target.checked })} />موافق على استخدام الذكاء الاصطناعي (فرز الأعراض، ترتيب الشكوى، المساعد الذكي).</label>
        </div>
      </Card>
      <ErrorBox error={err} />
      <div className="flex items-center gap-3"><Button onClick={save}><Save className="w-4 h-4" />حفظ</Button>{saved && <span className="text-sm text-emerald-700">اتحفظ ✓</span>}</div>
    </div>
  );
}
