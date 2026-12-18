import { LauncherKit, type AppNotification } from '../../modules/launcher-kit';

/**
 * Live Alerts are Android's own: the phone's notification shade, status bar chips and lock screen show what is going
 * on (a ride, an order, a timer) the way the system does. The launcher used to draw its own capsule over the status
 * bar; that is gone. This switches the old capsule off for phones that still have it saved as on (the part of the
 * app that drew it over other apps reads this setting), and keeps the one test the notification list uses to put what
 * is going on first.
 */
const KEY = 'liveAlerts';

export function switchOffCapsule() {
  try {
    const raw = LauncherKit?.getSetting(KEY);
    const parsed = raw ? (JSON.parse(raw) as { enabled?: boolean }) : null;
    if (parsed && parsed.enabled === false) return;
    LauncherKit?.setSetting(KEY, JSON.stringify({ enabled: false }));
  } catch {
    // nothing to do: the capsule stays as it was
  }
}

/** A progress bar alone counts only while it moves: one not updated for this long is stuck or forgotten. */
export const STALE_PROGRESS_MS = 2 * 60 * 1000;

/**
 * Something going on that has a clock, a progress bar or a short text: a ride, an order, a timer. A bar on its
 * own (no clock, no short text, not a Live Update) must be unfinished and recently updated: a download left at
 * 100% or a sync bar that stopped moving is not going on.
 */
export function isLive(n: AppNotification, now = Date.now()): boolean {
  if (!n.ongoing) return false;
  // Media controls have their own place. A call (ringing, or in progress with its timer) is shown: it is the
  // one thing going on that matters most.
  if (n.category === 'transport') return false;
  if (n.category === 'call') return true;
  if (n.chrono || n.promoted || n.shortText) return true;
  const p = n.progress;
  if (!p || p.indeterminate || p.max <= 0) return false;
  // Started and not finished: a bar parked at 0% (a VPN or security app's idle "scan" bar, a queued
  // download) is not something going on, nor is one left at 100%.
  return p.value > 0 && p.value < p.max && now - n.postTime < STALE_PROGRESS_MS;
}
