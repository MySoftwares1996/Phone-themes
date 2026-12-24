import { LauncherKit } from '../../modules/launcher-kit';
import { DEFAULT_LOOKS, loadLock, saveLock, type Layout, type Look, type LockConfig } from '../lockscreen/config';
import { noted } from '../support/errorLog';
import { HOME_BACKGROUND } from '../theme/themes';
import type { HomeOptions } from './homeOptions';

/** One-tap themes: the home screen's colours, the App Library's glow, the icon shape and a lock screen, together. */
export const THEME_IDS = ['original', 'aurora', 'sunset', 'forest', 'midnight'] as const;
export type ThemeId = (typeof THEME_IDS)[number];

type Pack = {
  name: string;
  home: readonly [string, string, string];
  glow: readonly [string, string, string];
  iconShape: HomeOptions['iconShape'];
  layout: Layout;
  look: Partial<Look>;
};

export const THEMES: Record<ThemeId, Pack> = {
  original: {
    name: 'Original',
    home: HOME_BACKGROUND,
    glow: ['rgba(107,91,149,0.75)', 'rgba(29,34,51,0.72)', 'rgba(47,143,157,0.6)'],
    iconShape: 'circle',
    layout: 'glance',
    look: { clock: DEFAULT_LOOKS.glance.clock, colour: '#FFFFFF', scene: null, finish: 'contrast' },
  },
  aurora: {
    name: 'Aurora',
    home: ['#2A1F5C', '#23305A', '#1B6F70'],
    glow: ['rgba(91,69,201,0.75)', 'rgba(35,42,85,0.72)', 'rgba(27,143,134,0.6)'],
    iconShape: 'squircle',
    layout: 'glance',
    look: { clock: 'thin', colour: '#FFFFFF', scene: 0, finish: 'texture' },
  },
  sunset: {
    name: 'Sunset',
    home: ['#32245A', '#6E3A6E', '#B45374'],
    glow: ['rgba(194,87,122,0.75)', 'rgba(58,42,106,0.72)', 'rgba(185,115,58,0.55)'],
    iconShape: 'rounded',
    layout: 'stacked',
    look: { clock: 'stacked', colour: '#FFD3A8', scene: 2, finish: 'contrast' },
  },
  forest: {
    name: 'Forest',
    home: ['#10231C', '#1C4636', '#31705A'],
    glow: ['rgba(49,112,90,0.75)', 'rgba(16,35,28,0.75)', 'rgba(139,224,164,0.35)'],
    iconShape: 'rounded',
    layout: 'big',
    look: { clock: 'serif', colour: '#8BE0A4', scene: 4, finish: 'contrast' },
  },
  midnight: {
    name: 'Midnight',
    home: ['#05060D', '#0B0E18', '#171B2C'],
    glow: ['rgba(30,36,64,0.8)', 'rgba(8,10,18,0.8)', 'rgba(60,90,140,0.4)'],
    iconShape: 'circle',
    layout: 'big',
    look: { clock: 'bold', colour: '#8FC7FF', scene: 3, finish: 'contrast' },
  },
};

export const readThemeId = (value: unknown): ThemeId => (THEME_IDS.includes(value as ThemeId) ? (value as ThemeId) : 'original');

/** What a theme replaced, so that one tap brings it back. */
type Before = { theme: ThemeId; iconShape: HomeOptions['iconShape']; lock: LockConfig };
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

type Current = { theme: ThemeId; iconShape: HomeOptions['iconShape'] };
type Update = (patch: Current) => void;

/** Puts a theme on. The lock screen stays on or off as it was; its picture is kept for Undo. */
export function applyTheme(id: ThemeId, current: Current, update: Update) {
  const pack = THEMES[id];
  const lock = loadLock();
  LauncherKit?.setSetting(BEFORE, JSON.stringify({ theme: current.theme, iconShape: current.iconShape, lock } satisfies Before));
  update({ theme: id, iconShape: pack.iconShape });
  saveLock({ layout: pack.layout, looks: { ...lock.looks, [pack.layout]: { ...lock.looks[pack.layout], ...pack.look, photo: null, sky: false } } });
}

export function undoTheme(update: Update) {
  const before = themeBefore();
  if (!before) return;
  update({ theme: readThemeId(before.theme), iconShape: before.iconShape });
  saveLock(before.lock);
  LauncherKit?.setSetting(BEFORE, '');
}
