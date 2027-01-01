/** Focus mode helpers (the phone side makes the real decision; this only describes the settings on screen). */

/** True when `now` (minutes after midnight) is inside the daily window. 22:00 to 07:00 crosses midnight. */
export function inWindow(from: number, to: number, now: number): boolean {
  if (from === to) return false;
  return from < to ? now >= from && now < to : now >= from || now < to;
}

export function timeLabel(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, '0');
  return `${h % 12 === 0 ? 12 : h % 12}:${mm} ${h < 12 ? 'am' : 'pm'}`;
}

/** Moves a time by `step` minutes and wraps around midnight. */
export function stepTime(minutes: number, step: number): number {
  return (((minutes + step) % 1440) + 1440) % 1440;
}

export interface FocusSettings {
  now: boolean;
  /** When a timed "Focus Now" ends (ms since 1970); 0 = until it is turned off. */
  until: number;
  scheduled: boolean;
  from: number;
  to: number;
}

/** "Focus Now" is on and has not run out. */
export function manualOn(s: Pick<FocusSettings, 'now' | 'until'>, nowMs: number): boolean {
  return s.now && (s.until === 0 || nowMs < s.until);
}

export function focusActive(s: FocusSettings, nowMs: number): boolean {
  const d = new Date(nowMs);
  return manualOn(s, nowMs) || (s.scheduled && inWindow(s.from, s.to, d.getHours() * 60 + d.getMinutes()));
}

/** The next time the clock reads `minutes` after midnight (today if still ahead, otherwise tomorrow). */
export function nextOccurrence(minutes: number, nowMs: number): number {
  const d = new Date(nowMs);
  d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  if (d.getTime() <= nowMs) d.setDate(d.getDate() + 1);
  return d.getTime();
}

function clockOf(ms: number): string {
  const d = new Date(ms);
  return timeLabel(d.getHours() * 60 + d.getMinutes());
}

/** One line telling the user where Focus stands. */
export function focusSummary(s: FocusSettings, nowMs: number): string {
  if (manualOn(s, nowMs)) return s.until === 0 ? 'Quiet time is on until you turn it off.' : `Quiet time is on until ${clockOf(s.until)}.`;
  const d = new Date(nowMs);
  const nowMin = d.getHours() * 60 + d.getMinutes();
  if (s.scheduled && inWindow(s.from, s.to, nowMin)) return `Quiet time is on until ${timeLabel(s.to)}.`;
  if (s.scheduled) return `Quiet time is off. It starts at ${timeLabel(s.from)}.`;
  return 'Quiet time is off.';
}
