import { redactIdentifiers } from "./redact";

/**
 * T-027: structured logs. One JSON object per line on stdout (stderr for errors), ready for any
 * log collector (Loki, CloudWatch, ELK). National IDs, phone numbers, e-mails and record numbers
 * are masked before a line is written, because logs are kept longer and read by more people
 * than the database.
 */
export type Level = "debug" | "info" | "warn" | "error";
const ORDER: Record<Level | "silent", number> = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 };

export type LogFields = Record<string, unknown>;
type ContextSource = () => LogFields | undefined;

let contextSource: ContextSource = () => undefined;
/** The server registers where the current request's id comes from (src/server/http.ts). */
export function setLogContext(source: ContextSource) { contextSource = source; }

function threshold(): number {
  const env = (process.env.LOG_LEVEL ?? (process.env.NODE_ENV === "test" ? "silent" : "info")).toLowerCase();
  return ORDER[env as Level] ?? ORDER.info;
}

function clean(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return redactIdentifiers(value).text;
  if (value instanceof Error) return { name: value.name, message: redactIdentifiers(value.message).text, stack: value.stack?.split("\n").slice(0, 6).join("\n") };
  if (depth > 4 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => clean(v, depth + 1));
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, clean(v, depth + 1)]));
}

export function formatLine(level: Level, msg: string, fields: LogFields = {}, now = new Date()): string {
  return JSON.stringify({ time: now.toISOString(), level, msg: clean(msg), ...(clean({ ...contextSource(), ...fields }) as LogFields) });
}

function write(level: Level, msg: string, fields?: LogFields) {
  if (ORDER[level] < threshold()) return;
  const line = formatLine(level, msg, fields);
  if (level === "error" || level === "warn") process.stderr.write(line + "\n");
  else process.stdout.write(line + "\n");
}

export const log = {
  debug: (msg: string, fields?: LogFields) => write("debug", msg, fields),
  info: (msg: string, fields?: LogFields) => write("info", msg, fields),
  warn: (msg: string, fields?: LogFields) => write("warn", msg, fields),
  error: (msg: string, fields?: LogFields) => write("error", msg, fields),
};
