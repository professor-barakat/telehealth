// T-008: retry policy for the outbox. 30s, 1m, 2m, 4m … capped at 6h; after MAX_ATTEMPTS the message is dead.
export const MAX_ATTEMPTS = 8;

export function backoffMs(attempts: number): number {
  return Math.min(30_000 * 2 ** Math.max(0, attempts - 1), 6 * 3600_000);
}

/** HTTP statuses worth retrying: timeouts, rate limits and server errors. */
export function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 425 || status === 429 || status >= 500;
}
