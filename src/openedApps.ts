import { LauncherKit } from '../modules/launcher-kit';
import { reopenRecent } from './recents';

/** Saved under this name since the first version; keep it, or everyone's suggestions start again from nothing. */
const KEY = 'recentApps';
const MAX = 12;
const COUNTS = 'openCounts';
const TIMES = 'openTimes';
/** Past this many, all of that part of the day count half: habits change. */
const MANY = 40;
/** Opened this often in a part of the day, an app belongs to it. */
const HABIT = 2;
/** With this many of them the suggestions are those of the hour, and are called so. */
const ENOUGH = 4;

/** Packages opened from this launcher, newest first. Never leaves the phone. */
export function getOpenedApps(): string[] {
  try {
    const raw = LauncherKit?.getSetting(KEY);
    const saved: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(saved) ? saved.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

/** How many times each app was opened from this launcher. */
function getOpenCounts(): Record<string, number> {
  try {
    const raw = LauncherKit?.getSetting(COUNTS);
    const saved: unknown = raw ? JSON.parse(raw) : {};
    return saved && typeof saved === 'object' ? (saved as Record<string, number>) : {};
  } catch {
    return {};
  }
}

/** Most opened first; equal counts, the one opened last first; never opened, left in the order given. */
export function byUse<T extends { packageName: string }>(apps: T[]): T[] {
  const counts = getOpenCounts();
  const recent = getOpenedApps();
  const count = (a: T) => counts[a.packageName] ?? 0;
  const age = (a: T) => {
    const at = recent.indexOf(a.packageName);
    return at < 0 ? MAX : at;
  };
  return [...apps].sort((a, b) => count(b) - count(a) || age(a) - age(b));
}

/** The parts of the day: morning, day, evening, night. */
export const partOf = (hour: number) => (hour >= 5 && hour < 11 ? 0 : hour >= 11 && hour < 17 ? 1 : hour >= 17 && hour < 21 ? 2 : 3);
const CALLED = ['Used in the morning', 'Used during the day', 'Used in the evening', 'Used at night'];

/** How often each app was opened in each part of the day. Never leaves the phone. */
function getTimes(): Record<string, number[]> {
  try {
    const saved: unknown = JSON.parse(LauncherKit?.getSetting(TIMES) || '{}');
    if (!saved || typeof saved !== 'object') return {};
    return Object.fromEntries(Object.entries(saved).filter(([, v]) => Array.isArray(v) && v.length === 4 && v.every((n) => typeof n === 'number')));
  } catch {
    return {};
  }
}

/** The apps of this part of the day, the most used first. */
function usualNow(now: Date): string[] {
  const part = partOf(now.getHours());
  const recent = getOpenedApps();
  const age = (p: string) => (recent.includes(p) ? recent.indexOf(p) : MAX);
  return Object.entries(getTimes())
    .filter(([, n]) => n[part] >= HABIT)
    .sort(([a, x], [b, y]) => y[part] - x[part] || age(a) - age(b))
    .map(([p]) => p);
}

/** What the app suggestions are made of: the apps used at this time of day, then those opened last. */
export function suggestedNow(now = new Date()): string[] {
  const usual = usualNow(now);
  return [...usual, ...getOpenedApps().filter((p) => !usual.includes(p))];
}

/** The name over them. */
export const suggestedTitle = (now = new Date()) => (usualNow(now).length >= ENOUGH ? CALLED[partOf(now.getHours())] : 'Suggestions');

function countTime(packageName: string, now: Date) {
  const times = getTimes();
  const part = partOf(now.getHours());
  const own = (times[packageName] ??= [0, 0, 0, 0]);
  own[part] += 1;
  if (own[part] > MANY) {
    for (const [p, n] of Object.entries(times)) {
      n[part] = Math.floor(n[part] / 2);
      if (!n.some(Boolean)) delete times[p];
    }
  }
  LauncherKit?.setSetting(TIMES, JSON.stringify(times));
}

export function recordAppOpened(packageName: string) {
  reopenRecent(packageName);
  const counts = getOpenCounts();
  counts[packageName] = (counts[packageName] ?? 0) + 1;
  LauncherKit?.setSetting(COUNTS, JSON.stringify(counts));
  countTime(packageName, new Date());
  const next = [packageName, ...getOpenedApps().filter((p) => p !== packageName)].slice(0, MAX);
  LauncherKit?.setSetting(KEY, JSON.stringify(next));
}
