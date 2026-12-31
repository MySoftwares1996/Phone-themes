import { useCallback, useMemo } from 'react';

import { readKept, setKept, useKept } from './kept';

/**
 * How a person wants the status bar and the black pill: one text, which the Android side (BarLook.kt) reads as well and
 * shows at once. Each list is in the order it is offered in; how it comes is in DEFAULTS.
 */
export const BAR_CHOICES = {
  /** What the bar lies on: the screen in front, seen through it, or always black. */
  ground: ['screen', 'black'],
  /** The battery's number. */
  percent: ['off', 'in', 'out'],
  size: ['small', 'normal', 'large'],
  /** The battery alone. */
  battery: ['small', 'normal', 'large'],
  /** The apps with a notification: their icons side by side in a capsule of glass or one behind the other, or only how many. */
  apps: ['capsule', 'stacked', 'count', 'off'],
  pill: ['always', 'busy', 'off'],
  length: ['short', 'normal', 'long'],
  /** The pill's light line. */
  edge: ['off', 'thin', 'strong'],
  /** What a tap on the pill opens. */
  tap: ['card', 'app'],
} as const;

/** What can be in the pill. */
export const PILL_KINDS = ['music', 'calls', 'timers', 'downloads', 'directions', 'live', 'battery'] as const;
export type PillKind = (typeof PILL_KINDS)[number];

/**
 * What can stand in the bar's free room, the most important first; RoomRules.kt decides by the same names. The last four
 * take turns.
 */
export const ROOM_KINDS = ['hot', 'offline', 'missed', 'event', 'buds', 'charge', 'alarm', 'rain', 'storage', 'data', 'steps', 'weather'] as const;
export type RoomKind = (typeof ROOM_KINDS)[number];

/** So many dp lower than it comes; higher where it is less than 0. */
export const PLACES = [-4, -2, 0, 2, 4] as const;

/** How large each size of the battery is; BarLook.kt draws it by the same numbers. */
export const BATTERY_SIZES = { small: 0.82, normal: 1, large: 1.2 } as const;

type Choices = { [K in keyof typeof BAR_CHOICES]: (typeof BAR_CHOICES)[K][number] };
export type BarLook = Choices & {
  /** How fast the internet goes. */
  speed: boolean;
  /** The Bluetooth device's battery, while one is connected. */
  bluetooth: boolean;
  /** The other SIM's signal. */
  second: boolean;
  /** Something useful in the free room, by itself; and what never. */
  room: boolean;
  leaves: RoomKind[];
  down: number;
  /** What is not to be in the pill. */
  hides: PillKind[];
};

const DEFAULTS: BarLook = {
  ground: 'screen', percent: 'off', size: 'normal', battery: 'normal', apps: 'capsule', pill: 'always', length: 'normal', edge: 'thin', tap: 'card',
  speed: true, bluetooth: true, second: true, room: true, leaves: [], down: 0, hides: [],
};

const KEY = 'barLook';
/** The apps that are not to be in the pill, and those that were in it so far (the Android side writes that one). */
const HIDDEN = 'pillHidden';
const SEEN = 'pillSeen';

/** Anything damaged or unknown in it counts as not chosen. */
export function readBarLook(text: string): BarLook {
  let said: Record<string, unknown> = {};
  try {
    said = (JSON.parse(text || '{}') as Record<string, unknown> | null) ?? {};
  } catch {
    // As it comes.
  }
  const look: Record<string, unknown> = { ...DEFAULTS };
  for (const [name, all] of Object.entries(BAR_CHOICES)) if ((all as readonly unknown[]).includes(said[name])) look[name] = said[name];
  for (const name of ['speed', 'bluetooth', 'second', 'room']) if (typeof said[name] === 'boolean') look[name] = said[name];
  if ((PLACES as readonly unknown[]).includes(said.down)) look.down = said.down;
  if (Array.isArray(said.hides)) look.hides = PILL_KINDS.filter((k) => (said.hides as unknown[]).includes(k));
  if (Array.isArray(said.leaves)) look.leaves = ROOM_KINDS.filter((k) => (said.leaves as unknown[]).includes(k));
  return look as BarLook;
}

export function useBarLook() {
  const text = useKept(KEY);
  const look = useMemo(() => readBarLook(text), [text]);
  const change = useCallback((patch: Partial<BarLook>) => setKept(KEY, JSON.stringify({ ...readBarLook(readKept(KEY)), ...patch })), []);
  return [look, change] as const;
}

function listOf(text: string): string[] {
  try {
    const list: unknown = JSON.parse(text || '[]');
    return Array.isArray(list) ? list.filter((p) => typeof p === 'string') : [];
  } catch {
    return [];
  }
}

/** The apps seen in the pill so far, and which of them are not wanted there. */
export function usePillApps() {
  const seen = useKept(SEEN);
  const hidden = useKept(HIDDEN);
  return useMemo(() => ({ seen: seen.split(',').filter(Boolean), hidden: listOf(hidden) }), [seen, hidden]);
}

export function showInPill(packageName: string, on: boolean) {
  const others = listOf(readKept(HIDDEN)).filter((p) => p !== packageName);
  setKept(HIDDEN, JSON.stringify(on ? others : [...others, packageName]));
}
