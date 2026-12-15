import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { redactIdentifiers } from "@/lib/redact";
import { CircuitBreaker } from "@/lib/circuit-breaker";

/**
 * Pluggable AI provider.
 *  - "anthropic": calls Claude (needs ANTHROPIC_API_KEY or an `ant auth login` profile).
 *  - "mock": deterministic rule-based outputs so the whole platform runs offline / in demos.
 * Select with AI_PROVIDER; default is anthropic when ANTHROPIC_API_KEY is set, otherwise mock.
 */
export type ProviderName = "anthropic" | "mock";

export function activeProvider(): ProviderName {
  const explicit = process.env.AI_PROVIDER?.toLowerCase();
  if (explicit === "anthropic" || explicit === "mock") return explicit;
  return process.env.ANTHROPIC_API_KEY ? "anthropic" : "mock";
}

export const AI_MODEL = process.env.AI_MODEL || "claude-opus-5-5";

export type Attachment =
  | { kind: "image"; mediaType: "image/png" | "image/jpeg" | "image/webp" | "image/gif"; base64: string }
  | { kind: "pdf"; base64: string };

export interface StructuredRequest<S extends z.ZodType> {
  /** Fixed per service, so it is cached across calls (T-099). Never put patient data here. */
  system: string;
  /**
   * T-099: the part of the input that repeats across calls, such as the patient record that several
   * questions in a row are asked about. It is sent first and cached; `prompt` follows it.
   */
  context?: string;
  prompt: string;
  schema: S;
  attachments?: Attachment[];
  effort?: "low" | "medium" | "high";
  /** Offline implementation used by the mock provider. */
  mock: () => z.infer<S> | Promise<z.infer<S>>;
}

export interface StructuredResult<T> {
  data: T;
  provider: ProviderName;
  model: string;
  latencyMs: number;
  /** True when the outside model failed or the circuit was open and the rule-based fallback answered. */
  fallbackUsed: boolean;
  /** Number of identifiers removed from the prompt before it left the platform. */
  redactions: number;
  /** T-099: tokens billed for the call; cacheRead tokens cost about a tenth of normal input. */
  usage?: TokenUsage;
}

export interface TokenUsage { input: number; output: number; cacheRead: number; cacheWrite: number }

/** Builds the request content with cache breakpoints on the stable parts (T-099). */
export function buildCachedRequest(system: string, context: string | undefined, prompt: string, attachments: Attachment[] = []) {
  const systemBlocks: Anthropic.Beta.BetaTextBlockParam[] = [{ type: "text", text: system, cache_control: { type: "ephemeral" } }];
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  for (const a of attachments) {
    if (a.kind === "image") {
      content.push({ type: "image", source: { type: "base64", media_type: a.mediaType, data: a.base64 } });
    } else {
      content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: a.base64 } });
    }
  }
  if (context) content.push({ type: "text", text: context, cache_control: { type: "ephemeral" } });
  content.push({ type: "text", text: prompt });
  return { system: systemBlocks, content };
}

/**
 * T-117: shared circuit breaker for the outside model. 3 failures in a minute open it for 2 minutes;
 * meanwhile every service answers from its rule-based fallback and the output is marked fallbackUsed.
 */
export const aiCircuit = new CircuitBreaker({
  failureThreshold: Number(process.env.AI_CIRCUIT_FAILURES ?? 3),
  windowMs: 60_000,
  cooldownMs: Number(process.env.AI_CIRCUIT_COOLDOWN_MS ?? 120_000),
});

/** Fallback is on by default; set AI_FALLBACK=off to surface provider errors instead. */
function fallbackEnabled() {
  return (process.env.AI_FALLBACK ?? "on").toLowerCase() !== "off";
}

async function runMock<S extends z.ZodType>(req: StructuredRequest<S>, started: number, fallbackUsed: boolean, redactions = 0): Promise<StructuredResult<z.infer<S>>> {
  const data = req.schema.parse(await req.mock());
  return { data, provider: "mock", model: fallbackUsed ? "rule-based-fallback-v1" : "rule-based-mock-v1", latencyMs: Date.now() - started, fallbackUsed, redactions };
}

export class AIProviderError extends Error {}

let client: Anthropic | null = null;
function anthropic(): Anthropic {
  if (!client) client = new Anthropic(); // resolves ANTHROPIC_API_KEY / ant auth profile
  return client;
}

export async function generateStructured<S extends z.ZodType>(
  req: StructuredRequest<S>
): Promise<StructuredResult<z.infer<S>>> {
  const started = Date.now();
  const provider = activeProvider();

  if (provider === "mock") return runMock(req, started, false);

  // T-001: direct identifiers never leave the platform.
  const redactedPrompt = redactIdentifiers(req.prompt);
  const redactedSystem = redactIdentifiers(req.system);
  const redactedContext = req.context ? redactIdentifiers(req.context) : null;
  const redactions = redactedPrompt.count + redactedSystem.count + (redactedContext?.count ?? 0);

  if (!aiCircuit.canRequest()) {
    if (fallbackEnabled()) return runMock(req, started, true, redactions);
    throw new AIProviderError("AI provider is temporarily unavailable");
  }

  const { system, content } = buildCachedRequest(redactedSystem.text, redactedContext?.text, redactedPrompt.text, req.attachments);

  try {
    const response = await anthropic().beta.messages.parse({
      model: AI_MODEL,
      max_tokens: 16000,
      system,
      messages: [{ role: "user", content }],
      output_config: { effort: req.effort ?? "medium", format: betaZodOutputFormat(req.schema) },
      // If a safety classifier declines (e.g. a medical-sounding false positive),
      // the API re-runs the request on a fallback model inside the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
    aiCircuit.recordSuccess();
    if (response.stop_reason === "refusal") {
      throw new AIProviderError("The AI model declined this request");
    }
    if (!response.parsed_output) {
      throw new AIProviderError(`AI returned no structured output (stop_reason=${response.stop_reason})`);
    }
    return {
      data: response.parsed_output as z.infer<S>,
      provider,
      model: response.model,
      latencyMs: Date.now() - started,
      fallbackUsed: false,
      redactions,
      usage: {
        input: response.usage.input_tokens,
        output: response.usage.output_tokens,
        cacheRead: response.usage.cache_read_input_tokens ?? 0,
        cacheWrite: response.usage.cache_creation_input_tokens ?? 0,
      },
    };
  } catch (err) {
    if (err instanceof AIProviderError) throw err;
    // Outages, rate limits and network errors count against the circuit and use the fallback.
    // Authentication errors are a setup problem, so they are surfaced instead of hidden.
    if (!(err instanceof Anthropic.AuthenticationError)) {
      aiCircuit.recordFailure();
      if (fallbackEnabled()) return runMock(req, started, true, redactions);
    }
    if (err instanceof Anthropic.AuthenticationError) {
      throw new AIProviderError("AI provider authentication failed — check ANTHROPIC_API_KEY");
    }
    if (err instanceof Anthropic.RateLimitError) {
      throw new AIProviderError("AI provider rate limited — try again shortly");
    }
    if (err instanceof Anthropic.APIError) {
      throw new AIProviderError(`AI provider error ${err.status ?? ""}: ${err.message}`);
    }
    throw new AIProviderError(err instanceof Error ? err.message : "Unknown AI error");
  }
}
