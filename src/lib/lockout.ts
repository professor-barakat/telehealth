// T-023: account lockout. 5 wrong passwords lock the account for 15 minutes; the next success resets it.
export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;

export function afterFailedLogin(failedLogins: number, now = new Date()): { failedLogins: number; lockedUntil: Date | null } {
  const n = failedLogins + 1;
  return n >= MAX_FAILED_LOGINS ? { failedLogins: 0, lockedUntil: new Date(now.getTime() + LOCK_MINUTES * 60_000) } : { failedLogins: n, lockedUntil: null };
}

export function isLocked(lockedUntil: Date | null | undefined, now = new Date()): boolean {
  return !!lockedUntil && lockedUntil.getTime() > now.getTime();
}
