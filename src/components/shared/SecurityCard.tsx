"use client";

// T-030: 2FA setup and "sign out everywhere", shared by every role's settings page.
import React, { useState } from "react";
import { KeyRound, LogOut, ShieldCheck } from "lucide-react";
import { api, useApi } from "@/lib/api";
import { Button, Card, ErrorBox, Field, inputCls } from "@/components/ui";

export function SecurityCard() {
  const me = useApi<{ totpEnabled: boolean }>("/api/auth/me");
  const [setup, setSetup] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const on = enabled ?? me.data?.totpEnabled ?? false;

  const act = async (fn: () => Promise<void>) => {
    setErr(null); setMsg(null);
    try { await fn(); } catch (e) { setErr((e as Error).message); }
  };

  return (
    <Card title="Security · الأمان" icon={<ShieldCheck className="w-4 h-4 text-brand-600" />}>
      <div className="space-y-4 text-sm">
        <ErrorBox error={err} />
        {msg && <p className="text-emerald-700">{msg}</p>}
        {on ? (
          <div className="space-y-3">
            <p className="text-slate-700">Two-step sign-in is on. التحقق بخطوتين شغال.</p>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Password"><input className={inputCls} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></Field>
              <Field label="Code from the app"><input className={inputCls} inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} autoComplete="one-time-code" /></Field>
            </div>
            <Button variant="secondary" onClick={() => act(async () => { await api("/api/auth/totp/disable", { method: "POST", json: { password, code } }); setEnabled(false); setCode(""); setPassword(""); setMsg("Two-step sign-in is off."); })}>Turn off</Button>
          </div>
        ) : setup ? (
          <div className="space-y-3">
            <p className="text-slate-700">Add this key to Google Authenticator, Microsoft Authenticator or 1Password, then type the 6-digit code it shows. ضيف المفتاح ده في تطبيق المصادقة واكتب الكود.</p>
            <code className="block p-3 bg-slate-50 rounded-lg text-xs break-all select-all" dir="ltr">{setup.secret}</code>
            <a href={setup.otpauthUrl} className="text-xs text-brand-600" dir="ltr">Open in an authenticator app on this phone</a>
            <Field label="Code from the app"><input className={inputCls} inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} autoComplete="one-time-code" /></Field>
            <Button onClick={() => act(async () => { await api("/api/auth/totp/enable", { method: "POST", json: { code } }); setEnabled(true); setSetup(null); setCode(""); setMsg("Two-step sign-in is on. Your other devices were signed out."); })}>Turn on</Button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <p className="text-slate-700">Ask for a code from your phone at every sign-in. اطلب كود من موبايلك مع كل دخول.</p>
            <Button variant="secondary" onClick={() => act(async () => setSetup(await api("/api/auth/totp/setup", { method: "POST" })))}><KeyRound className="w-4 h-4" />Set up</Button>
          </div>
        )}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
          <p className="text-slate-700">Lost a phone or used a shared computer? اخرج من كل الأجهزة.</p>
          <Button variant="ghost" onClick={() => act(async () => { await api("/api/auth/sessions", { method: "DELETE" }); window.location.href = "/login"; })}><LogOut className="w-4 h-4" />Sign out everywhere</Button>
        </div>
      </div>
    </Card>
  );
}
