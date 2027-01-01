import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { callIsOn } from '../dialer/calls';
import { localMs, wallpaperById } from './wallpapers';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** How often another wallpaper comes up. */
export const PACES = ['unlock', '15m', '30m', '1h', '3h', '6h', '1d'] as const;
export type Pace = (typeof PACES)[number];
export const PACE_NAMES: Record<Pace, string> = {
  unlock: 'Every unlock',
  '15m': 'Every 15 minutes',
  '30m': 'Every 30 minutes',
  '1h': 'Every hour',
  '3h': 'Every 3 hours',
  '6h': 'Every 6 hours',
  '1d': 'Every day',
};
const LASTS: Record<Exclude<Pace, 'unlock'>, number> = { '15m': 15 * MINUTE, '30m': 30 * MINUTE, '1h': HOUR, '3h': 3 * HOUR, '6h': 6 * HOUR, '1d': 24 * HOUR };

/**
 * Several wallpapers that take turns. `ids`: the app's own pictures, and photos by the address of their file. `from`: the
 * step at which the first of them had its turn, so that the home and the lock screen work out the same one, each by itself.
 */
export type Turns = { ids: string[]; pace: Pace; mixed: boolean; from: number };
export const NO_TURNS: Turns = { ids: [], pace: '1h', mixed: false, from: 0 };
const MOST = 60;

/** A photo of one's own among them, and not one of the app's pictures. */
export const isPhoto = (id: string) => id.includes('/');

export function readTurns(saved: unknown): Turns {
  const s = (saved && typeof saved === 'object' ? saved : {}) as Partial<Turns>;
  const ids = Array.isArray(s.ids) ? s.ids.filter((id): id is string => typeof id === 'string' && (isPhoto(id) || !!wallpaperById(id))) : [];
  return {
    ids: [...new Set(ids)].slice(0, MOST),
    pace: PACES.includes(s.pace as Pace) ? (s.pace as Pace) : NO_TURNS.pace,
    mixed: s.mixed === true,
    from: Number.isSafeInteger(s.from) ? s.from! : 0,
  };
}

const UNLOCKS = 'wallpaperUnlocks';
let unlocks: number | null = null;
let countedAt = 0;
const listeners = new Set<() => void>();
const unlockCount = () => (unlocks ??= Number(LauncherKit?.getSetting?.(UNLOCKS)) || 0);
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
/** Android closes and opens the lock screen anew now and then: that is no unlock. */
const AGAIN_MS = 3000;

/**
 * The lock screen came up anew, in the dark: the phone had been unlocked since the last time.
 *
 * Not so during a call: the screen goes dark at the ear then, and the lock screen is opened again behind the call. The phone's own
 * wallpaper can't be changed before the call is over, and the one of the turn before was seen on each way home (the owner's film, 1 Jan, 12:29 pm).
 */
export function countUnlock() {
  if (callIsOn()) return;
  if (Date.now() - countedAt < AGAIN_MS) return;
  countedAt = Date.now();
  unlocks = unlockCount() + 1;
  LauncherKit?.setSetting?.(UNLOCKS, String(unlocks));
  // Called while the lock screen is first drawn, with the next one at once: the home screen behind it hears a moment later.
  Promise.resolve().then(() => listeners.forEach((l) => l()));
}
/** Draws again as another unlock is counted. */
export const useUnlocks = () => useSyncExternalStore(subscribe, unlockCount);

/** The number of the turn that is on now: by the phone's own clock, so that "Every day" changes at midnight. */
export const stepOf = (pace: Pace, now: Date) => (pace === 'unlock' ? unlockCount() : Math.floor(localMs(now) / LASTS[pace]));

/** Every place once, in an order that looks like chance and is the same wherever it is worked out. */
function order(n: number, round: number): number[] {
  let seed = (Math.imul(round, 2654435761) + n * 97 + 1) >>> 0;
  const chance = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const list = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(chance() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function placeAt(n: number, step: number, mixed: boolean): number {
  const at = ((step % n) + n) % n;
  if (!mixed || n < 3) return at;
  const round = Math.floor(step / n);
  const list = order(n, round);
  // The one that ended the last round does not begin this one.
  if (list[0] === order(n, round - 1)[n - 1]) [list[0], list[1]] = [list[1], list[0]];
  return list[at];
}

/** The wallpaper whose turn it is: a picture's id, a photo's address, or '' when none is chosen. */
export const turnOf = (t: Turns, now: Date) => (t.ids.length ? t.ids[placeAt(t.ids.length, stepOf(t.pace, now) - t.from, t.mixed)] : '');

/**
 * For the lock screen, where it is to show another than the home screen: half a round further on, and never `not`, the one
 * the home screen has.
 */
export function otherTurnOf(t: Turns, now: Date, not: string): string {
  const n = t.ids.length;
  if (n < 2) return turnOf(t, now);
  const up = t.ids[placeAt(n, stepOf(t.pace, now) - t.from + Math.floor(n / 2), t.mixed)];
  return up === not ? t.ids[(t.ids.indexOf(up) + 1) % n] : up;
}

/** The same turns with something about them changed. What is up now stays up; when it was taken out, the one after it comes. */
export function changeTurns(t: Turns, patch: Partial<Turns>, now: Date): Turns {
  const next = { ...t, ...patch };
  const n = next.ids.length;
  if (!n) return next;
  const up = turnOf(t, now);
  const stays = next.ids.includes(up) ? up : next.ids[Math.max(0, t.ids.indexOf(up)) % n];
  const step = stepOf(next.pace, now);
  for (let back = 0; back < n; back++) if (next.ids[placeAt(n, back, next.mixed)] === stays) return { ...next, from: step - back };
  return { ...next, from: step };
}

/**
 * A time within the turn that is on: another one only as the next begins, and as the launcher comes back to the front.
 *
 * `held`: nothing changes while the screen is on. The next turn is taken up as the lock screen comes up in the dark. For a
 * picture that is the phone's own wallpaper too: Android's can only be changed then, and until then it would be seen, as the
 * turn before, on each way home. `of`: what the turns are; changed, it is looked at anew.
 */
export function useTurnTime(pace: Pace | null, held = false, of?: unknown): Date {
  const [at, setAt] = useState(() => new Date());
  const unlocks = useUnlocks();
  const dark = held ? unlocks : 0;
  useEffect(() => {
    if (!pace || pace === 'unlock') return;
    if (held) {
      const take = (missed: number) => {
        if (missed && callIsOn()) return;
        const now = new Date();
        setAt((was) => (stepOf(pace, now) - stepOf(pace, was) > missed || stepOf(pace, now) < stepOf(pace, was) ? now : was));
      };
      take(0);
      // Two turns behind, no lock screen has come all that while: the pictures must not stand still for good.
      const back = AppState.addEventListener('change', (s) => s === 'active' && take(1));
      return () => back.remove();
    }
    const lasts = LASTS[pace];
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = () => {
      clearTimeout(timer);
      const now = new Date();
      setAt((was) => (stepOf(pace, was) === stepOf(pace, now) ? was : now));
      if (AppState.currentState === 'active') timer = setTimeout(look, Math.min(HOUR, lasts - (localMs(now) % lasts)) + 50);
    };
    look();
    const sub = AppState.addEventListener('change', (s) => (s === 'active' ? look() : clearTimeout(timer)));
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [pace, held, dark, of]);
  return at;
}
