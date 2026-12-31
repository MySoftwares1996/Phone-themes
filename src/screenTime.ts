import { LauncherKit } from '../modules/launcher-kit';
import { readKept, setKept } from './settings/kept';

export type AppTime = { packageName: string; ms: number };
/** One day: when it began, how often the phone was unlocked, and each app's time, the longest first. */
export type DayTime = { start: number; unlocks: number; apps: AppTime[] };

/** Missing in older builds of the app. */
export const hasScreenTime = () => !!LauncherKit?.getScreenTimeAsync;

/** Minutes a day; 0 for none. */
export const LIMITS = [0, 15, 30, 45, 60, 90, 120, 180, 240] as const;
export type Limits = Record<string, number>;

export function readLimits(): Limits {
  try {
    const saved = JSON.parse(readKept('appLimits') || '{}') as Record<string, unknown>;
    return Object.fromEntries(Object.entries(saved).filter((e): e is [string, number] => typeof e[1] === 'number' && e[1] > 0));
  } catch {
    return {};
  }
}

export function setLimit(packageName: string, minutes: number) {
  const { [packageName]: _, ...others } = readLimits();
  setKept('appLimits', JSON.stringify(minutes ? { ...others, [packageName]: minutes } : others));
  LauncherKit?.extrasChanged?.();
}

/** "2 h 5 min", "12 min"; under a minute says so. */
export function timeWords(ms: number) {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) return ms > 0 ? 'Under 1 min' : '0 min';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
}

export const totalOf = (day: DayTime) => day.apps.reduce((sum, a) => sum + a.ms, 0);

/** The mean of the days before today on which the phone was used at all; null without any. */
export function averageOf(days: DayTime[]) {
  const used = days.slice(0, -1).map(totalOf).filter((ms) => ms > 0);
  return used.length ? used.reduce((a, b) => a + b, 0) / used.length : null;
}
