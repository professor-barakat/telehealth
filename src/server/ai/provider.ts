import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";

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
  system: string;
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

  if (provider === "mock") {
    const data = req.schema.parse(await req.mock());
    return { data, provider, model: "rule-based-mock-v1", latencyMs: Date.now() - started };
  }

  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  for (const a of req.attachments ?? []) {
    if (a.kind === "image") {
      content.push({ type: "image", source: { type: "base64", media_type: a.mediaType, data: a.base64 } });
    } else {
      content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: a.base64 } });
    }
  }
  content.push({ type: "text", text: req.prompt });

  try {
    const response = await anthropic().beta.messages.parse({
      model: AI_MODEL,
      max_tokens: 16000,
      system: req.system,
      messages: [{ role: "user", content }],
      output_config: { effort: req.effort ?? "medium", format: betaZodOutputFormat(req.schema) },
      // If a safety classifier declines (e.g. a medical-sounding false positive),
      // the API re-runs the request on a fallback model inside the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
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
    };
  } catch (err) {
    if (err instanceof AIProviderError) throw err;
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
