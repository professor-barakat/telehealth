"use client";

import React, { useState } from "react";
import Link from "next/link";
import { HeartPulse, LogIn, ShieldCheck, Smartphone } from "lucide-react";
import { api } from "@/lib/api";
import { Button, ErrorBox, Field, inputCls } from "@/components/ui";

const DEMO = [
  { label: "Patient — Ahmed (allergy, rising BP)", email: "ahmed.hassan@email.com" },
  { label: "Patient — Fatma (on warfarin)", email: "fatma.ali@email.com" },
  { label: "Doctor — Dr. Sarah (Internal Med.)", email: "dr.sarah@hospital.com" },
  { label: "Admin", email: "admin@hospital.com" },
  { label: "Nurse — Nadia (Dr. Sarah, Dr. Karim)", email: "nurse.nadia@hospital.com" },
  { label: "Reception — Yasmin", email: "reception@hospital.com" },
  { label: "Lab desk — Nile Lab", email: "lab.desk@nilelab.demo" },
  { label: "Lab collector — Hany (home visits)", email: "collector@nilelab.demo" },
];

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // T-030: "password" → (optional) "mfa"; or "sms" → "sms-code"
  const [step, setStep] = useState<"password" | "mfa" | "sms" | "sms-code">("password");
  const [code, setCode] = useState("");
  const [info, setInfo] = useState<string | null>(null);

  const go = (r: { redirect?: string; mfaRequired?: boolean }) => {
    if (r.mfaRequired) { setStep("mfa"); setCode(""); setLoading(false); return; }
    const next = new URLSearchParams(window.location.search).get("next");
    // only follow same-site relative paths (prevents open redirects)
    window.location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : r.redirect!;
  };

  const run = async (fn: () => Promise<void>) => {
    setLoading(true);
    setError(null);
    try { await fn(); } catch (err) { setError((err as Error).message); setLoading(false); }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      if (step === "password") go(await api("/api/auth/login", { method: "POST", json: { email, password } }));
      else if (step === "mfa") go(await api("/api/auth/mfa", { method: "POST", json: { code } }));
      else if (step === "sms") {
        await api("/api/auth/otp/request", { method: "POST", json: { email } });
        setInfo("لو الإيميل ده مسجّل كمريض وعليه رقم موبايل، هيوصلك كود من 6 أرقام في رسالة. If this e-mail belongs to a patient with a phone number, a 6-digit code is on its way.");
        setStep("sms-code"); setCode(""); setLoading(false);
      } else go(await api("/api/auth/otp/verify", { method: "POST", json: { email, code } }));
    });
  };

  const codeField = (label: string) => (
    <Field label={label}>
      <input className={`${inputCls} tracking-[0.4em] text-center text-lg`} inputMode="numeric" pattern="\d{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} required autoComplete="one-time-code" autoFocus />
    </Field>
  );

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white flex items-center justify-center p-6">
      <div className="w-full max-w-md space-y-6">
        <Link href="/" className="flex items-center justify-center gap-2.5">
          <div className="p-2 bg-blue-600 text-white rounded-lg"><HeartPulse className="w-5 h-5" /></div>
          <span className="font-bold text-slate-900 text-lg">TeleHealth</span>
        </Link>
        <form onSubmit={submit} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
          <h1 className="text-xl font-bold text-slate-900">Sign in · تسجيل الدخول</h1>
          <ErrorBox error={error} />
          {step === "password" && (
            <>
              <Field label="Email"><input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" /></Field>
              <Field label="Password"><input className={inputCls} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" /></Field>
              <Button type="submit" loading={loading} className="w-full"><LogIn className="w-4 h-4" />Sign in</Button>
              <button type="button" onClick={() => { setStep("sms"); setError(null); }} className="w-full text-xs text-blue-600 font-medium flex items-center justify-center gap-1.5"><Smartphone className="w-3.5 h-3.5" />Patients: sign in with a code by SMS · دخول بكود على الموبايل</button>
            </>
          )}
          {step === "mfa" && (
            <>
              <p className="text-sm text-slate-600 flex items-start gap-2"><ShieldCheck className="w-4 h-4 mt-0.5 text-blue-600 shrink-0" />اكتب الكود اللي ظاهر في تطبيق المصادقة على موبايلك. Enter the code from your authenticator app.</p>
              {codeField("Authenticator code")}
              <Button type="submit" loading={loading} className="w-full">Verify · تأكيد</Button>
            </>
          )}
          {step === "sms" && (
            <>
              <Field label="Email"><input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" /></Field>
              <Button type="submit" loading={loading} className="w-full"><Smartphone className="w-4 h-4" />Send code · ابعت الكود</Button>
            </>
          )}
          {step === "sms-code" && (
            <>
              {info && <p className="text-xs text-slate-600 bg-slate-50 rounded-lg p-3">{info}</p>}
              {codeField("SMS code")}
              <Button type="submit" loading={loading} className="w-full">Sign in · دخول</Button>
            </>
          )}
          {step !== "password" && (
            <button type="button" onClick={() => { setStep("password"); setError(null); setInfo(null); }} className="w-full text-xs text-slate-500">Back to password sign-in · رجوع</button>
          )}
          <p className="text-xs text-slate-500 text-center">New patient? <Link href="/register" className="text-blue-600 font-medium">Create an account · حساب جديد</Link></p>
        </form>
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2">
          <p className="text-xs font-semibold text-amber-900">Demo accounts (password: Demo@1234)</p>
          <div className="grid gap-1.5">
            {DEMO.map((d) => (
              <button key={d.email} type="button" onClick={() => { setEmail(d.email); setPassword("Demo@1234"); }} className="text-start text-xs px-3 py-1.5 rounded-lg bg-white border border-amber-200 hover:bg-amber-100 text-amber-900">
                {d.label} <span className="text-amber-700/70">· {d.email}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
