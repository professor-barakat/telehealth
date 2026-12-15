"use client";

// Self-service migration wizard: a hospital / radiology center moves its existing data into the platform's DB.
// 1 tenant → 2 source + file → 3 column mapping (CSV) → 4 validate & match preview → 5 import → done.
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Building2, ScanLine, FlaskConical, FileJson, FileSpreadsheet, Upload, Plus, ArrowRight, ArrowLeft,
  CheckCircle2, Loader2, Database, History, ShieldAlert, Server, Sparkles, FileText,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { SOURCE_LABELS, type BatchCounts, type ColumnMapping, type PreviewRow, type RowDecision, type RowStatus, type SourceType } from "@/lib/migration/types";
import { STANDARD_CODES } from "@/lib/migration/codes";
import type { FieldDef } from "@/lib/migration/csv";
import { api, postJson, sampleFile, TENANT_TYPES, type HospitalDto } from "@/components/admin/import/api";
import { StatusBadge, STATUS_META } from "@/components/admin/import/StatusBadge";

type Step = 1 | 2 | 3 | 4 | 5;
const STEPS = ["Tenant · الجهة", "Source · المصدر", "Mapping · ربط الأعمدة", "Preview · المراجعة", "Import · الاستيراد"];

const SOURCE_ICONS: Record<SourceType, React.ReactNode> = {
  csv_patients: <FileSpreadsheet className="w-5 h-5" />,
  csv_labs: <FlaskConical className="w-5 h-5" />,
  csv_imaging: <FileSpreadsheet className="w-5 h-5" />,
  fhir: <FileJson className="w-5 h-5" />,
  hl7: <FileText className="w-5 h-5" />,
  dicom: <ScanLine className="w-5 h-5" />,
  dicomweb: <Server className="w-5 h-5" />,
};
const SAMPLES: Partial<Record<SourceType, string[]>> = {
  csv_patients: ["patients.csv"],
  csv_labs: ["labs.csv"],
  csv_imaging: ["imaging.csv"],
  fhir: ["fhir-bundle.json"],
  hl7: ["lab-results.hl7"],
  dicom: ["dicom-ct-001.dcm", "dicom-ct-002.dcm", "dicom-mr-001.dcm", "dicom-cr-001.dcm"],
};
const isCsv = (s: SourceType | null) => s === "csv_patients" || s === "csv_labs" || s === "csv_imaging";

interface AnalyzeResult { headers: string[]; suggestedMapping: ColumnMapping; sampleRows: Record<string, string>[]; rowCount: number; fields: FieldDef[] }
interface PreviewResult { batchId: string; preview: PreviewRow[]; counts: BatchCounts }
interface CommitResult { counts: BatchCounts; stowed: number }

function RecordCell({ row }: { row: PreviewRow }) {
  const rec = row.record;
  const who =
    rec?.kind === "patient"
      ? rec.name
      : rec
        ? rec.patient.name ?? (rec.patient.nationalId ? `NID ${rec.patient.nationalId}` : `MRN ${rec.patient.mrn}`)
        : null;
  return (
    <div>
      {who && <div className="font-medium" dir="auto">{who}</div>}
      <div className={who ? "text-xs text-slate-500" : ""} dir="ltr">{row.summary}</div>
    </div>
  );
}

export default function AdminImportWizardPage() {
  const [step, setStep] = useState<Step>(1);
  const [hospitals, setHospitals] = useState<HospitalDto[]>([]);
  const [hospitalId, setHospitalId] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [newTenant, setNewTenant] = useState({ name: "", nameAr: "", type: "hospital" as HospitalDto["type"], city: "" });
  const [source, setSource] = useState<SourceType | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [pacs, setPacs] = useState({ baseUrl: "", studyDateFrom: "", studyDateTo: "", modality: "" });
  const [analysis, setAnalysis] = useState<AnalyzeResult | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [decisions, setDecisions] = useState<Record<number, RowDecision>>({});
  const [codeFixes, setCodeFixes] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<RowStatus | "all">("all");
  const [result, setResult] = useState<CommitResult | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const hospital = hospitals.find((h) => h.id === hospitalId);

  const loadHospitals = () =>
    api<{ hospitals: HospitalDto[] }>("/api/import/hospitals").then((d) => setHospitals(d.hospitals)).catch((e) => setError(e.message));
  useEffect(() => { loadHospitals(); }, []);

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setError(null);
    try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  };

  const createTenant = () =>
    run("Saving", async () => {
      const { hospital } = await postJson<{ hospital: HospitalDto }>("/api/import/hospitals", newTenant);
      await loadHospitals();
      setHospitalId(hospital.id);
      setShowNew(false);
      setNewTenant({ name: "", nameAr: "", type: "hospital", city: "" });
    });

  const useSample = () =>
    run("Loading sample", async () => {
      setFiles(await Promise.all((SAMPLES[source!] ?? []).map(sampleFile)));
    });

  const runPreview = (m: ColumnMapping = mapping) =>
    run("Validating & matching", async () => {
      let res: PreviewResult;
      if (source === "dicomweb") {
        res = await postJson<PreviewResult>("/api/import/dicomweb", {
          hospitalId, baseUrl: pacs.baseUrl, studyDateFrom: pacs.studyDateFrom || undefined,
          studyDateTo: pacs.studyDateTo || undefined, modality: pacs.modality || undefined,
        });
      } else {
        const fd = new FormData();
        fd.set("hospitalId", hospitalId);
        fd.set("sourceType", source!);
        files.forEach((f) => fd.append("files", f));
        if (isCsv(source)) fd.set("mapping", JSON.stringify(m));
        if (preview?.batchId) fd.set("replaceBatchId", preview.batchId);
        res = await api<PreviewResult>("/api/import/preview", { method: "POST", body: fd });
      }
      setPreview(res);
      setDecisions({});
      setCodeFixes({});
      setFilter(res.counts.review ? "review" : "all");
      setStep(4);
    });

  const next = () => {
    if (step === 1) return setStep(2);
    if (step === 2) {
      if (isCsv(source)) {
        return run("Reading columns", async () => {
          const fd = new FormData();
          fd.set("sourceType", source!);
          fd.set("file", files[0]);
          const a = await api<AnalyzeResult>("/api/import/analyze", { method: "POST", body: fd });
          setAnalysis(a);
          setMapping(a.suggestedMapping);
          setStep(3);
        });
      }
      return runPreview();
    }
    if (step === 3) return runPreview(mapping);
  };

  const commit = () =>
    run("Importing", async () => {
      const r = await postJson<CommitResult>(`/api/import/batches/${preview!.batchId}/commit`, { decisions });
      setResult(r);
      setStep(5);
      loadHospitals();
    });

  const unknownCodes = useMemo(() => {
    const set = new Set<string>();
    preview?.preview.forEach((r) => {
      if (r.kind === "observation" && r.status === "rejected" && r.record?.kind === "observation" && r.messages[0]?.includes("LOINC")) set.add(r.record.localCode);
    });
    return [...set];
  }, [preview]);

  const saveCodesAndRecheck = () =>
    run("Saving code mapping", async () => {
      const items = Object.entries(codeFixes).filter(([, v]) => v).map(([localCode, loinc]) => ({ localCode, loinc }));
      await postJson("/api/import/code-mappings", { hospitalId, items });
    }).then(() => runPreview());

  const reset = () => {
    setStep(2); setSource(null); setFiles([]); setAnalysis(null); setMapping({}); setPreview(null); setResult(null); setDecisions({});
  };

  const canNext =
    (step === 1 && !!hospitalId) ||
    (step === 2 && !!source && (source === "dicomweb" ? /^https?:\/\//.test(pacs.baseUrl) : files.length > 0)) ||
    (step === 3 && !!analysis && analysis.fields.filter((f) => f.required).every((f) => mapping[f.key]));

  const rows = preview?.preview.filter((r) => filter === "all" || r.status === filter) ?? [];
  const pendingReview = preview?.preview.filter((r) => r.status === "review" && !decisions[r.index]).length ?? 0;

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Data Migration</h1>
          <p className="text-sm text-slate-500 mt-1">
            Hospitals and radiology centers move their existing records into the platform. Nothing is written until you approve the preview.
            <span className="block" dir="rtl">نقل بيانات المستشفيات ومراكز الأشعة للمنصة: مفيش حاجة بتتكتب قبل ما توافق على المراجعة.</span>
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/admin/import/history" className="inline-flex items-center gap-2 px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white hover:bg-slate-50">
            <History className="w-4 h-4" /> Import history
          </Link>
          <Link href="/admin/import/quarantine" className="inline-flex items-center gap-2 px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white hover:bg-slate-50">
            <ShieldAlert className="w-4 h-4" /> Quarantine
          </Link>
        </div>
      </div>

      {/* Stepper */}
      <ol className="grid grid-cols-5 gap-2">
        {STEPS.map((s, i) => {
          const n = (i + 1) as Step;
          const skipped = n === 3 && step > 3 && !isCsv(source);
          return (
            <li key={s} className={cn("rounded-lg border px-3 py-2 text-xs font-medium",
              step === n ? "border-slate-800 bg-slate-800 text-white" : step > n ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-slate-200 bg-white text-slate-500",
              skipped && "opacity-50")}>
              <span className="mr-1">{n}.</span>{s}{skipped ? " (n/a)" : ""}
            </li>
          );
        })}
      </ol>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {/* Step 1: tenant */}
      {step === 1 && (
        <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <h2 className="font-semibold text-slate-900">Which hospital or center is this data from?</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {hospitals.map((h) => (
              <button key={h.id} onClick={() => setHospitalId(h.id)}
                className={cn("text-left rounded-xl border p-4 hover:border-slate-400", hospitalId === h.id ? "border-slate-800 ring-2 ring-slate-800/10" : "border-slate-200")}>
                <div className="flex items-start justify-between gap-2">
                  <div className="p-2 rounded-lg bg-slate-100 text-slate-700">{h.type === "radiology_center" ? <ScanLine className="w-5 h-5" /> : h.type === "lab" ? <FlaskConical className="w-5 h-5" /> : <Building2 className="w-5 h-5" />}</div>
                  <span className={cn("text-xs px-2 py-0.5 rounded-full", h.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800")}>{h.status}</span>
                </div>
                <div className="mt-3 font-semibold text-slate-900">{h.name}</div>
                {h.nameAr && <div className="text-sm text-slate-600" dir="rtl">{h.nameAr}</div>}
                <div className="mt-2 text-xs text-slate-500">{TENANT_TYPES[h.type].en} · {h.city ?? "—"} · {h._count.batches} imports · {h._count.identifiers} patient records</div>
              </button>
            ))}
            <button onClick={() => setShowNew(true)} className="rounded-xl border border-dashed border-slate-300 p-4 text-slate-600 hover:bg-slate-50 flex flex-col items-center justify-center gap-2">
              <Plus className="w-5 h-5" /> Onboard a new hospital / center
            </button>
          </div>
          {showNew && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
              <input aria-label="Name (English)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Name (English)" value={newTenant.name} onChange={(e) => setNewTenant({ ...newTenant, name: e.target.value })} />
              <input aria-label="الاسم بالعربي" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" dir="rtl" placeholder="الاسم بالعربي" value={newTenant.nameAr} onChange={(e) => setNewTenant({ ...newTenant, nameAr: e.target.value })} />
              <select aria-label="Organization type" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={newTenant.type} onChange={(e) => setNewTenant({ ...newTenant, type: e.target.value as HospitalDto["type"] })}>
                {Object.entries(TENANT_TYPES).map(([k, v]) => <option key={k} value={k}>{v.en} · {v.ar}</option>)}
              </select>
              <div className="flex gap-2">
                <input aria-label="City" className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="City" value={newTenant.city} onChange={(e) => setNewTenant({ ...newTenant, city: e.target.value })} />
                <button disabled={newTenant.name.trim().length < 2 || !!busy} onClick={createTenant} className="px-3 py-2 rounded-lg bg-slate-800 text-white text-sm disabled:opacity-50">Add</button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Step 2: source */}
      {step === 2 && (
        <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-5">
          <h2 className="font-semibold text-slate-900">What are you importing for {hospital?.name}?</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(Object.keys(SOURCE_LABELS) as SourceType[]).map((s) => (
              <button key={s} onClick={() => { setSource(s); setFiles([]); }}
                className={cn("text-left rounded-xl border p-4 hover:border-slate-400", source === s ? "border-slate-800 ring-2 ring-slate-800/10" : "border-slate-200")}>
                <div className="flex items-center gap-2 text-slate-800">{SOURCE_ICONS[s]}<span className="font-medium">{SOURCE_LABELS[s].en}</span></div>
                <div className="text-sm text-slate-500 mt-1" dir="rtl">{SOURCE_LABELS[s].ar}</div>
              </button>
            ))}
          </div>

          {source && source !== "dicomweb" && (
            <div className="rounded-xl border border-dashed border-slate-300 p-5 flex flex-col md:flex-row md:items-center gap-4">
              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 text-white text-sm cursor-pointer w-fit">
                <Upload className="w-4 h-4" /> Choose file{source === "dicom" ? "s" : ""}
                <input type="file" className="hidden" accept={SOURCE_LABELS[source].accept} multiple={source === "dicom"}
                  onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
              </label>
              <button onClick={useSample} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 text-sm hover:bg-slate-50 w-fit">
                <Sparkles className="w-4 h-4" /> Use demo sample
              </button>
              <div className="text-sm text-slate-600">
                {files.length ? files.map((f) => f.name).join(", ") + ` (${(files.reduce((n, f) => n + f.size, 0) / 1024).toFixed(0)} KB)` : "No file selected"}
              </div>
            </div>
          )}
          {source === "dicomweb" && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
              <input aria-label="DICOMweb base URL" className="md:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="DICOMweb base URL, e.g. http://pacs.center.local:8042/dicom-web"
                value={pacs.baseUrl} onChange={(e) => setPacs({ ...pacs, baseUrl: e.target.value })} />
              <input aria-label="Studies from date" type="date" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={pacs.studyDateFrom} onChange={(e) => setPacs({ ...pacs, studyDateFrom: e.target.value })} />
              <input aria-label="Studies to date" type="date" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={pacs.studyDateTo} onChange={(e) => setPacs({ ...pacs, studyDateTo: e.target.value })} />
              <p className="md:col-span-4 text-xs text-slate-500">Only study metadata (QIDO-RS) is read; images stay in the center&apos;s PACS and open through the viewer link.</p>
            </div>
          )}
        </section>
      )}

      {/* Step 3: CSV mapping */}
      {step === 3 && analysis && (
        <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div>
            <h2 className="font-semibold text-slate-900">Match your columns to platform fields</h2>
            <p className="text-sm text-slate-500">{analysis.rowCount} rows found. Columns were matched automatically from their names (Arabic or English); fix any that are wrong.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3">
            {analysis.fields.map((f) => (
              <div key={f.key} className="flex items-center gap-3">
                <div className="w-48 text-sm">
                  <div className="font-medium text-slate-800">{f.label}{f.required && <span className="text-red-600"> *</span>}</div>
                  <div className="text-xs text-slate-500" dir="rtl">{f.labelAr}</div>
                </div>
                <select aria-label={`Column for ${f.label}`} className={cn("flex-1 rounded-lg border px-3 py-2 text-sm", mapping[f.key] ? "border-emerald-300 bg-emerald-50/40" : f.required ? "border-red-300" : "border-slate-300")}
                  value={mapping[f.key] ?? ""} onChange={(e) => setMapping({ ...mapping, [f.key]: e.target.value || undefined })}>
                  <option value="">— not in file —</option>
                  {analysis.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                </select>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="min-w-full text-xs">
              <thead className="bg-slate-50"><tr>{analysis.headers.map((h) => <th key={h} className="px-3 py-2 text-left font-medium text-slate-600 whitespace-nowrap">{h}</th>)}</tr></thead>
              <tbody>{analysis.sampleRows.map((r, i) => <tr key={i} className="border-t border-slate-100">{analysis.headers.map((h) => <td key={h} className="px-3 py-1.5 whitespace-nowrap text-slate-700">{r[h]}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </section>
      )}

      {/* Step 4: preview */}
      {step === 4 && preview && (
        <section className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
            <button onClick={() => setFilter("all")} className={cn("rounded-xl border bg-white p-3 text-left", filter === "all" ? "border-slate-800" : "border-slate-200")}>
              <div className="text-2xl font-bold text-slate-900">{preview.counts.total}</div><div className="text-xs text-slate-500">All rows</div>
            </button>
            {(["new", "matched", "review", "duplicate", "rejected"] as RowStatus[]).map((s) => (
              <button key={s} onClick={() => setFilter(s)} className={cn("rounded-xl border p-3 text-left", STATUS_META[s].cls, filter === s && "ring-2 ring-slate-800/30")}>
                <div className="text-2xl font-bold">{preview.counts[s]}</div><div className="text-xs">{STATUS_META[s].en} · {STATUS_META[s].ar}</div>
              </button>
            ))}
          </div>

          {unknownCodes.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3">
              <div className="text-sm font-medium text-amber-900">{unknownCodes.length} lab code(s) from {hospital?.name} aren&apos;t mapped to LOINC yet. Map them once and every future import reuses it.</div>
              {unknownCodes.map((c) => (
                <div key={c} className="flex items-center gap-3">
                  <code className="w-32 text-sm font-semibold">{c}</code>
                  <ArrowRight className="w-4 h-4 text-amber-700" />
                  <select aria-label={`LOINC code for ${c}`} className="flex-1 max-w-md rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm" value={codeFixes[c] ?? ""} onChange={(e) => setCodeFixes({ ...codeFixes, [c]: e.target.value })}>
                    <option value="">Choose standard test…</option>
                    {STANDARD_CODES.map((s) => <option key={s.loinc} value={s.loinc}>{s.label} — LOINC {s.loinc} ({s.unit})</option>)}
                  </select>
                </div>
              ))}
              <button disabled={!Object.values(codeFixes).some(Boolean) || !!busy} onClick={saveCodesAndRecheck} className="px-3 py-1.5 rounded-lg bg-amber-700 text-white text-sm disabled:opacity-50">Save mapping & re-check</button>
            </div>
          )}

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto max-h-[560px]">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 sticky top-0 z-10">
                  <tr className="text-left text-xs text-slate-600">
                    <th className="px-3 py-2">Row</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Record</th><th className="px-3 py-2">What will happen</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.index} className="border-t border-slate-100 align-top">
                      <td className="px-3 py-2 text-slate-500">{r.index}</td>
                      <td className="px-3 py-2 text-slate-600 capitalize">{r.kind}</td>
                      <td className="px-3 py-2"><StatusBadge status={r.status} /></td>
                      <td className="px-3 py-2 text-slate-800 max-w-xs">
                        <RecordCell row={r} />
                      </td>
                      <td className="px-3 py-2 text-slate-600 max-w-md">
                        <ul className="space-y-0.5" dir="rtl">{r.messages.map((m, i) => <li key={i} className={i ? "text-xs text-slate-500" : ""}>{m}</li>)}</ul>
                        {r.status === "review" && (
                          <div className="mt-2 space-y-1.5 rounded-lg border border-amber-200 bg-amber-50/60 p-2">
                            {r.candidates?.map((c) => (
                              <label key={c.patientId} className="flex items-start gap-2 text-xs cursor-pointer">
                                <input type="radio" name={`d-${r.index}`} checked={decisions[r.index]?.action === "merge" && (decisions[r.index] as { patientId: string }).patientId === c.patientId}
                                  onChange={() => setDecisions({ ...decisions, [r.index]: { action: "merge", patientId: c.patientId } })} />
                                <span>Same person as <b dir="auto">{c.name}</b> ({c.nationalId ?? "no national ID"}, {c.dateOfBirth}) · {Math.round(c.score * 100)}% · {c.reasons.join("، ")}</span>
                              </label>
                            ))}
                            <label className="flex items-center gap-2 text-xs cursor-pointer">
                              <input type="radio" name={`d-${r.index}`} checked={decisions[r.index]?.action === "new"} onChange={() => setDecisions({ ...decisions, [r.index]: { action: "new" } })} />
                              Different person: create a new patient
                            </label>
                            <label className="flex items-center gap-2 text-xs cursor-pointer">
                              <input type="radio" name={`d-${r.index}`} checked={decisions[r.index]?.action === "skip"} onChange={() => setDecisions({ ...decisions, [r.index]: { action: "skip" } })} />
                              Not sure: send to quarantine
                            </label>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                  {!rows.length && <tr><td colSpan={5} className="px-3 py-8 text-center text-slate-500">No rows in this filter.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
          <p className="text-xs text-slate-500">
            Imported results are saved as <b>external, unverified</b> data until a doctor reviews them. Rejected rows and undecided reviews go to quarantine; the whole import can be rolled back from the history page.
          </p>
        </section>
      )}

      {/* Step 5: done */}
      {step === 5 && result && (
        <section className="bg-white rounded-xl border border-emerald-200 p-6 space-y-4">
          <div className="flex items-center gap-3 text-emerald-800"><CheckCircle2 className="w-6 h-6" /><h2 className="text-lg font-semibold">Import finished for {hospital?.name}</h2></div>
          <div className="grid grid-cols-2 md:grid-cols-6 gap-3 text-sm">
            {[
              ["New patients", result.counts.createdPatients], ["Linked patients", result.counts.linkedPatients], ["Lab results", result.counts.observations],
              ["Imaging studies", result.counts.imagingStudies], ["Skipped duplicates", (result.counts.skipped ?? 0) + (result.counts.duplicate ?? 0)], ["Quarantined", result.counts.quarantined],
            ].map(([l, v]) => (
              <div key={l as string} className="rounded-lg border border-slate-200 p-3"><div className="text-2xl font-bold text-slate-900">{v ?? 0}</div><div className="text-xs text-slate-500">{l}</div></div>
            ))}
          </div>
          {result.stowed > 0 && <p className="text-sm text-slate-600">{result.stowed} DICOM stud{result.stowed === 1 ? "y" : "ies"} sent to the platform PACS.</p>}
          <div className="flex gap-2">
            <button onClick={reset} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 text-white text-sm"><Database className="w-4 h-4" /> Import another file</button>
            <Link href="/admin/import/history" className="px-4 py-2 rounded-lg border border-slate-200 text-sm">View history / roll back</Link>
            {!!result.counts.quarantined && <Link href="/admin/import/quarantine" className="px-4 py-2 rounded-lg border border-slate-200 text-sm">Review quarantine</Link>}
          </div>
        </section>
      )}

      {/* Navigation */}
      {step < 5 && (
        <div className="flex items-center justify-between">
          <button disabled={step === 1 || !!busy} onClick={() => setStep((step === 4 && !isCsv(source) ? 2 : step - 1) as Step)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white text-sm disabled:opacity-40">
            <ArrowLeft className="w-4 h-4" /> Back
          </button>
          {step < 4 ? (
            <button disabled={!canNext || !!busy} onClick={next} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 text-white text-sm disabled:opacity-40">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />} {busy ?? (step === 3 || (step === 2 && !isCsv(source)) ? "Validate & preview" : "Next")}
            </button>
          ) : (
            <div className="flex items-center gap-3">
              {pendingReview > 0 && <span className="text-xs text-amber-800">{pendingReview} review row(s) undecided → quarantine</span>}
              <button disabled={!!busy || !preview || preview.counts.new + preview.counts.matched + preview.counts.review === 0} onClick={commit}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm disabled:opacity-40">
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />} {busy ?? "Import approved rows"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
