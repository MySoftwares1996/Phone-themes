import { useSyncExternalStore } from 'react';

import { LauncherKit } from '../modules/launcher-kit';

/** Apps set aside for a while: opening one from here asks first. Kept on the phone. */
const KEY = 'appRests';
export type Rest = { until: number; label: string };

let rests: Readonly<Record<string, Rest>> | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function load(): Record<string, Rest> {
  try {
    const raw = LauncherKit?.getSetting(KEY);
    const saved: unknown = raw ? JSON.parse(raw) : {};
    if (!saved || typeof saved !== 'object') return {};
    return Object.fromEntries(Object.entries(saved as Record<string, Rest>).filter(([, r]) => typeof r?.until === 'number'));
  } catch {
    return {};
  }
}

/** Only the rests still running. */
function current() {
  const now = Date.now();
  const all = (rests ??= load());
  const live = Object.entries(all).filter(([, r]) => r.until > now);
  if (live.length !== Object.keys(all).length) rests = Object.fromEntries(live);
  return rests!;
}

/** Tells the icons when something changed, and again as the next rest ends. */
function changed() {
  schedule();
  listeners.forEach((l) => l());
}

function schedule() {
  clearTimeout(timer);
  const next = Math.min(...Object.values(current()).map((r) => r.until));
  if (Number.isFinite(next)) timer = setTimeout(changed, next - Date.now() + 50);
}

function subscribe(l: () => void) {
  listeners.add(l);
  if (listeners.size === 1) schedule();
  return () => {
    listeners.delete(l);
    if (listeners.size === 0) clearTimeout(timer);
  };
}

function save(next: Record<string, Rest>) {
  rests = next;
  LauncherKit?.setSetting(KEY, JSON.stringify(next));
  changed();
}

export const restOf = (packageName: string): Rest | undefined => current()[packageName];
export const restApp = (packageName: string, label: string, until: number) => save({ ...current(), [packageName]: { until, label } });

export function wakeApp(packageName: string) {
  const next = { ...current() };
  delete next[packageName];
  save(next);
}

export const useResting = (packageName: string) => useSyncExternalStore(subscribe, () => !!current()[packageName]);

/** How long an app can be set aside for, from `now`. */
export function restChoices(now: Date): { label: string; until: number }[] {
  const at = (days: number, hour: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour).getTime();
  return [
    { label: 'For 1 hour', until: now.getTime() + 3600_000 },
    ...(now.getHours() < 17 ? [{ label: 'Until 6 pm', until: at(0, 18) }] : []),
    now.getHours() < 5 ? { label: 'Until morning', until: at(0, 6) } : { label: 'Until tomorrow morning', until: at(1, 6) },
  ];
}

/** "6:00 PM", or "6:00 AM tomorrow". */
export function untilWords(until: number, now: Date) {
  const at = new Date(until);
  const time = at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return at.toDateString() === now.toDateString() ? time : `${time} tomorrow`;
}
