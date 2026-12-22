"use client";

// T-090: review likely duplicate patient records. Shows identity facts only, never clinical content.
import React, { useState } from "react";
import { useLang } from "@/components/shared/AppShell";
import { GitMerge } from "lucide-react";
import { api, useApi } from "@/lib/api";
import { Badge, Button, Card, Empty, ErrorBox, Loading, PageHeader, inputCls } from "@/components/ui";

interface P { id: string; name: string; dateOfBirth: string; gender: string; nationalId: string | null; phone: string | null; hospitals: number; since: string }
interface Pair { a: P; b: P; score: number; decision: "same" | "review"; reasons: string[] }

function Person({ p, keep, onKeep }: { p: P; keep: boolean; onKeep: () => void }) {
  return (
    <label className={`flex-1 rounded-lg border p-3 text-sm cursor-pointer ${keep ? "border-brand-500 bg-brand-50" : "border-line"}`}>
      <div className="flex items-center gap-2">
        <input type="radio" checked={keep} onChange={onKeep} />
        <b dir="auto">{p.name}</b>
        {keep && <Badge className="bg-brand-100 text-brand-800">keep</Badge>}
      </div>
      <div className="mt-1 text-muted space-y-0.5">
        <div>Born {p.dateOfBirth} · {p.gender}</div>
        <div>National ID {p.nationalId ?? "—"} · Mobile {p.phone ?? "—"}</div>
        <div>On the platform since {p.since} · {p.hospitals} hospital record{p.hospitals === 1 ? "" : "s"}</div>
      </div>
    </label>
  );
}

function PairRow({ pair, done }: { pair: Pair; done: () => void }) {
  const [keepA, setKeepA] = useState(true);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [survivor, merged] = keepA ? [pair.a, pair.b] : [pair.b, pair.a];
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setErr(null);
    try { await fn(); done(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-3 py-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge className={pair.decision === "same" ? "bg-rose-100 text-rose-800" : "bg-amber-100 text-amber-800"}>{Math.round(pair.score * 100)}% match</Badge>
        {pair.reasons.map((r) => <Badge key={r}>{r}</Badge>)}
      </div>
      <div className="flex flex-col sm:flex-row gap-3">
        <Person p={pair.a} keep={keepA} onKeep={() => setKeepA(true)} />
        <Person p={pair.b} keep={!keepA} onKeep={() => setKeepA(false)} />
      </div>
      <ErrorBox error={err} />
      <div className="flex flex-col sm:flex-row gap-2">
        <input aria-label="Reason for merging" className={inputCls} placeholder="Why these are the same person (kept in the audit log)" value={reason} onChange={(e) => setReason(e.target.value)} />
        <Button disabled={reason.trim().length < 5} loading={busy}
          onClick={() => run(() => api("/api/admin/mpi/merge", { method: "POST", json: { survivorId: survivor.id, mergedId: merged.id, reason } }))}>
          Merge into the kept record
        </Button>
        <Button variant="secondary" loading={busy} onClick={() => run(() => api("/api/admin/mpi/not-duplicate", { method: "POST", json: { aId: pair.a.id, bId: pair.b.id } }))}>
          Different people
        </Button>
      </div>
    </div>
  );
}

export default function AdminPatients() {
  const { t } = useLang();
  const { data, error, loading, reload } = useApi<Pair[]>("/api/admin/mpi/duplicates");
  return (
    <div className="space-y-6">
      <PageHeader title={t("Duplicate patients", "ملفات مرضى مكررة")} subtitle={t("Records that look like the same person. Merging moves every visit, result and prescription to the kept record and switches the other account off. It can't be undone from here.", "ملفات شكلها لنفس الشخص. الدمج بينقل كل الزيارات والنتايج والروشتات للملف اللي هيفضل ويقفل التاني، ومينفعش يترجع من هنا.")} />
      <ErrorBox error={error} />
      <Card title={t("Possible duplicates", "ملفات ممكن تكون مكررة")} icon={<GitMerge className="w-4 h-4 text-brand-600" />}>
        {loading ? <Loading /> : !data?.length ? <Empty>No likely duplicates right now.</Empty> : (
          <div className="divide-y divide-slate-100">{data.map((p) => <PairRow key={`${p.a.id}|${p.b.id}`} pair={p} done={reload} />)}</div>
        )}
      </Card>
    </div>
  );
}
