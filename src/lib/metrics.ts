/**
 * T-027: counters and timings in Prometheus text format, served by /api/metrics.
 * Kept in this server's memory; Prometheus scrapes each app server and adds them up.
 */
type Labels = Record<string, string>;
const key = (labels: Labels) => Object.keys(labels).sort().map((k) => `${k}="${String(labels[k]).replace(/["\\\n]/g, "_")}"`).join(",");

class Counter {
  readonly values = new Map<string, number>();
  constructor(readonly name: string, readonly help: string) {}
  inc(labels: Labels, by = 1) { const k = key(labels); this.values.set(k, (this.values.get(k) ?? 0) + by); }
  render(): string[] {
    return [`# HELP ${this.name} ${this.help}`, `# TYPE ${this.name} counter`, ...[...this.values].map(([k, v]) => `${this.name}{${k}} ${v}`)];
  }
}

class Histogram {
  readonly series = new Map<string, { buckets: number[]; sum: number; count: number }>();
  constructor(readonly name: string, readonly help: string, readonly bounds: number[]) {}
  observe(labels: Labels, value: number) {
    const k = key(labels);
    const s = this.series.get(k) ?? { buckets: this.bounds.map(() => 0), sum: 0, count: 0 };
    this.bounds.forEach((b, i) => { if (value <= b) s.buckets[i]++; });
    s.sum += value; s.count++;
    this.series.set(k, s);
  }
  render(): string[] {
    const out = [`# HELP ${this.name} ${this.help}`, `# TYPE ${this.name} histogram`];
    for (const [k, s] of this.series) {
      const sep = k ? "," : "";
      this.bounds.forEach((b, i) => out.push(`${this.name}_bucket{${k}${sep}le="${b}"} ${s.buckets[i]}`));
      out.push(`${this.name}_bucket{${k}${sep}le="+Inf"} ${s.count}`, `${this.name}_sum{${k}} ${+s.sum.toFixed(6)}`, `${this.name}_count{${k}} ${s.count}`);
    }
    return out;
  }
}

export const metrics = {
  httpRequests: new Counter("telehealth_http_requests_total", "API requests by route, method and status"),
  httpDuration: new Histogram("telehealth_http_request_duration_seconds", "API request time", [0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10]),
  aiCalls: new Counter("telehealth_ai_calls_total", "AI service calls by service, provider and outcome"),
  aiTokens: new Counter("telehealth_ai_tokens_total", "AI tokens by service and kind (input, output, cacheRead, cacheWrite)"),
  aiDuration: new Histogram("telehealth_ai_call_duration_seconds", "AI service call time", [0.5, 1, 2, 5, 10, 20, 40, 60]),
};

/** Turns /api/documents/ckx9.../file into /api/documents/:id/file so ids don't explode the label set. */
export function routeLabel(pathname: string): string {
  return pathname
    .split("/")
    .map((seg) => (/^(c[a-z0-9]{20,}|[0-9a-f-]{32,36}|\d+|[A-Z]{2,5}-[\w-]+|[A-Za-z0-9_-]{40,})$/.test(seg) ? ":id" : seg))
    .join("/");
}

export function renderMetrics(): string {
  return [...Object.values(metrics).flatMap((m) => m.render()), ""].join("\n");
}
