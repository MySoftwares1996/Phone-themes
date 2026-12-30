import { LauncherKit } from '../../modules/launcher-kit';
import { loadLock, saveLock, STYLES, type ClockColor, type ClockStyle, type LockConfig } from '../lockscreen/config';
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
  /** The lock screen: its clock style, and its colour. */
  style: ClockStyle;
  color: ClockColor;
};

export const THEMES: Record<ThemeId, Pack> = {
  original: {
    // As the app comes: see DEFAULT_LOCK.
    name: 'Original',
    wallpaper: 'glass-burgundy',
    iconShape: 'system',
    style: 'rounded',
    color: 'lilac',
  },
  aurora: {
    name: 'Aurora',
    wallpaper: 'petals-violet',
    iconShape: 'system',
    style: 'tall',
    color: 'white',
  },
  sunset: {
    name: 'Sunset',
    wallpaper: 'petals-coral',
    iconShape: 'system',
    style: 'tallGlass',
    color: 'peach',
  },
  forest: {
    name: 'Forest',
    wallpaper: 'petals-fern',
    iconShape: 'system',
    style: 'tall',
    color: 'mint',
  },
  midnight: {
    name: 'Midnight',
    wallpaper: 'glass-black',
    iconShape: 'system',
    style: 'compact',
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
export function isWorn(id: ThemeId, current: Current, lock: Pick<LockConfig, 'wallpaper' | 'style' | 'color'>): boolean {
  const pack = THEMES[id];
  const home = current.theme === id && !current.wallpaper && current.iconShape === pack.iconShape;
  return home && (lock.wallpaper === pack.wallpaper || lock.wallpaper === 'same') && lock.style === pack.style && lock.color === pack.color;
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
  saveLock({ ...lock, ...STYLES.find((st) => st.id === pack.style)!.preset, color: pack.color, wallpaper: pack.wallpaper, style: pack.style });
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
