"use client";
import React from "react";
import { Loader2, Sparkles, AlertTriangle, FileText, Info } from "lucide-react";
import { cn } from "@/lib/utils";

/** Reads the page language when the component sits inside a portal; plain English elsewhere. */
function useMaybeLang(): { ar: boolean } {
  const [ar, setAr] = React.useState(false);
  React.useEffect(() => {
    const read = () => setAr(document.documentElement.lang === "ar");
    read();
    const mo = new MutationObserver(read); // the language switch rewrites <html lang>
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    return () => mo.disconnect();
  }, []);
  return { ar };
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl sm:text-2xl font-bold text-ink text-balance">{title}</h1>
        {subtitle && <p className="text-sm text-muted mt-1">{subtitle}</p>}
      </div>
      {children && <div className="flex items-center gap-2 flex-wrap [&>select]:max-w-full">{children}</div>}
    </div>
  );
}

export function Card({ title, icon, actions, children, className }: { title?: React.ReactNode; icon?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("bg-white rounded-2xl border border-line", className)}>
      {title && (
        <div className="px-4 sm:px-5 pt-4 pb-1 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-ink flex items-center gap-2">{icon}{title}</h2>
          {actions}
        </div>
      )}
      <div className="p-4 sm:p-5">{children}</div>
    </div>
  );
}

export function Button({ variant = "primary", loading, className, children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" | "ghost" | "ai"; loading?: boolean }) {
  const styles = {
    primary: "bg-brand-600 text-white hover:bg-brand-700",
    secondary: "bg-white border border-brand-200 text-brand-600 hover:bg-brand-50",
    danger: "bg-rose-600 text-white hover:bg-rose-700",
    ghost: "text-slate-600 hover:bg-slate-100",
    ai: "bg-[#F3F4FF] border border-[#C7CBFB] text-indigo-700 hover:bg-indigo-100",
  }[variant];
  return (
    <button {...props} disabled={props.disabled || loading} className={cn("inline-flex items-center justify-center gap-2 px-4 py-2 min-h-11 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors disabled:opacity-50 disabled:cursor-not-allowed", styles, className)}>
      {loading && <Loader2 className="w-4 h-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Badge({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize whitespace-nowrap", className ?? "bg-slate-100 text-slate-700")}>{children}</span>;
}

export function Loading({ label }: { label?: string }) {
  const { ar } = useMaybeLang();
  label ??= ar ? "جاري التحميل…" : "Loading…";
  return <div role="status" className="flex items-center gap-2 text-sm text-muted p-6"><Loader2 className="w-4 h-4 animate-spin text-brand-600" />{label}</div>;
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
      <span className="block text-[13px] font-semibold text-ink mb-1.5">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-slate-500 mt-1">{hint}</span>}
    </label>
  );
}

// 16px text on phones: iOS Safari zooms the page into any field with smaller text.
export const inputCls = "w-full min-w-0 px-3 py-2 min-h-11 text-base sm:text-sm text-ink border border-[#C9D4DA] rounded-[10px] bg-white focus:outline-none focus:ring-2 focus:ring-brand-500";

/** Wraps a wide table so it scrolls sideways inside its card instead of widening the page on a phone. */
export function TableScroll({ children }: { children: React.ReactNode }) {
  return <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">{children}</div>;
}

/** Shows where an AI output came from and how confident it is — required next to every AI output.
 *  Drawn as in the screen designs: an indigo "AI draft" tag, the confidence, the source, then the review note. */
export function AIMeta({ provider, model, confidence, note }: { provider?: string | null; model?: string | null; confidence?: number | null; note?: string }) {
  const { ar } = useMaybeLang();
  const pct = confidence == null ? null : Math.round(confidence * 100);
  const color = pct == null ? "bg-slate-300" : pct >= 75 ? "bg-emerald-500" : pct >= 50 ? "bg-amber-500" : "bg-rose-500";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[#4338CA]">
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#4F46E5] text-white font-semibold whitespace-nowrap"><Sparkles className="w-3 h-3" />{ar ? "مسودة AI" : "AI draft"}</span>
      {pct != null && (
        <span className="inline-flex items-center gap-1.5">
          {ar ? "ثقة" : "confidence"}
          <span className="w-16 h-1.5 rounded-full bg-indigo-100 overflow-hidden" aria-hidden><span className={cn("block h-full", color)} style={{ width: `${pct}%` }} /></span>
          {pct}%
        </span>
      )}
      {provider && <span>{provider === "mock" ? (ar ? "الوضع المحلي بدون إنترنت" : "offline rule-based mode") : model || provider}</span>}
      <span className="inline-flex items-center gap-1 text-slate-600"><Info className="w-3 h-3" />{note ?? (ar ? "يراجعها الطبيب قبل ما توصل للمريض" : "Needs clinician review")}</span>
    </div>
  );
}

/** The indigo box every AI draft sits in (the "مسودة AI" boxes of the designs). */
export function AIBox({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-2xl border border-[#C7CBFB] bg-[#F3F4FF] p-4 text-[#1E1B4B]", className)}>{children}</div>;
}

/** A number tile from the dashboards in the designs: label, big value, small note. */
export function Stat({ label, value, note, tone = "default", href }: { label: string; value: React.ReactNode; note?: React.ReactNode; tone?: "default" | "brand" | "warn" | "ai"; href?: string }) {
  const tones = {
    default: "bg-white border-line",
    brand: "bg-brand-600 border-brand-600 text-white",
    warn: "bg-[#FFFBEB] border-[#FDE68A]",
    ai: "bg-[#F3F4FF] border-[#C7CBFB] text-[#1E1B4B]",
  }[tone];
  const body = (
    <div className={cn("rounded-2xl border p-4 sm:p-5 flex flex-col gap-1 h-full", tones)}>
      <span className={cn("text-[13px] font-semibold", tone === "brand" ? "text-brand-100" : "text-muted")}>{label}</span>
      <span className="text-2xl sm:text-3xl font-bold">{value}</span>
      {note && <span className={cn("text-xs", tone === "brand" ? "text-brand-100" : "text-muted")}>{note}</span>}
    </div>
  );
  return href ? <a href={href} className="block hover:opacity-95">{body}</a> : body;
}

export interface SourceRef { id: string; type: string; refId: string; label: string }

export function Sources({ sources }: { sources?: SourceRef[] | null }) {
  if (!sources?.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5 mt-2">
      {sources.map((s) => (
        <span key={s.id} title={s.type} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-xs text-[#4338CA]">
          <FileText className="w-3 h-3" />{s.id}: {s.label}
        </span>
      ))}
    </div>
  );
}
