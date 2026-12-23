import { LauncherKit } from '../../modules/launcher-kit';
import { noted } from '../support/errorLog';

export const LAYOUTS = ['glance', 'big', 'stacked', 'corner', 'analog'] as const;
export type Layout = (typeof LAYOUTS)[number];
export const LAYOUT_NAMES: Record<Layout, string> = { glance: 'Glass Glance', big: 'Big clock', stacked: 'Stacked', corner: 'Corner', analog: 'Analog' };

export const FONTS = ['thin', 'bold', 'serif', 'mono'] as const;
export type Font = (typeof FONTS)[number];
export const FONT_NAMES: Record<Font, string> = { thin: 'Thin', bold: 'Bold', serif: 'Serif', mono: 'Mono' };

export const COLOURS = ['#FFFFFF', '#FFD3A8', '#8BE0A4', '#8FC7FF', '#FF8FB1', '#C9A7FF'] as const;
export const COLOUR_NAMES = ['White', 'Peach', 'Green', 'Blue', 'Pink', 'Purple'] as const;

export const WIDGETS = ['weather', 'battery', 'event', 'notifications'] as const;
export type Widget = (typeof WIDGETS)[number];
export const WIDGET_NAMES: Record<Widget, string> = { weather: 'Weather', battery: 'Battery', event: 'Next event', notifications: 'Notifications' };

/** What one layout looks like; each layout keeps its own. */
export type Look = {
  font: Font;
  /** The clock's size, 0 (small) to 1 (large). */
  size: number;
  colour: string;
  widgets: Widget[];
  /** The address of a chosen picture, or null for the layout's own background. */
  photo: string | null;
};

export type LockConfig = { layout: Layout; looks: Record<Layout, Look> };

export const DEFAULT_LOOKS: Record<Layout, Look> = {
  glance: { font: 'thin', size: 0.7, colour: '#FFFFFF', widgets: ['weather', 'battery', 'event', 'notifications'], photo: null },
  big: { font: 'thin', size: 0.7, colour: '#FFFFFF', widgets: ['weather', 'battery', 'event'], photo: null },
  stacked: { font: 'bold', size: 0.7, colour: '#FFD3A8', widgets: ['weather'], photo: null },
  corner: { font: 'bold', size: 0.7, colour: '#FFFFFF', widgets: ['notifications'], photo: null },
  analog: { font: 'thin', size: 0.7, colour: '#FFD3A8', widgets: ['weather', 'battery'], photo: null },
};

export const BACKGROUNDS: Record<Layout, readonly [string, string, ...string[]]> = {
  glance: ['#5B45C9', '#232A55', '#1B8F86'],
  big: ['#1E2A3A', '#4F6D7A'],
  stacked: ['#3A2A6A', '#C2557A'],
  corner: ['#7FB3C8', '#15242F'],
  analog: ['#101218', '#101218'],
};

const KEY = 'lockScreen';
/** Read by the Android side as the screen goes off. */
const ON_KEY = 'lockScreenOn';

function readLook(saved: Partial<Look> | undefined, fallback: Look): Look {
  return {
    font: FONTS.includes(saved?.font as Font) ? saved!.font! : fallback.font,
    size: typeof saved?.size === 'number' ? Math.min(1, Math.max(0, saved.size)) : fallback.size,
    colour: COLOURS.includes(saved?.colour as (typeof COLOURS)[number]) ? saved!.colour! : fallback.colour,
    widgets: Array.isArray(saved?.widgets) ? WIDGETS.filter((w) => saved.widgets!.includes(w)) : fallback.widgets,
    photo: typeof saved?.photo === 'string' ? saved.photo : null,
  };
}

export function loadLock(): LockConfig {
  let saved: { layout?: Layout; looks?: Partial<Record<Layout, Partial<Look>>> } = {};
  try {
    saved = JSON.parse(LauncherKit?.getSetting(KEY) || '{}');
  } catch (e) {
    noted('LockScreen')(e);
  }
  const looks = Object.fromEntries(LAYOUTS.map((l) => [l, readLook(saved.looks?.[l], DEFAULT_LOOKS[l])])) as Record<Layout, Look>;
  return { layout: LAYOUTS.includes(saved.layout as Layout) ? saved.layout! : 'glance', looks };
}

export function saveLock(config: LockConfig) {
  LauncherKit?.setSetting(KEY, JSON.stringify(config));
}

/**
 * The installed Android side keeps only the newest chosen picture (it deletes the one before), so every layout that
 * shows a picture moves to the new one.
 */
export function sharePhoto(config: LockConfig, photo: string): LockConfig {
  const looks = Object.fromEntries(
    LAYOUTS.map((l) => [l, config.looks[l].photo ? { ...config.looks[l], photo } : config.looks[l]]),
  ) as Record<Layout, Look>;
  return { ...config, looks };
}

export const isLockOn = () => LauncherKit?.getSetting(ON_KEY) === 'on';
export const setLockOn = (on: boolean) => LauncherKit?.setSetting(ON_KEY, on ? 'on' : 'off');
