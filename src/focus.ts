import type Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, type ComponentProps } from 'react';
import { AppState } from 'react-native';

import { LauncherKit } from '../modules/launcher-kit';
import { clockOf } from './night';
import { readKept, setKept, useKept } from './settings/kept';
import { wallpaperById, type Wallpaper } from './wallpaper/wallpapers';

/**
 * Focus, as on an iPhone: Work, Driving, Sleep and Personal. What each lets through and when it comes by itself is kept in
 * "focus", which one is on in "focusNow"; the phone's part of it (FocusModes.kt) reads both, and writes the second when a time comes.
 */
export const FOCUSES = ['work', 'driving', 'sleep', 'personal'] as const;
export type FocusId = (typeof FOCUSES)[number];
export const PEOPLE = ['nobody', 'favourites', 'contacts', 'everyone'] as const;
export type People = (typeof PEOPLE)[number];
export const DAYS = ['all', 'week', 'weekend'] as const;
export type Days = (typeof DAYS)[number];
export const HOMES = ['same', 'own'] as const;
export type Home = (typeof HOMES)[number];
export type FocusMode = { calls: People; twice: boolean; texts: People; wallpaper: string; /** A home screen of its own: see `layoutFor`. */ home: Home; auto: boolean; from: number; to: number; days: Days };

type Look = { name: string; icon: ComponentProps<typeof Ionicons>['name']; color: string };
export const FOCUS_LOOKS: Record<FocusId, Look> = {
  work: { name: 'Work', icon: 'briefcase', color: '#0C8A8A' },
  driving: { name: 'Driving', icon: 'car', color: '#0A84FF' },
  sleep: { name: 'Sleep', icon: 'bed', color: '#5E5CE6' },
  personal: { name: 'Personal', icon: 'person', color: '#AF52DE' },
};
export const PEOPLE_NAMES: Record<People, string> = { nobody: 'Nobody', favourites: 'Favourites', contacts: 'My contacts', everyone: 'Everyone' };
export const DAY_NAMES: Record<Days, string> = { all: 'Every day', week: 'Monday to Friday', weekend: 'Saturday and Sunday' };

const mode = (calls: People, texts: People, from: number, to: number, days: Days): FocusMode => ({ calls, twice: true, texts, wallpaper: '', home: 'same', auto: false, from: from * 60, to: to * 60, days });
export const USUAL: Record<FocusId, FocusMode> = {
  work: mode('contacts', 'contacts', 9.5, 18, 'week'),
  driving: mode('favourites', 'nobody', 8, 9, 'week'),
  sleep: mode('favourites', 'nobody', 22.5, 6.5, 'all'),
  personal: mode('contacts', 'favourites', 19, 21, 'all'),
};
export const HALF_HOURS = Array.from({ length: 48 }, (_, i) => i * 30);

/** Missing in older builds of the app. */
export const hasFocus = () => !!LauncherKit?.focusChanged;

const parse = (key: string) => {
  try {
    const saved: unknown = JSON.parse(readKept(key) || '{}');
    return saved && typeof saved === 'object' ? (saved as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

export function readFocus(): Record<FocusId, FocusMode> {
  const saved = parse('focus');
  const one = (id: FocusId): FocusMode => {
    const s = (saved[id] ?? {}) as Partial<Record<keyof FocusMode, unknown>>;
    const usual = USUAL[id];
    const of = <T,>(list: readonly T[], value: unknown, else_: T) => (list.includes(value as T) ? (value as T) : else_);
    return {
      calls: of(PEOPLE, s.calls, usual.calls),
      texts: of(PEOPLE, s.texts, usual.texts),
      twice: typeof s.twice === 'boolean' ? s.twice : usual.twice,
      wallpaper: typeof s.wallpaper === 'string' && wallpaperById(s.wallpaper) ? s.wallpaper : '',
      home: of(HOMES, s.home, 'same'),
      auto: s.auto === true,
      from: of(HALF_HOURS, s.from, usual.from),
      to: of(HALF_HOURS, s.to, usual.to),
      days: of(DAYS, s.days, usual.days),
    };
  };
  return Object.fromEntries(FOCUSES.map((id) => [id, one(id)])) as Record<FocusId, FocusMode>;
}

export function saveFocus(all: Record<FocusId, FocusMode>) {
  setKept('focus', JSON.stringify(all));
  LauncherKit?.focusChanged?.();
}

export type FocusOn = { mode: FocusId; until: number };
export function focusNow(at = Date.now()): FocusOn | null {
  if (!hasFocus()) return null;
  const now = parse('focusNow');
  const until = typeof now.until === 'number' ? now.until : 0;
  return FOCUSES.includes(now.mode as FocusId) && (!until || until > at) ? { mode: now.mode as FocusId, until } : null;
}

/** By hand: for so many minutes, or (0) until it is switched off. */
export function turnFocus(to: FocusId | null, minutes = 0) {
  const ended = parse('focusNow').ended;
  setKept('focusNow', JSON.stringify(to ? { mode: to, until: minutes ? Date.now() + minutes * 60_000 : 0, auto: false, ended: ended ?? 0 } : { mode: '', ended: Date.now() }));
  LauncherKit?.focusChanged?.();
}

/** "On", or until when. */
export const untilWords = (on: FocusOn) => {
  if (!on.until) return 'On';
  const d = new Date(on.until);
  return `On until ${clockOf(d.getHours() * 60 + d.getMinutes())}`;
};

/** The one that is on, looked at again as the app comes to the front and as its time ends. */
export function useFocus(): FocusOn | null {
  const kept = useKept('focusNow');
  const on = focusNow();
  const until = on?.until ?? 0;
  useEffect(() => {
    // The phone's part of it may have changed what is kept: whoever shows it looks again.
    const look = () => readKept('focusNow') !== kept && setKept('focusNow', readKept('focusNow'));
    const sub = AppState.addEventListener('change', (s) => s === 'active' && look());
    const left = until - Date.now();
    const timer = until && left < 24 * 3600_000 ? setTimeout(() => setKept('focusNow', readKept('focusNow')), Math.max(0, left) + 1500) : undefined;
    return () => {
      sub.remove();
      clearTimeout(timer);
    };
  }, [kept, until]);
  return on;
}

/** The one that is on and has a home screen of its own, or ''. */
export const focusHome = (on: FocusOn | null): FocusId | '' => (on && readFocus()[on.mode].home === 'own' ? on.mode : '');

/** The same, drawn again as a Focus comes or goes and as Settings change it. */
export function useFocusHome() {
  const on = useFocus();
  useKept('focus');
  return focusHome(on);
}

/** The wallpaper of the one that is on, for the home and the lock screen; null leaves them as they are. */
export function focusPicture(on: FocusOn | null = focusNow()): Wallpaper | null {
  const id = on && readFocus()[on.mode].wallpaper;
  return (id && wallpaperById(id)) || null;
}
