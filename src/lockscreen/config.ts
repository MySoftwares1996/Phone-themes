import { LauncherKit } from '../../modules/launcher-kit';
import { noted } from '../support/errorLog';

export const LAYOUTS = ['glance', 'big', 'stacked', 'corner', 'analog'] as const;
export type Layout = (typeof LAYOUTS)[number];
export const LAYOUT_NAMES: Record<Layout, string> = { glance: 'Glass Glance', big: 'Big clock', stacked: 'Stacked', corner: 'Corner', analog: 'Analog' };

export const CLOCKS = ['thin', 'bold', 'serif', 'mono', 'narrow', 'hand', 'glow', 'stacked', 'boxes', 'words', 'dial', 'dots', 'ring'] as const;
export type ClockStyle = (typeof CLOCKS)[number];
export const CLOCK_NAMES: Record<ClockStyle, string> = {
  thin: 'Thin',
  bold: 'Bold',
  serif: 'Serif',
  mono: 'Mono',
  narrow: 'Narrow',
  hand: 'Handwritten',
  glow: 'Glow',
  stacked: 'Stacked',
  boxes: 'Boxes',
  words: 'Words',
  dial: 'Dial',
  dots: 'Dots',
  ring: 'Day ring',
};

/** Solid digits, or see-through ones that shade from the chosen colour down to near white. */
export const FINISHES = ['contrast', 'texture'] as const;
export type Finish = (typeof FINISHES)[number];

export const COLOURS = ['#FFFFFF', '#FFD3A8', '#8BE0A4', '#8FC7FF', '#FF8FB1', '#C9A7FF'] as const;
export const COLOUR_NAMES = ['White', 'Peach', 'Green', 'Blue', 'Pink', 'Purple'] as const;

/** The info to show; notifications always show, with the phone's notification access. */
export const WIDGETS = ['weather', 'battery', 'event'] as const;
export type Widget = (typeof WIDGETS)[number];
export const WIDGET_NAMES: Record<Widget, string> = { weather: 'Weather', battery: 'Battery', event: 'Next event' };

export const PLACES = ['left', 'centre', 'right'] as const;
export const FORMATS = ['auto', '12', '24'] as const;
export const CORNERS = ['round', 'soft', 'square'] as const;
export const CORNER_RADIUS: Record<(typeof CORNERS)[number], number> = { round: 20, soft: 12, square: 4 };
/** The cards under the clock, in the order chosen. */
export const PARTS = ['facts', 'music', 'note', 'notifications'] as const;
export type Part = (typeof PARTS)[number];
export const BUTTONS = ['torch', 'camera', 'none'] as const;
export const HINTS = ['both', 'bar', 'none'] as const;
export const SCENES: readonly (readonly [string, string, ...string[]])[] = [
  ['#5B45C9', '#232A55', '#1B8F86'],
  ['#1E2A3A', '#4F6D7A'],
  ['#C2557A', '#3A2A6A'],
  ['#101218', '#101218'],
  ['#31705A', '#10231C'],
  ['#B9733A', '#3A2012'],
];

/** What one layout looks like; each layout keeps its own. */
export type Look = {
  clock: ClockStyle;
  finish: Finish;
  /** The clock's size, 0 (small) to 1 (large); 0.7 is each design's ordinary size. */
  size: number;
  colour: string;
  widgets: Widget[];
  /** The address of a chosen picture, or null for a colour background. */
  photo: string | null;
  /** Which of SCENES, or null for the layout's own colours. */
  scene: number | null;
  /** The background follows the time of day and the weather; a chosen picture or colour turns it off. */
  sky: boolean;
  /** The owner's own note, shown as a yellow slip. */
  noteOn: boolean;
  note: string;
  /** Dimmer from 10 pm to 6 am. */
  night: boolean;
  /** One card for each app's notifications, opened by a tap. */
  grouped: boolean;
  /** How much the photo is darkened and blurred, 0 to 1. */
  dim: number;
  blur: number;
  place: (typeof PLACES)[number];
  format: (typeof FORMATS)[number];
  greetingOn: boolean;
  /** The owner's own greeting; empty for "Good morning" and so on. */
  greeting: string;
  music: boolean;
  order: Part[];
  /** How solid the cards are, 0 to 1, and their corners. */
  solid: number;
  corners: (typeof CORNERS)[number];
  left: (typeof BUTTONS)[number];
  right: (typeof BUTTONS)[number];
  hint: (typeof HINTS)[number];
};

export type LockConfig = { layout: Layout; looks: Record<Layout, Look> };

type Own = Pick<Look, 'clock' | 'size' | 'colour' | 'widgets'>;

/** What every layout starts with. */
const COMMON: Omit<Look, keyof Own> = {
  finish: 'contrast',
  photo: null,
  scene: null,
  sky: false,
  noteOn: false,
  note: '',
  grouped: true,
  night: true,
  dim: 0.25,
  blur: 0,
  place: 'centre',
  format: 'auto',
  greetingOn: true,
  greeting: '',
  music: true,
  order: [...PARTS],
  solid: 0.4,
  corners: 'round',
  left: 'torch',
  right: 'camera',
  hint: 'both',
};

/** The other layouts start without the greeting and the music card. */
const PLAIN = { ...COMMON, greetingOn: false, music: false };

export const DEFAULT_LOOKS: Record<Layout, Look> = {
  glance: { ...COMMON, clock: 'thin', size: 0.7, colour: '#FFFFFF', widgets: ['weather', 'battery', 'event'] },
  big: { ...PLAIN, clock: 'thin', size: 0.7, colour: '#FFFFFF', widgets: ['weather', 'battery', 'event'] },
  stacked: { ...PLAIN, clock: 'stacked', size: 0.7, colour: '#FFD3A8', widgets: ['weather'] },
  corner: { ...PLAIN, clock: 'bold', size: 0.7, colour: '#FFFFFF', widgets: [], place: 'left' },
  analog: { ...PLAIN, clock: 'dial', size: 0.7, colour: '#FFD3A8', widgets: ['weather', 'battery'] },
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

const oneOf = <T,>(list: readonly T[], value: unknown, fallback: T) => (list.includes(value as T) ? (value as T) : fallback);
const share = (value: unknown, fallback: number) => (typeof value === 'number' ? Math.min(1, Math.max(0, value)) : fallback);

/** A saved look, with anything missing or odd taken from the layout's own. */
function readLook(saved: (Partial<Look> & { font?: unknown }) | undefined, fallback: Look): Look {
  // Saved before there were clock styles: keep the chosen typeface, except where the design has its own clock.
  const old = fallback.clock === 'stacked' || fallback.clock === 'dial' ? fallback.clock : oneOf(CLOCKS, saved?.font, fallback.clock);
  const order = Array.isArray(saved?.order) ? saved.order.filter((p) => PARTS.includes(p)) : [];
  // Saved before there was a note: it goes above the notifications, where it is seen.
  if (order.length && !order.includes('note')) order.splice(Math.max(0, order.indexOf('notifications')), 0, 'note');
  return {
    clock: oneOf(CLOCKS, saved?.clock, old),
    finish: oneOf(FINISHES, saved?.finish, fallback.finish),
    size: share(saved?.size, fallback.size),
    colour: oneOf<string>(COLOURS, saved?.colour, fallback.colour),
    widgets: Array.isArray(saved?.widgets) ? WIDGETS.filter((w) => saved.widgets!.includes(w)) : fallback.widgets,
    photo: typeof saved?.photo === 'string' ? saved.photo : null,
    scene: typeof saved?.scene === 'number' && SCENES[saved.scene] ? saved.scene : null,
    sky: typeof saved?.sky === 'boolean' ? saved.sky : fallback.sky,
    noteOn: typeof saved?.noteOn === 'boolean' ? saved.noteOn : fallback.noteOn,
    note: typeof saved?.note === 'string' ? saved.note.slice(0, 200) : fallback.note,
    night: typeof saved?.night === 'boolean' ? saved.night : fallback.night,
    grouped: typeof saved?.grouped === 'boolean' ? saved.grouped : fallback.grouped,
    dim: share(saved?.dim, fallback.dim),
    blur: share(saved?.blur, fallback.blur),
    place: oneOf(PLACES, saved?.place, fallback.place),
    format: oneOf(FORMATS, saved?.format, fallback.format),
    greetingOn: typeof saved?.greetingOn === 'boolean' ? saved.greetingOn : fallback.greetingOn,
    greeting: typeof saved?.greeting === 'string' ? saved.greeting.slice(0, 40) : fallback.greeting,
    music: typeof saved?.music === 'boolean' ? saved.music : fallback.music,
    order: [...new Set([...order, ...PARTS])],
    solid: share(saved?.solid, fallback.solid),
    corners: oneOf(CORNERS, saved?.corners, fallback.corners),
    left: oneOf(BUTTONS, saved?.left, fallback.left),
    right: oneOf(BUTTONS, saved?.right, fallback.right),
    hint: oneOf(HINTS, saved?.hint, fallback.hint),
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
