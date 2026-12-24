import { LauncherKit } from '../../modules/launcher-kit';
import { noted } from '../support/errorLog';
import { HOME_BACKGROUND } from '../theme/themes';
import type { HomeOptions } from './homeOptions';

/** One-tap themes: the home screen's colours, the App Library's glow and the icon shape, together. */
export const THEME_IDS = ['original', 'aurora', 'sunset', 'forest', 'midnight'] as const;
export type ThemeId = (typeof THEME_IDS)[number];

type Pack = {
  name: string;
  home: readonly [string, string, string];
  glow: readonly [string, string, string];
  iconShape: HomeOptions['iconShape'];
};

export const THEMES: Record<ThemeId, Pack> = {
  original: {
    name: 'Original',
    home: HOME_BACKGROUND,
    glow: ['rgba(107,91,149,0.75)', 'rgba(29,34,51,0.72)', 'rgba(47,143,157,0.6)'],
    iconShape: 'circle',
  },
  aurora: {
    name: 'Aurora',
    home: ['#2A1F5C', '#23305A', '#1B6F70'],
    glow: ['rgba(91,69,201,0.75)', 'rgba(35,42,85,0.72)', 'rgba(27,143,134,0.6)'],
    iconShape: 'squircle',
  },
  sunset: {
    name: 'Sunset',
    home: ['#32245A', '#6E3A6E', '#B45374'],
    glow: ['rgba(194,87,122,0.75)', 'rgba(58,42,106,0.72)', 'rgba(185,115,58,0.55)'],
    iconShape: 'rounded',
  },
  forest: {
    name: 'Forest',
    home: ['#10231C', '#1C4636', '#31705A'],
    glow: ['rgba(49,112,90,0.75)', 'rgba(16,35,28,0.75)', 'rgba(139,224,164,0.35)'],
    iconShape: 'rounded',
  },
  midnight: {
    name: 'Midnight',
    home: ['#05060D', '#0B0E18', '#171B2C'],
    glow: ['rgba(30,36,64,0.8)', 'rgba(8,10,18,0.8)', 'rgba(60,90,140,0.4)'],
    iconShape: 'circle',
  },
};

export const readThemeId = (value: unknown): ThemeId => (THEME_IDS.includes(value as ThemeId) ? (value as ThemeId) : 'original');

/** What a theme replaced, so that one tap brings it back. */
type Before = { theme: ThemeId; iconShape: HomeOptions['iconShape'] };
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

/** Puts a theme on, remembering the one before for Undo. */
export function applyTheme(id: ThemeId, current: Current, update: Update) {
  LauncherKit?.setSetting(BEFORE, JSON.stringify({ theme: current.theme, iconShape: current.iconShape } satisfies Before));
  update({ theme: id, iconShape: THEMES[id].iconShape });
}

export function undoTheme(update: Update) {
  const before = themeBefore();
  if (!before) return;
  update({ theme: readThemeId(before.theme), iconShape: before.iconShape });
  LauncherKit?.setSetting(BEFORE, '');
}
