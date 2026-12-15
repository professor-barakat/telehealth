"use client";
import React from "react";
import { Loader2, Sparkles, AlertTriangle, FileText, Info } from "lucide-react";
import { cn } from "@/lib/utils";

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 text-balance">{title}</h1>
        {subtitle && <p className="text-sm text-slate-500 mt-1">{subtitle}</p>}
      </div>
      {children && <div className="flex items-center gap-2 flex-wrap [&>select]:max-w-full">{children}</div>}
    </div>
  );
}

export function Card({ title, icon, actions, children, className }: { title?: React.ReactNode; icon?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("bg-white rounded-xl border border-slate-200 shadow-sm", className)}>
      {title && (
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">{icon}{title}</h2>
          {actions}
        </div>
      )}
      <div className="p-4 sm:p-5">{children}</div>
    </div>
  );
}

export function Button({ variant = "primary", loading, className, children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" | "ghost" | "ai"; loading?: boolean }) {
  const styles = {
    primary: "bg-blue-600 text-white hover:bg-blue-700",
    secondary: "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50",
    danger: "bg-rose-600 text-white hover:bg-rose-700",
    ghost: "text-slate-600 hover:bg-slate-100",
    ai: "bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100",
  }[variant];
  return (
    <button {...props} disabled={props.disabled || loading} className={cn("inline-flex items-center justify-center gap-2 px-4 py-2 min-h-10 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed", styles, className)}>
      {loading && <Loader2 className="w-4 h-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Badge({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize", className ?? "bg-slate-100 text-slate-700")}>{children}</span>;
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return <div role="status" className="flex items-center gap-2 text-sm text-slate-500 p-6"><Loader2 className="w-4 h-4 animate-spin" />{label}</div>;
}

export function ErrorBox({ error }: { error: string | null | undefined }) {
  if (!error) return null;
  return <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />{error}</div>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="text-center text-sm text-slate-500 py-6">{children}</div>;
}

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-slate-700 mb-1.5">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-slate-500 mt-1">{hint}</span>}
    </label>
  );
}

// 16px text on phones: iOS Safari zooms the page into any field with smaller text.
export const inputCls = "w-full min-w-0 px-3 py-2 min-h-10 text-base sm:text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500";

/** Wraps a wide table so it scrolls sideways inside its card instead of widening the page on a phone. */
export function TableScroll({ children }: { children: React.ReactNode }) {
  return <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">{children}</div>;
}

/** Shows where an AI output came from and how confident it is — required next to every AI output. */
export function AIMeta({ provider, model, confidence, note }: { provider?: string | null; model?: string | null; confidence?: number | null; note?: string }) {
  const pct = confidence == null ? null : Math.round(confidence * 100);
  const color = pct == null ? "bg-slate-300" : pct >= 75 ? "bg-emerald-500" : pct >= 50 ? "bg-amber-500" : "bg-rose-500";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
      <span className="inline-flex items-center gap-1 font-medium text-indigo-700"><Sparkles className="w-3 h-3" />AI draft</span>
      {provider && <span>{provider === "mock" ? "offline rule-based mode" : model || provider}</span>}
      {pct != null && (
        <span className="inline-flex items-center gap-1.5">
          confidence
          <span className="w-16 h-1.5 rounded-full bg-slate-200 overflow-hidden" aria-hidden><span className={cn("block h-full", color)} style={{ width: `${pct}%` }} /></span>
          {pct}%
        </span>
      )}
      <span className="inline-flex items-center gap-1"><Info className="w-3 h-3" />{note ?? "Needs clinician review"}</span>
    </div>
  );
}

export interface SourceRef { id: string; type: string; refId: string; label: string }

export function Sources({ sources }: { sources?: SourceRef[] | null }) {
  if (!sources?.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5 mt-2">
      {sources.map((s) => (
        <span key={s.id} title={s.type} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-[11px] text-slate-600">
          <FileText className="w-3 h-3" />{s.id}: {s.label}
        </span>
      ))}
    </div>
  );
}
