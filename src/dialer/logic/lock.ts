/** How long the app can sit in the background before it asks to be unlocked again. */
export const RELOCK_AFTER_MS = 30_000;

/** True when the app was away long enough that it should lock again. */
export function shouldRelock(enabled: boolean, leftAt: number | null, now: number, graceMs: number = RELOCK_AFTER_MS): boolean {
  return enabled && leftAt != null && now - leftAt >= graceMs;
}

/**
 * Follows which of the phone app's screens is in front and answers whether it has to be unlocked again. The call
 * screen opened from the app counts as still being in it; a call that rang while you were away does not.
 */
export function lockWatch() {
  let leftAt: number | null = null;
  let callFromApp = false;
  return (screen: 'dialer' | 'incall' | null, enabled: boolean, now: number): boolean => {
    if (screen === 'dialer') {
      const relock = shouldRelock(enabled, leftAt, now);
      leftAt = null;
      callFromApp = false;
      return relock;
    }
    if (screen === 'incall') {
      callFromApp = leftAt != null && now - leftAt < 2000;
    } else {
      if (leftAt == null || callFromApp) leftAt = now;
      callFromApp = false;
    }
    return false;
  };
}
