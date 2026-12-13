/**
 * T-117: a small circuit breaker for the outside AI provider.
 * closed  → calls go through; after `failureThreshold` failures inside `windowMs` it opens.
 * open    → calls are refused straight away (the caller uses the rule-based fallback) until `cooldownMs` passes.
 * half_open → one trial call; success closes the circuit, failure opens it again.
 */
export type CircuitState = "closed" | "open" | "half_open";

export interface CircuitOptions {
  failureThreshold: number;
  windowMs: number;
  cooldownMs: number;
  now?: () => number;
}

export class CircuitBreaker {
  private failures: number[] = [];
  private openedAt: number | null = null;
  private trialInFlight = false;
  constructor(private readonly opts: CircuitOptions) {}

  private now() { return this.opts.now ? this.opts.now() : Date.now(); }

  get state(): CircuitState {
    if (this.openedAt === null) return "closed";
    return this.now() - this.openedAt >= this.opts.cooldownMs ? "half_open" : "open";
  }

  /** True when a call may be attempted now. */
  canRequest(): boolean {
    const s = this.state;
    if (s === "closed") return true;
    if (s === "half_open" && !this.trialInFlight) { this.trialInFlight = true; return true; }
    return false;
  }

  recordSuccess() {
    this.failures = [];
    this.openedAt = null;
    this.trialInFlight = false;
  }

  recordFailure() {
    const t = this.now();
    if (this.state === "half_open") {
      this.openedAt = t;
      this.trialInFlight = false;
      return;
    }
    this.failures = this.failures.filter((f) => t - f < this.opts.windowMs);
    this.failures.push(t);
    if (this.failures.length >= this.opts.failureThreshold) this.openedAt = t;
  }

  snapshot() {
    return { state: this.state, recentFailures: this.failures.length, openedAt: this.openedAt };
  }
}
