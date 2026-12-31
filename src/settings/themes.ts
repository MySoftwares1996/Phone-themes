import { LauncherKit } from '../../modules/launcher-kit';
import { loadLock, saveLock, type ClockColor, type LockConfig } from '../lockscreen/config';
import { noted } from '../support/errorLog';
import type { HomeOptions } from './homeOptions';

/** One-tap themes: a wallpaper for both screens, the icon shape and a clock, together. */
export const THEME_IDS = ['original', 'aurora', 'sunset', 'forest', 'midnight'] as const;
export type ThemeId = (typeof THEME_IDS)[number];

type Pack = {
  name: string;
  /** Behind the home screen and the lock screen. */
  wallpaper: string;
  iconShape: HomeOptions['iconShape'];
  /** The lock screen: its clock, and its colour. */
  clock: Pick<LockConfig, 'style' | 'font' | 'finish' | 'weight' | 'clockSize'>;
  color: ClockColor;
};

export const THEMES: Record<ThemeId, Pack> = {
  original: {
    // As the app comes: see DEFAULT_LOCK.
    name: 'Original',
    wallpaper: 'glass-burgundy',
    iconShape: 'system',
    clock: { style: 'big', font: 'sleek', finish: 'glass', weight: 'regular', clockSize: 184 },
    color: 'wallpaper',
  },
  aurora: {
    name: 'Aurora',
    wallpaper: 'petals-violet',
    iconShape: 'system',
    clock: { style: 'big', font: 'deco', finish: 'fade', weight: 'regular', clockSize: 110 },
    color: 'white',
  },
  sunset: {
    name: 'Sunset',
    wallpaper: 'petals-coral',
    iconShape: 'system',
    clock: { style: 'big', font: 'tall', finish: 'glass', weight: 'regular', clockSize: 240 },
    color: 'peach',
  },
  forest: {
    name: 'Forest',
    wallpaper: 'petals-fern',
    iconShape: 'system',
    clock: { style: 'big', font: 'serif', finish: 'solid', weight: 'regular', clockSize: 120 },
    color: 'mint',
  },
  midnight: {
    name: 'Midnight',
    wallpaper: 'glass-black',
    iconShape: 'system',
    clock: { style: 'small', font: 'classic', finish: 'solid', weight: 'heavy', clockSize: 120 },
    color: 'sky',
  },
};

export const readThemeId = (value: unknown): ThemeId => (THEME_IDS.includes(value as ThemeId) ? (value as ThemeId) : 'original');

/** What a theme replaced, so that one tap brings it back. */
type Before = { theme: ThemeId; iconShape: HomeOptions['iconShape']; lock: LockConfig; wallpaper?: string; /** From before there were wallpapers. */ photo?: string; after?: string };
const BEFORE = 'beforeTheme';

export function themeBefore(): Before | null {
  try {
    const raw = LauncherKit?.getSetting(BEFORE);
    return raw ? (JSON.parse(raw) as Before) : null;
  } catch (e) {
    noted('Themes')(e);
    return null;
  }
}

type Current = { theme: ThemeId; iconShape: HomeOptions['iconShape']; wallpaper?: string };
type Update = (patch: Current & { photo?: string }) => void;

/** Whether both screens look as this theme made them: chosen, and nothing of it changed since. */
export function isWorn(id: ThemeId, current: Current, lock: Pick<LockConfig, 'wallpaper' | 'style' | 'font' | 'finish' | 'color'>): boolean {
  const pack = THEMES[id];
  const home = current.theme === id && !current.wallpaper && current.iconShape === pack.iconShape;
  return home && (lock.wallpaper === pack.wallpaper || lock.wallpaper === 'same') && lock.style === pack.clock.style && lock.font === pack.clock.font && lock.finish === pack.clock.finish && lock.color === pack.color;
}

/** Puts a theme on. The lock screen stays on or off, and keeps its widgets, notifications and buttons. */
export function applyTheme(id: ThemeId, current: Current, update: Update) {
  const pack = THEMES[id];
  const lock = loadLock();
  const earlier = themeBefore();
  // Trying one theme after another with nothing changed in between: Undo still goes back to before the first.
  const untouched =
    !!earlier &&
    !current.wallpaper &&
    current.iconShape === THEMES[current.theme].iconShape &&
    earlier.after === JSON.stringify(lock);
  const before: Before = untouched
    ? earlier
    : { theme: current.theme, iconShape: current.iconShape, wallpaper: current.wallpaper, lock };
  // A theme brings its own wallpaper: it shows in place of a chosen one or a photo.
  update({ theme: id, iconShape: pack.iconShape, wallpaper: '' });
  saveLock({ ...lock, ...pack.clock, position: 'top', date: 'above', leadingZero: false, color: pack.color, wallpaper: pack.wallpaper });
  LauncherKit?.setSetting(BEFORE, JSON.stringify({ ...before, after: JSON.stringify(loadLock()) } satisfies Before));
}

export function undoTheme(update: Update) {
  const before = themeBefore();
  if (!before) return;
  const old = before.wallpaper === undefined && before.photo ? { wallpaper: 'photo', photo: before.photo } : { wallpaper: before.wallpaper ?? '' };
  update({ theme: readThemeId(before.theme), iconShape: before.iconShape, ...old });
  // The photos stay those of now: a file from before may be gone.
  const { photo, cutout, several } = loadLock();
  saveLock({ ...before.lock, photo, cutout, several });
  LauncherKit?.setSetting(BEFORE, '');
}
