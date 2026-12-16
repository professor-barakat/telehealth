"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Globe, Plus, LogIn, ShieldCheck, Smartphone } from "lucide-react";
import { api } from "@/lib/api";
import { Button, ErrorBox, Field, inputCls } from "@/components/ui";
import { I18nProvider, useI18n } from "@/components/shared/i18n";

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
  return (
    <I18nProvider>
      <LoginForm />
    </I18nProvider>
  );
}

function LoginForm() {
  const { t, ar, setLocale } = useI18n();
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
        setInfo(t("login.smsSent"));
        setStep("sms-code"); setCode(""); setLoading(false);
      } else go(await api("/api/auth/otp/verify", { method: "POST", json: { email, code } }));
    });
  };

  // The code box appears only after the person asks for a code, so moving focus to it is expected.
  const codeField = (label: string) => (
    <Field label={label}>
      {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
      <input className={`${inputCls} tracking-[0.4em] text-center text-lg`} inputMode="numeric" pattern="\d{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} required autoComplete="one-time-code" autoFocus />
    </Field>
  );

  return (
    <div className="min-h-screen bg-page flex items-center justify-center p-6">
      <div dir={ar ? "rtl" : "ltr"} className="w-full max-w-md space-y-6">
        <div className="flex justify-end">
          <button type="button" onClick={() => setLocale(ar ? "en" : "ar")} title={t("common.switchLanguageTitle")} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-brand-200 bg-white text-xs font-semibold text-brand-600 hover:bg-brand-50">
            <Globe className="w-3.5 h-3.5" />{t("common.switchLanguage")}
          </button>
        </div>
        <Link href="/" className="flex flex-col items-center gap-3 text-center">
          <span className="w-16 h-16 rounded-2xl bg-brand-600 text-white flex items-center justify-center shadow-sm"><Plus className="w-9 h-9" strokeWidth={3} /></span>
          <span className="font-bold text-ink text-2xl">TeleHealth</span>
          <span className="text-sm text-muted">{ar ? "استشارتك الطبية من البيت، والطبيب بيراجع كل حاجة بنفسه" : "Your doctor visit from home, with the doctor reviewing every AI draft"}</span>
        </Link>
        <form onSubmit={submit} className="bg-white rounded-2xl border border-line p-6 space-y-4">
          <h1 className="text-xl font-bold text-ink">{t("login.title")}</h1>
          <ErrorBox error={error} />
          {step === "password" && (
            <>
              <Field label={t("login.email")}><input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" /></Field>
              <Field label={t("login.password")}><input className={inputCls} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" /></Field>
              <Button type="submit" loading={loading} className="w-full"><LogIn className="w-4 h-4" />{t("login.submit")}</Button>
              <button type="button" onClick={() => { setStep("sms"); setError(null); }} className="w-full text-xs text-brand-600 font-medium flex items-center justify-center gap-1.5"><Smartphone className="w-3.5 h-3.5" />{t("login.smsLink")}</button>
            </>
          )}
          {step === "mfa" && (
            <>
              <p className="text-sm text-slate-600 flex items-start gap-2"><ShieldCheck className="w-4 h-4 mt-0.5 text-brand-600 shrink-0" />{t("login.mfaHelp")}</p>
              {codeField(t("login.mfaCode"))}
              <Button type="submit" loading={loading} className="w-full">{t("login.verify")}</Button>
            </>
          )}
          {step === "sms" && (
            <>
              <Field label={t("login.email")}><input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" /></Field>
              <Button type="submit" loading={loading} className="w-full"><Smartphone className="w-4 h-4" />{t("login.sendCode")}</Button>
            </>
          )}
          {step === "sms-code" && (
            <>
              {info && <p className="text-xs text-slate-600 bg-slate-50 rounded-lg p-3">{info}</p>}
              {codeField(t("login.smsCode"))}
              <Button type="submit" loading={loading} className="w-full">{t("login.submit")}</Button>
            </>
          )}
          {step !== "password" && (
            <button type="button" onClick={() => { setStep("password"); setError(null); setInfo(null); }} className="w-full text-xs text-slate-500">{t("login.backToPassword")}</button>
          )}
          <p className="text-xs text-slate-500 text-center">{t("login.newPatient")} <Link href="/register" className="text-brand-600 font-medium">{t("login.createAccount")}</Link></p>
        </form>
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2">
          <p className="text-xs font-semibold text-amber-900">{t("login.demoAccounts", { password: "Demo@1234" })}</p>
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
