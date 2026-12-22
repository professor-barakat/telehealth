"use client";

import React, { useState } from "react";
import { useLang } from "@/components/shared/AppShell";
import { Upload, FileText, Sparkles, ExternalLink, CheckCircle2 } from "lucide-react";
import { api, useApi } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import { AIMeta, Badge, Button, Card, Empty, ErrorBox, Field, Loading, PageHeader, inputCls } from "@/components/ui";

interface Doc { id: string; name: string; type: string; mimeType: string; sizeBytes: number; isExternal: boolean; sourceSystem: string | null; status: string; extractedText: string | null; uploadedAt: string }
interface Extract { summary: string; values: { label: string; value: number; unit: string }[]; savedValues: number; confidence: number; provider: string }

const TYPES = [["lab_result", "نتيجة تحاليل"], ["imaging", "أشعة"], ["referral_letter", "جواب تحويل"], ["prescription", "روشتة ورقية"], ["other", "أخرى"]];

export default function PatientDocumentsPage() {
  const { t } = useLang();
  const docs = useApi<Doc[]>("/api/documents");
  const [file, setFile] = useState<File | null>(null);
  const [type, setType] = useState("lab_result");
  const [external, setExternal] = useState(false);
  const [source, setSource] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, Extract>>({});

  const upload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setBusy("upload"); setError(null);
    try {
      const fd = new FormData();
      fd.set("file", file); fd.set("type", type); fd.set("isExternal", String(external)); fd.set("sourceSystem", source);
      const doc = await api<Doc>("/api/documents", { method: "POST", body: fd });
      setFile(null); (e.target as HTMLFormElement).reset(); docs.reload();
      await extract(doc.id); // OCR right away
    } catch (err) { setError((err as Error).message); } finally { setBusy(null); }
  };
  const extract = async (id: string) => {
    setBusy(id); setError(null);
    try { const r = await api<Extract>(`/api/documents/${id}/extract`, { method: "POST" }); setResults((s) => ({ ...s, [id]: r })); docs.reload(); }
    catch (err) { setError((err as Error).message); } finally { setBusy(null); }
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t("Uploaded files", "المستندات")} subtitle="ارفع تحاليلك أو أشعتك أو روشتة ورقية أو تقرير من مستشفى تانية. الذكاء الاصطناعي بيقرا الورقة (OCR) ويطلع القيم للدكتور يراجعها." />
      <Card title="رفع ملف" icon={<Upload className="w-4 h-4 text-brand-600" />}>
        <form onSubmit={upload} className="space-y-4" dir="rtl">
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="الملف (PDF / صورة / TXT — حد أقصى 10MB)"><input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt" className={inputCls} onChange={(e) => setFile(e.target.files?.[0] ?? null)} required /></Field>
            <Field label="النوع"><select className={inputCls} value={type} onChange={(e) => setType(e.target.value)}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={external} onChange={(e) => setExternal(e.target.checked)} />من معمل/مركز أشعة/مستشفى بره</label>
          {external && <Field label="اسم الجهة"><input className={inputCls} value={source} onChange={(e) => setSource(e.target.value)} placeholder="مثال: معامل البرج، ألفا سكان" /></Field>}
          <ErrorBox error={error} />
          <div className="flex justify-end"><Button type="submit" loading={busy === "upload"} disabled={!file}><Upload className="w-4 h-4" />ارفع واقرأ الملف</Button></div>
        </form>
      </Card>
      <Card title="ملفاتك" icon={<FileText className="w-4 h-4 text-muted" />}>
        {docs.loading && !docs.data ? <Loading /> : !docs.data?.length ? <Empty>مفيش ملفات.</Empty> : (
          <div className="divide-y divide-slate-100">
            {docs.data.map((d) => (
              <div key={d.id} className="py-3 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-ink">{d.name}</p>
                    <p className="text-xs text-muted">{d.type} · {(d.sizeBytes / 1024).toFixed(0)} KB · {formatDate(d.uploadedAt)} {d.isExternal && <Badge className="bg-amber-100 text-amber-800">external{d.sourceSystem ? `: ${d.sourceSystem}` : ""}</Badge>}</p>
                  </div>
                  <div className="flex gap-2">
                    <a href={`/api/documents/${d.id}/file`} target="_blank" rel="noreferrer"><Button variant="secondary"><ExternalLink className="w-4 h-4" />Open</Button></a>
                    <Button variant="ai" loading={busy === d.id} onClick={() => extract(d.id)}><Sparkles className="w-4 h-4" />{d.status === "processed" ? "Re-read" : "Read (OCR)"}</Button>
                  </div>
                </div>
                {results[d.id] ? (
                  <div className="rounded-lg bg-page border border-line p-3 space-y-2">
                    <p className="text-sm text-slate-800">{results[d.id].summary}</p>
                    {results[d.id].values.length > 0 && (
                      <ul className="text-xs text-slate-700 grid sm:grid-cols-2 gap-1">{results[d.id].values.map((v, i) => <li key={i}>• {v.label}: <b>{v.value}</b> {v.unit}</li>)}</ul>
                    )}
                    <p className="text-xs text-emerald-700 flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" />{results[d.id].savedValues} قيمة اتسجلت في ملفك (غير مؤكدة لحد ما الدكتور يراجعها)</p>
                    <AIMeta provider={results[d.id].provider} confidence={results[d.id].confidence} note="Values are unverified until your doctor confirms them" />
                  </div>
                ) : d.extractedText ? <p className="text-xs text-muted line-clamp-2">{d.extractedText}</p> : null}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
