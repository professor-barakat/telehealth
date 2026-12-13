import "server-only";
import { createHash } from "node:crypto";

/**
 * T-001 prompt registry. Every system prompt that reaches a model is fingerprinted, and the
 * fingerprint is stored on the AIOutput row, so any output can be traced back to the exact prompt
 * text that produced it and prompt changes show up in the eval reports.
 * The registry also lets the admin page list which prompt versions are live.
 */
export interface PromptVersion {
  serviceType: string;
  version: string; // "<service>@<first 12 hex of sha256>"
  firstSeen: string;
  chars: number;
}

const registry = new Map<string, PromptVersion>();

export function promptVersion(serviceType: string, system: string): string {
  const digest = createHash("sha256").update(system).digest("hex").slice(0, 12);
  const version = `${serviceType}@${digest}`;
  if (!registry.has(version)) {
    registry.set(version, { serviceType, version, firstSeen: new Date().toISOString(), chars: system.length });
  }
  return version;
}

export function listPromptVersions(): PromptVersion[] {
  return [...registry.values()].sort((a, b) => a.serviceType.localeCompare(b.serviceType));
}
