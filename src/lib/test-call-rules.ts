/** A browser test call ends by itself after this long with nobody speaking. */
export const QUIET_CALL_LIMIT_SECONDS = 45;
/** The caller is warned this many seconds before a quiet call ends. */
export const QUIET_CALL_WARNING_SECONDS = 10;

/** Whole seconds left before a quiet call ends; 0 means end it now. */
export function quietSecondsLeft(lastActivityAt: number, now: number): number {
  const elapsed = Math.max(0, now - lastActivityAt);
  return Math.max(0, Math.ceil((QUIET_CALL_LIMIT_SECONDS * 1000 - elapsed) / 1000));
}
