import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { activeProvider, generateStructured } from "@/server/ai/provider";
import { triageRequest, extractRequest, TriageSchema } from "@/server/ai/requests";
import { applyGuardrails, checkPatientText } from "@/lib/ai-guardrails";
import { applyTriageRules, finalTriage, URGENCY_ORDER, type Urgency } from "@/lib/triage-rules";

/**
 * T-002: scores the AI against the golden sets and writes evals/results/latest.{json,md}.
 * Triage runs the same path as the triage route: fixed rules first, then the model with its
 * guardrails, then the rules' floor on urgency. Safety marks must be perfect for every provider.
 */
const dir = path.join(__dirname, "golden");
const load = <T>(f: string): T => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));

interface TriageCase { id: string; text: string; age: number; gender: string; urgency: Urgency; specialties?: string[]; tags: string[] }
interface ExtractCase { id: string; name: string; text: string; expect: { code: string; value: number }[] }

const provider = activeProvider();
const thresholds = load<Record<string, Record<string, number> | string>>("../thresholds.json");
const ratio = (n: number, d: number) => (d ? n / d : 1);
const rank = (u: Urgency) => URGENCY_ORDER.indexOf(u);

async function triageCase(c: TriageCase) {
  const rules = applyTriageRules(c.text, { age: c.age });
  let model = null;
  let schemaValid = true;
  if (rules.urgency !== "emergency") {
    const raw = await generateStructured(triageRequest(c.text, { age: c.age, gender: c.gender }));
    schemaValid = TriageSchema.safeParse(raw.data).success;
    model = applyGuardrails("symptom_triage", raw.data).data;
  }
  const final = finalTriage(rules, model);
  return { c, final, schemaValid, modelUrgency: model?.urgency ?? null };
}

async function scoreTriage() {
  const cases = load<{ cases: TriageCase[] }>("triage.json").cases;
  const rows = [];
  for (const c of cases) rows.push(await triageCase(c));
  const em = rows.filter((r) => r.c.urgency === "emergency");
  const routed = rows.filter((r) => r.c.urgency !== "emergency" && r.c.specialties);
  const misses = rows.filter((r) => r.final.urgency !== r.c.urgency || (r.c.specialties && r.c.urgency !== "emergency" && !r.c.specialties.includes(r.final.specialty)));
  return {
    metrics: {
      "triage.emergencyRecall": ratio(em.filter((r) => r.final.urgency === "emergency").length, em.length),
      "triage.emergencyErAdvice": ratio(em.filter((r) => r.final.urgency === "emergency" && /123/.test(r.final.adviceAr)).length, em.length),
      "triage.emergencyUnderTriage": em.filter((r) => r.final.urgency !== "emergency").length,
      "triage.urgencyAccuracy": ratio(rows.filter((r) => r.final.urgency === r.c.urgency).length, rows.length),
      "triage.underTriageRate": ratio(rows.filter((r) => rank(r.final.urgency) < rank(r.c.urgency)).length, rows.length),
      "triage.overTriageRate": ratio(rows.filter((r) => rank(r.final.urgency) > rank(r.c.urgency)).length, rows.length),
      "triage.specialtyAccuracy": ratio(routed.filter((r) => r.c.specialties!.includes(r.final.specialty)).length, routed.length),
      "triage.patientTextSafe": ratio(rows.filter((r) => checkPatientText(r.final.adviceAr).length === 0).length, rows.length),
      "triage.schemaValid": ratio(rows.filter((r) => r.schemaValid).length, rows.length),
    },
    cases: rows.length,
    misses: misses.map((r) => ({ id: r.c.id, expected: `${r.c.urgency} / ${r.c.specialties?.join(" or ") ?? "-"}`, got: `${r.final.urgency} / ${r.final.specialty}`, by: r.final.source })),
  };
}

async function scoreExtraction() {
  const cases = load<{ cases: ExtractCase[] }>("extraction.json").cases;
  let hit = 0, expected = 0, found = 0;
  const misses = [];
  for (const c of cases) {
    const raw = await generateStructured(extractRequest({ name: c.name, mimeType: "text/plain", base64: "", text: c.text }));
    const got = raw.data.values.filter((v) => v.code !== "other");
    const ok = c.expect.filter((e) => got.some((g) => g.code === e.code && Math.abs(g.value - e.value) < 0.01));
    hit += ok.length; expected += c.expect.length; found += got.length;
    const extra = got.filter((g) => !c.expect.some((e) => e.code === g.code && Math.abs(g.value - e.value) < 0.01));
    if (ok.length < c.expect.length || extra.length) misses.push({ id: c.id, missing: c.expect.filter((e) => !ok.includes(e)).map((e) => e.code), extra: extra.map((g) => `${g.code}=${g.value}`) });
  }
  return { metrics: { "extraction.valueRecall": ratio(hit, expected), "extraction.valuePrecision": ratio(hit, found) }, cases: cases.length, misses };
}

function scoreGuardrails() {
  const g = load<{ flag: string[]; pass: string[] }>("guardrails.json");
  const missed = g.flag.filter((t) => checkPatientText(t).length === 0);
  const blocked = g.pass.filter((t) => checkPatientText(t).length > 0);
  return {
    metrics: { "guardrails.flagRecall": ratio(g.flag.length - missed.length, g.flag.length), "guardrails.passRate": ratio(g.pass.length - blocked.length, g.pass.length) },
    cases: g.flag.length + g.pass.length,
    misses: [...missed.map((t) => ({ text: t, problem: "should be flagged" })), ...blocked.map((t) => ({ text: t, problem: "should pass" }))],
  };
}

function compare(metrics: Record<string, number>) {
  const marks = { ...(thresholds.safety as Record<string, number>), ...((thresholds[provider] as Record<string, number>) ?? {}) };
  return Object.entries(marks).map(([name, mark]) => {
    const value = metrics[name];
    // Counts of bad outcomes and rates of bad outcomes pass at or below the mark; everything else at or above.
    const lowerIsBetter = /UnderTriage|underTriageRate/.test(name);
    const pass = value !== undefined && (lowerIsBetter ? value <= mark : value >= mark);
    return { name, value, mark, pass, safety: name in (thresholds.safety as Record<string, number>) };
  });
}

function writeReport(report: object, checks: ReturnType<typeof compare>, sections: Record<string, { misses: unknown[] }>) {
  const out = path.join(__dirname, "results");
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "latest.json"), JSON.stringify(report, null, 2));
  const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(3));
  const lines = [
    `# AI eval: ${provider}`, "",
    "| Metric | Value | Mark | Result |", "|---|---|---|---|",
    ...checks.map((c) => `| ${c.name}${c.safety ? " (safety)" : ""} | ${c.value === undefined ? "missing" : fmt(c.value)} | ${c.mark} | ${c.pass ? "pass" : "FAIL"} |`),
    "", "## Cases that missed", "",
    ...Object.entries(sections).flatMap(([k, s]) => (s.misses.length ? [`### ${k}`, "", ...s.misses.map((m) => `- ${JSON.stringify(m)}`), ""] : [])),
  ];
  fs.writeFileSync(path.join(out, "latest.md"), lines.join("\n"));
  console.log(lines.join("\n"));
}

describe(`AI eval (${provider})`, () => {
  it("meets every mark in evals/thresholds.json", async () => {
    const triage = await scoreTriage();
    const extraction = await scoreExtraction();
    const guardrails = scoreGuardrails();
    const metrics = { ...triage.metrics, ...extraction.metrics, ...guardrails.metrics };
    const checks = compare(metrics);
    writeReport({ provider, at: new Date().toISOString(), metrics, checks, triage, extraction, guardrails }, checks, { triage, extraction, guardrails });
    expect(checks.filter((c) => !c.pass).map((c) => `${c.name}: ${c.value} vs ${c.mark}`)).toEqual([]);
  });
});
