"use client";
import React from "react";
import { VITAL_BY_CODE } from "@/lib/vitals";
import { formatDate } from "@/lib/utils";

interface Pt { value: number; takenAt: string; verified?: boolean; source?: string }

/** Dependency-free SVG trend chart with warning (amber) / critical (red) thresholds. */
export function VitalsChart({ code, points, height = 140 }: { code: string; points: Pt[]; height?: number }) {
  const def = VITAL_BY_CODE[code];
  if (!points.length) return null;
  const pts = [...points].sort((a, b) => +new Date(a.takenAt) - +new Date(b.takenAt));
  const W = 320, H = height, pad = 28;
  const lines = [def?.warnLow, def?.warnHigh, def?.critLow, def?.critHigh].filter((x): x is number => x !== undefined);
  const vals = pts.map((p) => p.value);
  let min = Math.min(...vals, ...lines), max = Math.max(...vals, ...lines);
  if (min === max) { min -= 1; max += 1; }
  const span = max - min;
  min -= span * 0.1; max += span * 0.1;
  const x = (i: number) => pad + (pts.length === 1 ? (W - 2 * pad) / 2 : (i * (W - 2 * pad)) / (pts.length - 1));
  const y = (v: number) => H - pad + 8 - ((v - min) / (max - min)) * (H - pad - 8);
  const path = pts.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.value)}`).join(" ");
  const level = (v: number) =>
    (def?.critHigh !== undefined && v >= def.critHigh) || (def?.critLow !== undefined && v <= def.critLow) ? "#e11d48"
      : (def?.warnHigh !== undefined && v >= def.warnHigh) || (def?.warnLow !== undefined && v <= def.warnLow) ? "#d97706" : "#059669";
  return (
    <div>
      <div className="flex items-baseline justify-between mb-1">
        <span className="text-xs font-semibold text-slate-700">{def?.label ?? code} <span className="font-normal text-slate-500">({def?.unit})</span></span>
        <span className="text-sm font-bold" style={{ color: level(vals[vals.length - 1]) }}>{vals[vals.length - 1]}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${def?.label} trend`}>
        {[def?.warnHigh, def?.warnLow].map((t, i) => t !== undefined && <line key={`w${i}`} x1={pad} x2={W - 8} y1={y(t)} y2={y(t)} stroke="#f59e0b" strokeDasharray="4 3" strokeWidth={1} />)}
        {[def?.critHigh, def?.critLow].map((t, i) => t !== undefined && <line key={`c${i}`} x1={pad} x2={W - 8} y1={y(t)} y2={y(t)} stroke="#e11d48" strokeDasharray="2 3" strokeWidth={1} />)}
        <path d={path} fill="none" stroke="#2563eb" strokeWidth={2} />
        {pts.map((p, i) => (
          <circle key={i} cx={x(i)} cy={y(p.value)} r={3.5} fill={level(p.value)} stroke="white" strokeWidth={1}>
            <title>{`${p.value} — ${formatDate(p.takenAt)}${p.verified === false ? " (unverified)" : ""}`}</title>
          </circle>
        ))}
        <text x={pad} y={H - 4} fontSize={9} fill="#94a3b8">{formatDate(pts[0].takenAt)}</text>
        <text x={W - 8} y={H - 4} fontSize={9} fill="#94a3b8" textAnchor="end">{formatDate(pts[pts.length - 1].takenAt)}</text>
      </svg>
    </div>
  );
}
