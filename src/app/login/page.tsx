"use client";

import React, { useState } from "react";
import Link from "next/link";
import { HeartPulse, LogIn } from "lucide-react";
import { api } from "@/lib/api";
import { Button, ErrorBox, Field, inputCls } from "@/components/ui";

const DEMO = [
  { label: "Patient — Ahmed (allergy, rising BP)", email: "ahmed.hassan@email.com" },
  { label: "Patient — Fatma (on warfarin)", email: "fatma.ali@email.com" },
  { label: "Doctor — Dr. Sarah (Internal Med.)", email: "dr.sarah@hospital.com" },
  { label: "Admin", email: "admin@hospital.com" },
  { label: "Lab desk — Nile Lab", email: "lab.desk@nilelab.demo" },
  { label: "Lab collector — Hany (home visits)", email: "collector@nilelab.demo" },
];

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const r = await api<{ redirect: string }>("/api/auth/login", { method: "POST", json: { email, password } });
      const next = new URLSearchParams(window.location.search).get("next");
      // only follow same-site relative paths (prevents open redirects)
      window.location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : r.redirect;
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  };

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
          <Field label="Email"><input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" /></Field>
          <Field label="Password"><input className={inputCls} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" /></Field>
          <Button type="submit" loading={loading} className="w-full"><LogIn className="w-4 h-4" />Sign in</Button>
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
