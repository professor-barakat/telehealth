"use client";

// T-070: demo checkout page. With a real gateway the patient pays on the gateway's own page instead.
import React, { useState } from "react";
import Link from "next/link";
import { api, useApi } from "@/lib/api";
import { Button, ErrorBox, Loading } from "@/components/ui";

interface P { id: string; kind: string; amountEgp: number; status: string; provider: string }

export function DemoCheckout({ id }: { id: string }) {
  const { data, error, loading, reload } = useApi<P>(`/api/payments/${id}/demo`);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const go = async (outcome: "paid" | "failed") => {
    setBusy(true); setErr(null);
    try { await api(`/api/payments/${id}/demo`, { method: "POST", json: { outcome } }); reload(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const back = data?.kind === "lab_order" ? "/patient/labs" : "/patient/appointments";
  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6" dir="rtl">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <h1 className="text-xl font-bold text-slate-900">الدفع</h1>
        <p className="text-xs rounded-lg bg-amber-50 border border-amber-200 text-amber-900 p-2">دي صفحة دفع تجريبية. مفيش فلوس حقيقية بتتحرك.</p>
        <ErrorBox error={error || err} />
        {loading || !data ? <Loading /> : data.status === "paid" ? (
          <p className="rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 p-4">تم دفع {data.amountEgp} جنيه.</p>
        ) : (
          <>
            <p className="text-lg">المطلوب: <b>{data.amountEgp} جنيه</b></p>
            {data.status === "failed" && <p className="text-sm text-rose-700">المحاولة اللي فاتت فشلت. جرب تاني.</p>}
            <div className="flex gap-2">
              <Button loading={busy} onClick={() => go("paid")}>ادفع</Button>
              <Button variant="secondary" loading={busy} onClick={() => go("failed")}>جرّب دفع فاشل</Button>
            </div>
          </>
        )}
        <Link href={back} className="text-sm text-brand-600 hover:underline">رجوع</Link>
      </div>
    </main>
  );
}
