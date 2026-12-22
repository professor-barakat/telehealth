"use client";

// T-070: payments and refunds. Shows what was paid for, never clinical content.
import React, { useState } from "react";
import { useLang } from "@/components/shared/AppShell";
import { Wallet } from "lucide-react";
import { api, useApi } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import { Badge, Button, Card, Empty, ErrorBox, Loading, PageHeader, inputCls } from "@/components/ui";

interface Pay { id: string; kind: string; refId: string; amountPiasters: number; refundedPiasters: number; provider: string; providerRef: string | null; status: string; createdAt: string }

const COLOR: Record<string, string> = { paid: "bg-emerald-100 text-emerald-800", pending: "bg-slate-100 text-slate-700", failed: "bg-rose-100 text-rose-800", partially_refunded: "bg-amber-100 text-amber-800", refunded: "bg-brand-100 text-brand-800" };

function Refund({ p, done }: { p: Pay; done: () => void }) {
  const left = (p.amountPiasters - p.refundedPiasters) / 100;
  const [amount, setAmount] = useState(String(left));
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true); setErr(null);
    try { await api(`/api/admin/payments/${p.id}/refund`, { method: "POST", json: { amountEgp: Number(amount), reason } }); done(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="flex flex-col sm:flex-row gap-2 items-start mt-2">
      <input aria-label="Refund amount (EGP)" className={inputCls + " sm:w-28"} type="number" min="0.01" step="0.01" max={left} value={amount} onChange={(e) => setAmount(e.target.value)} />
      <input aria-label="Reason (kept in the audit log)" className={inputCls} placeholder="Reason (kept in the audit log)" value={reason} onChange={(e) => setReason(e.target.value)} />
      <Button variant="danger" loading={busy} disabled={reason.trim().length < 3 || !(Number(amount) > 0)} onClick={go}>Refund</Button>
      <ErrorBox error={err} />
    </div>
  );
}

export default function AdminPayments() {
  const { t } = useLang();
  const { data, error, loading, reload } = useApi<Pay[]>("/api/payments");
  const total = (data ?? []).filter((p) => ["paid", "partially_refunded"].includes(p.status)).reduce((s, p) => s + p.amountPiasters - p.refundedPiasters, 0) / 100;
  return (
    <div className="space-y-6">
      <PageHeader title={t("Payments", "المدفوعات")} subtitle={`Money changes state only on a signed gateway callback. Kept after refunds: ${total} EGP.`} />
      <ErrorBox error={error} />
      <Card title={t("Latest payments", "آخر المدفوعات")} icon={<Wallet className="w-4 h-4 text-brand-600" />}>
        {loading ? <Loading /> : !data?.length ? <Empty>No payments yet.</Empty> : (
          <div className="divide-y divide-slate-100">
            {data.map((p) => (
              <div key={p.id} className="py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className={COLOR[p.status]}>{p.status.replace("_", " ")}</Badge>
                  <b>{p.amountPiasters / 100} EGP</b>
                  {p.refundedPiasters > 0 && <span className="text-muted">refunded {p.refundedPiasters / 100}</span>}
                  <span className="text-muted">{p.kind.replace("_", " ")} · {p.provider}{p.providerRef ? ` · ${p.providerRef}` : ""} · {formatDate(p.createdAt)}</span>
                </div>
                {["paid", "partially_refunded"].includes(p.status) && <Refund p={p} done={reload} />}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
