import { LauncherKit } from '../../modules/launcher-kit';
import { setKept } from '../settings/kept';
import { noted } from '../support/errorLog';
import { NO_TURNS, readTurns, type Turns } from '../wallpaper/turns';
import { readChoice } from '../wallpaper/wallpapers';

/** Everything about the theme's lock screen the user can change (Settings › Lock screen › Customize). */

/** Whose figures and letters, for the clock and the date (`Face.tsx`). */
export type ClockFont = 'sleek' | 'classic' | 'soft' | 'tall' | 'wide' | 'serif' | 'slab' | 'stencil' | 'bubble' | 'deco' | 'lines' | 'tube' | 'dots' | 'swing' | 'brush' | 'hindi' | 'telugu';
/** 'wallpaper' and 'wallpaperMany' are one and several colours found in the wallpaper; the others are chosen. */
export type ClockColor =
  | 'wallpaper' | 'white' | 'peach' | 'sky' | 'mint' | 'rose' | 'gold' | 'lilac' | 'red' | 'orange' | 'green' | 'teal' | 'blue' | 'purple' | 'pink'
  | 'wallpaperMany' | 'sunset' | 'rainbow' | 'ocean' | 'candy' | 'aurora' | 'fire';
/** How several colours stand: flowing from top to bottom, or one to each figure. */
export type ColorSpread = 'blend' | 'each';
export type InfoLine = 'weather' | 'event' | 'date';
export type LockWidget = 'weather' | 'battery' | 'buds' | 'event' | 'world' | 'unread' | 'date' | 'note' | 'highlow' | 'week' | 'year' | 'storage' | 'sound' | 'network' | 'steps';
export type LockButton = 'torch' | 'camera' | 'timer' | 'calculator' | 'lens' | 'recorder' | 'none';
export type NoteStyle = 'count' | 'stack' | 'list';
export type NotePrivacy = 'hide' | 'show' | 'none';
/** Large in one line, hours over minutes, or small beside the date. */
export type ClockStyle = 'big' | 'lines' | 'small';
export type ClockWeight = 'light' | 'regular' | 'heavy';
export type ClockPlace = 'top' | 'middle' | 'lower';
/** A line over or under the clock, the day in large, a calendar's leaf, a glass chip, or beside the clock. */
export type DatePlace = 'above' | 'below' | 'day' | 'leaf' | 'chip' | 'beside' | 'hidden';
/** Where the widget row sits. */
export type WidgetPlace = 'top' | 'bottom';
export type ClockFinish = 'glass' | 'solid' | 'fade' | 'outline' | 'neon' | 'duo';

export type LockConfig = {
  style: ClockStyle;
  font: ClockFont;
  color: ClockColor;
  spread: ColorSpread;
  /** What the figures are made of. */
  finish: ClockFinish;
  /** How solid glass figures are, 0 (clearest) to 1. */
  clarity: number;
  /** The music card with a big cover and controls of its own row. */
  bigMedia: boolean;
  /** How tall the clock is at most, CLOCK_MIN to CLOCK_MAX. */
  clockSize: number;
  weight: ClockWeight;
  position: ClockPlace;
  date: DatePlace;
  hour24: boolean;
  leadingZero: boolean;
  /** The line above the clock: the date, plus one more thing. */
  info: InfoLine;
  /** Up to five small widgets in one row, in this order. */
  widgets: LockWidget[];
  /** Under the clock, or at the foot of the screen. */
  widgetsAt: WidgetPlace;
  /** The world clock widget's city (an IANA time zone). */
  worldZone: string;
  left: LockButton;
  right: LockButton;
  /** How waiting notifications show: a count, a stack per app, or a list. */
  notes: NoteStyle;
  /** What notifications say before unlocking: hidden (app and count only), shown, or no notifications at all. */
  privacy: NotePrivacy;
  media: boolean;
  /** Darker cards behind notifications, for busy photos. */
  shade: boolean;
  /** Always-on dimming of the wallpaper, 0 to 0.45. */
  dim: number;
  /** Darker after 8 pm and before 6 am, easier on the eyes in the dark. */
  nightDim: boolean;
  /** After 8 pm and on the charger: a smaller, darker clock with the charge under it. */
  glance: boolean;
  /** 'same' (what the home screen shows), 'photo' (the chosen picture), 'several', or a choice from `wallpaper/wallpapers`. */
  wallpaper: string;
  /** The wallpapers that take turns while `wallpaper` is 'several'; kept while it is not. */
  several: Turns;
  /** Where both screens have several that take turns: the lock screen shows another than the home screen. */
  apart: boolean;
  /** The launcher's own copy of the chosen picture, or ''. */
  photo: string;
  /** The photo's person or thing, cut out to sit before the clock, or ''. */
  cutout: string;
  /** The wallpaper's front layer, or a photo's cut-out, passes over the clock's foot. */
  depth: boolean;
  /** The wallpaper drifts slowly; still on Battery saver. Not for a photo of one's own. */
  live: boolean;
  /** Whether the summary card names the next event and the note's words; anyone holding the phone can read them. */
  names: boolean;
  /** 4 since the card at the foot is off unless added; 5 since the rounded glass clock is the one to begin with; 6 since the clock has faces of its own; 7 since it goes by the wallpaper to begin with; 8 since glass is Liquid Glass. */
  version: number;
};

export const MAX_WIDGETS = 5;
export const CLOCK_MIN = 40;
export const CLOCK_MAX = 320;

export const DEFAULT_LOCK: LockConfig = {
  style: 'big',
  font: 'sleek',
  color: 'wallpaper',
  spread: 'blend',
  finish: 'glass',
  clarity: 0.5,
  bigMedia: true,
  clockSize: 184,
  weight: 'regular',
  position: 'top',
  date: 'above',
  hour24: false,
  leadingZero: false,
  info: 'weather',
  widgets: [],
  widgetsAt: 'bottom',
  worldZone: 'Europe/London',
  left: 'torch',
  right: 'camera',
  notes: 'stack',
  privacy: 'hide',
  media: true,
  shade: false,
  dim: 0,
  nightDim: true,
  glance: true,
  wallpaper: 'glass-burgundy',
  several: NO_TURNS,
  apart: false,
  photo: '',
  cutout: '',
  depth: true,
  live: true,
  names: false,
  version: 8,
};

/** The clocks from before version 6, each as the new one nearest to it. */
const OLD_STYLES: Record<string, Pick<LockConfig, 'style' | 'font' | 'finish'> & Partial<Pick<LockConfig, 'weight'>>> = {
  tallGlass: { style: 'big', font: 'tall', finish: 'glass' },
  tall: { style: 'big', font: 'tall', finish: 'solid' },
  compact: { style: 'small', font: 'classic', finish: 'solid', weight: 'heavy' },
  rounded: { style: 'big', font: 'soft', finish: 'glass', weight: 'regular' },
  serif: { style: 'big', font: 'serif', finish: 'solid', weight: 'regular' },
  outline: { style: 'big', font: 'classic', finish: 'outline', weight: 'heavy' },
  neon: { style: 'big', font: 'tube', finish: 'neon', weight: 'regular' },
  duo: { style: 'big', font: 'classic', finish: 'duo', weight: 'heavy' },
  digital: { style: 'big', font: 'dots', finish: 'solid', weight: 'regular' },
  side: { style: 'lines', font: 'classic', finish: 'solid', weight: 'light' },
};
/** The fonts the two tall ones could have. */
const OLD_FONTS: Record<string, ClockFont> = { bold: 'classic', thin: 'classic', light: 'classic', stretch: 'tall', mono: 'dots', serif: 'serif', glass: 'classic' };
const OLD_WEIGHTS: Record<string, ClockWeight> = { thin: 'light', light: 'light', regular: 'regular', bold: 'heavy', heavy: 'heavy' };

function fromOld(s: Record<string, unknown>, size: number): Partial<LockConfig> {
  const id = String(s.style ?? '');
  const now = Object.hasOwn(OLD_STYLES, id) ? OLD_STYLES[id] : null;
  // One that was gone already.
  if (!now) return { style: DEFAULT_LOCK.style, font: DEFAULT_LOCK.font, finish: DEFAULT_LOCK.finish, weight: DEFAULT_LOCK.weight, clockSize: DEFAULT_LOCK.clockSize };
  const tall = id === 'tall' || id === 'tallGlass';
  return {
    weight: OLD_WEIGHTS[String(s.weight)] ?? 'light',
    ...now,
    // Their light was as strong as the regular of today.
    ...(tall ? { font: OLD_FONTS[String(s.font)] ?? 'tall', weight: s.weight === 'heavy' || s.weight === 'bold' ? 'heavy' : 'regular' } : {}),
    ...(id === 'tall' && s.finish === 'texture' ? { finish: 'fade' } : {}),
    // Those were drawn out to more than twice their size.
    clockSize: Math.min(CLOCK_MAX, Math.round(tall || id === 'side' ? size * 2.2 : size)),
  };
}

/** Glass clocks from before Liquid Glass take its figures, its clearness and its size once (the owner, 1 Jan: "Add the glass clock"). */
export function inLiquidGlass<T extends Pick<LockConfig, 'style' | 'font' | 'finish' | 'clarity'> & { clockSize?: number }>(look: T): T {
  if (look.finish !== 'glass' || look.style === 'small') return look;
  const tall = look.style === 'big' && look.clockSize !== undefined ? { clockSize: Math.max(DEFAULT_LOCK.clockSize, look.clockSize) } : {};
  return { ...look, font: DEFAULT_LOCK.font, clarity: DEFAULT_LOCK.clarity, ...tall };
}

/** Saved settings from any version, made whole (new fields get their defaults, unknown values are dropped). */
export function normalizeLock(saved: unknown): LockConfig {
  const s = (saved && typeof saved === 'object' ? saved : {}) as Partial<LockConfig> & { size?: string };
  const pick = <T extends string>(v: unknown, ok: readonly T[], d: T): T => (ok.includes(v as T) ? (v as T) : d);
  // Rows saved while the card was there to begin with (or as round widgets) were not asked for: it starts empty.
  const widgets = Array.isArray(s.widgets) && s.version !== 2 && s.version !== 3
    ? s.widgets.filter((w): w is LockWidget => WIDGET_IDS.includes(w as LockWidget)).slice(0, MAX_WIDGETS)
    : DEFAULT_LOCK.widgets;
  const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
  // Saved before clock sizes: Normal and Tall become 104 and 136.
  const size = Math.min(CLOCK_MAX, Math.max(CLOCK_MIN, typeof s.clockSize === 'number' ? s.clockSize : s.size === 'tall' ? 136 : DEFAULT_LOCK.clockSize));
  const several = readTurns(s.several);
  const made: LockConfig = {
    style: pick(s.style, STYLE_IDS, DEFAULT_LOCK.style),
    font: pick(s.font, FONT_IDS, DEFAULT_LOCK.font),
    color: pick(s.color, COLOR_IDS, DEFAULT_LOCK.color),
    spread: pick(s.spread, ['blend', 'each'] as const, DEFAULT_LOCK.spread),
    finish: pick(s.finish, FINISH_IDS, DEFAULT_LOCK.finish),
    clarity: typeof s.clarity === 'number' ? Math.min(1, Math.max(0, s.clarity)) : DEFAULT_LOCK.clarity,
    bigMedia: bool(s.bigMedia, DEFAULT_LOCK.bigMedia),
    clockSize: Math.round(size),
    weight: pick(s.weight, WEIGHT_IDS, DEFAULT_LOCK.weight),
    position: pick(s.position, ['top', 'middle', 'lower'] as const, DEFAULT_LOCK.position),
    date: pick(s.date, DATE_IDS, DEFAULT_LOCK.date),
    hour24: bool(s.hour24, DEFAULT_LOCK.hour24),
    leadingZero: bool(s.leadingZero, DEFAULT_LOCK.leadingZero),
    info: pick(s.info, ['weather', 'event', 'date'] as const, DEFAULT_LOCK.info),
    widgets: Array.from(new Set(widgets)),
    widgetsAt: pick(s.widgetsAt, ['top', 'bottom'] as const, DEFAULT_LOCK.widgetsAt),
    worldZone: typeof s.worldZone === 'string' && s.worldZone ? s.worldZone : DEFAULT_LOCK.worldZone,
    left: pick(s.left, BUTTON_IDS, DEFAULT_LOCK.left),
    right: pick(s.right, BUTTON_IDS, DEFAULT_LOCK.right),
    notes: pick(s.notes, ['count', 'stack', 'list'] as const, DEFAULT_LOCK.notes),
    privacy: pick(s.privacy, ['hide', 'show', 'none'] as const, DEFAULT_LOCK.privacy),
    media: typeof s.media === 'boolean' ? s.media : DEFAULT_LOCK.media,
    shade: typeof s.shade === 'boolean' ? s.shade : DEFAULT_LOCK.shade,
    dim: typeof s.dim === 'number' ? Math.min(0.45, Math.max(0, s.dim)) : DEFAULT_LOCK.dim,
    nightDim: typeof s.nightDim === 'boolean' ? s.nightDim : DEFAULT_LOCK.nightDim,
    glance: typeof s.glance === 'boolean' ? s.glance : DEFAULT_LOCK.glance,
    wallpaper:
      // "Same as home" was the only default before the lock screen had pictures of its own; chosen again afterwards, it stays.
      (s.wallpaper === 'same' && (s.version ?? 0) >= 2) || s.wallpaper === 'photo' || (s.wallpaper === 'several' && several.ids.length)
        ? s.wallpaper
        : (readChoice(s.wallpaper) ?? DEFAULT_LOCK.wallpaper),
    several,
    apart: s.apart === true,
    photo: typeof s.photo === 'string' ? s.photo : DEFAULT_LOCK.photo,
    cutout: typeof s.cutout === 'string' ? s.cutout : DEFAULT_LOCK.cutout,
    depth: bool(s.depth, DEFAULT_LOCK.depth),
    live: bool(s.live, DEFAULT_LOCK.live),
    names: bool(s.names, DEFAULT_LOCK.names),
    version: 8,
  };
  const from = typeof s.version === 'number' ? s.version : 0;
  // The glass clock was asked for as the one to begin with: saves from before take it once.
  if (saved && from < 5) return { ...made, ...{ style: DEFAULT_LOCK.style, font: DEFAULT_LOCK.font, finish: DEFAULT_LOCK.finish, weight: DEFAULT_LOCK.weight, clockSize: DEFAULT_LOCK.clockSize }, color: DEFAULT_LOCK.color, clarity: DEFAULT_LOCK.clarity };
  // Lilac was what the clock began with: those who kept it take the wallpaper's colour once. Another choice stays.
  if (saved && from < 7 && made.color === 'lilac') made.color = DEFAULT_LOCK.color;
  const now = saved && from < 6 && s.style ? { ...made, ...fromOld(s, size) } : made;
  return saved && from < 8 ? inLiquidGlass(now) : now;
}

/** How the clock stands, each with the size it looks best at. */
export const STYLES: { id: ClockStyle; label: string; preset: Partial<LockConfig> }[] = [
  { id: 'big', label: 'Large', preset: { clockSize: 184 } },
  { id: 'lines', label: 'Two lines', preset: { clockSize: 250 } },
  { id: 'small', label: 'Small', preset: {} },
];
const STYLE_IDS = STYLES.map((s) => s.id);

export const FINISHES: { id: ClockFinish; label: string }[] = [
  { id: 'glass', label: 'Liquid Glass' },
  { id: 'solid', label: 'Colour' },
  { id: 'fade', label: 'Fade' },
  { id: 'outline', label: 'Outline' },
  { id: 'neon', label: 'Neon' },
  { id: 'duo', label: 'Two colours' },
];
const FINISH_IDS = FINISHES.map((f) => f.id);

export const DATES: { id: DatePlace; label: string }[] = [
  { id: 'above', label: 'Line above' },
  { id: 'below', label: 'Line below' },
  { id: 'day', label: 'Big day' },
  { id: 'leaf', label: 'Calendar leaf' },
  { id: 'chip', label: 'Glass chip' },
  { id: 'beside', label: 'Beside' },
  { id: 'hidden', label: 'Hidden' },
];
const DATE_IDS = DATES.map((d) => d.id);

export const WEIGHTS: ClockWeight[] = ['light', 'regular', 'heavy'];
const WEIGHT_IDS = WEIGHTS;

/** "9:04", "09:04" or "21:04", as chosen. */
export function clockText(now: Date, config: Pick<LockConfig, 'hour24' | 'leadingZero'>): string {
  const h = config.hour24 ? now.getHours() : now.getHours() % 12 || 12;
  const two = (n: number) => String(n).padStart(2, '0');
  const hh = config.leadingZero ? two(h) : String(h);
  return `${hh}:${two(now.getMinutes())}`;
}

export const FONTS: { id: ClockFont; label: string }[] = [
  { id: 'sleek', label: 'Sleek' },
  { id: 'classic', label: 'Classic' },
  { id: 'soft', label: 'Soft' },
  { id: 'tall', label: 'Tall' },
  { id: 'wide', label: 'Wide' },
  { id: 'serif', label: 'Serif' },
  { id: 'slab', label: 'Slab' },
  { id: 'stencil', label: 'Stencil' },
  { id: 'bubble', label: 'Bubble' },
  { id: 'deco', label: 'Deco' },
  { id: 'lines', label: 'Lines' },
  { id: 'tube', label: 'Tube' },
  { id: 'dots', label: 'Dots' },
  { id: 'swing', label: 'Swing' },
  { id: 'brush', label: 'Brush' },
  { id: 'hindi', label: 'Hindi' },
  { id: 'telugu', label: 'Telugu' },
];
/** Those that come in three thicknesses. */
export const THICKNESS: ReadonlySet<ClockFont> = new Set(['sleek', 'classic', 'soft', 'tall', 'wide', 'serif', 'stencil', 'hindi', 'telugu']);
const FONT_IDS = FONTS.map((f) => f.id);

/** A plain colour, or several. Those of the wallpaper are found by `useInk`. */
export const COLORS: { id: ClockColor; label: string; colors: string[] }[] = [
  { id: 'wallpaper', label: 'Wallpaper', colors: ['#FFFFFF'] },
  { id: 'white', label: 'White', colors: ['#FFFFFF'] },
  { id: 'peach', label: 'Peach', colors: ['#FFD9A8'] },
  { id: 'sky', label: 'Sky', colors: ['#9CC9FF'] },
  { id: 'mint', label: 'Mint', colors: ['#B6F0C2'] },
  { id: 'rose', label: 'Rose', colors: ['#FFB3C7'] },
  { id: 'gold', label: 'Gold', colors: ['#FFE27A'] },
  { id: 'lilac', label: 'Lilac', colors: ['#CFCAF7'] },
  { id: 'red', label: 'Red', colors: ['#FF7A72'] },
  { id: 'orange', label: 'Orange', colors: ['#FFAE5C'] },
  { id: 'green', label: 'Green', colors: ['#74E08A'] },
  { id: 'teal', label: 'Teal', colors: ['#6FE3DA'] },
  { id: 'blue', label: 'Blue', colors: ['#5FA8FF'] },
  { id: 'purple', label: 'Purple', colors: ['#B48CFF'] },
  { id: 'pink', label: 'Pink', colors: ['#FF86D4'] },
  { id: 'wallpaperMany', label: 'Wallpaper colours', colors: ['#FFFFFF', '#C9D3E6', '#FFFFFF'] },
  { id: 'sunset', label: 'Sunset', colors: ['#FFB36B', '#FF6F91', '#C86BFF'] },
  { id: 'rainbow', label: 'Rainbow', colors: ['#FF6B6B', '#FFD36B', '#7BFF8E', '#6BD9FF', '#8F7BFF', '#FF7BE5'] },
  { id: 'ocean', label: 'Ocean', colors: ['#A8F0FF', '#5FC8FF', '#5F86FF'] },
  { id: 'candy', label: 'Candy', colors: ['#FF8FC8', '#C79BFF', '#8FD6FF'] },
  { id: 'aurora', label: 'Aurora', colors: ['#A6FFB8', '#63E6E0', '#A58CFF'] },
  { id: 'fire', label: 'Fire', colors: ['#FFE27A', '#FF9A4D', '#FF5A5A'] },
];
export const fromWallpaper = (color: ClockColor) => color === 'wallpaper' || color === 'wallpaperMany';
export const manyColors = (color: ClockColor) => (COLORS.find((c) => c.id === color)?.colors.length ?? 1) > 1;
const COLOR_IDS = COLORS.map((c) => c.id);

export const WIDGETS: { id: LockWidget; label: string }[] = [
  { id: 'weather', label: 'Weather' },
  { id: 'battery', label: 'Battery' },
  { id: 'buds', label: 'Earbuds' },
  { id: 'event', label: 'Next event' },
  { id: 'world', label: 'World clock' },
  { id: 'unread', label: 'Unread' },
  { id: 'date', label: 'Date' },
  { id: 'note', label: 'Your note' },
  { id: 'highlow', label: 'High and low' },
  { id: 'week', label: 'Week number' },
  { id: 'year', label: 'Days left' },
  { id: 'storage', label: 'Free space' },
  { id: 'sound', label: 'Sound mode' },
  { id: 'network', label: 'Network' },
  { id: 'steps', label: 'Steps' },
];
const WIDGET_IDS = WIDGETS.map((w) => w.id);

export const BUTTONS: { id: LockButton; label: string; icon: string }[] = [
  { id: 'torch', label: 'Torch', icon: 'flashlight' },
  { id: 'camera', label: 'Camera', icon: 'camera' },
  { id: 'timer', label: 'Timer', icon: 'timer-outline' },
  { id: 'calculator', label: 'Calculator', icon: 'calculator' },
  { id: 'lens', label: 'Lens / QR', icon: 'scan' },
  { id: 'recorder', label: 'Recorder', icon: 'mic' },
  { id: 'none', label: 'None', icon: 'close' },
];
const BUTTON_IDS = BUTTONS.map((b) => b.id);

const KEY = 'lockStyle';
/** Read by the Android side as the screen goes off. */
const ON_KEY = 'lockScreenOn';

export function loadLock(): LockConfig {
  try {
    return normalizeLock(JSON.parse(LauncherKit?.getSetting(KEY) || '{}'));
  } catch (e) {
    noted('LockScreen')(e);
    return normalizeLock(null);
  }
}

export function saveLock(config: LockConfig) {
  LauncherKit?.setSetting(KEY, JSON.stringify(config));
}

/**
 * Saved screens: the one in use is under `lockStyle` (themes, backup and the lock screen read it there), the others
 * beside it, with the place the one in use has among them.
 */
export const MAX_SCREENS = 3;
const SLOTS_KEY = 'lockSlots';

export function loadScreens(): { screens: LockConfig[]; at: number } {
  let saved: { at?: unknown; others?: unknown } = {};
  try {
    saved = JSON.parse(LauncherKit?.getSetting(SLOTS_KEY) || '{}') ?? {};
  } catch (e) {
    noted('LockScreen')(e);
  }
  const others = (Array.isArray(saved.others) ? saved.others : []).slice(0, MAX_SCREENS - 1).map(normalizeLock);
  const at = typeof saved.at === 'number' ? Math.min(others.length, Math.max(0, Math.floor(saved.at))) : 0;
  return { screens: [...others.slice(0, at), loadLock(), ...others.slice(at)], at };
}

export function saveScreens(screens: LockConfig[], at: number) {
  saveLock(screens[at]);
  LauncherKit?.setSetting(SLOTS_KEY, JSON.stringify({ at, others: screens.filter((_, i) => i !== at) }));
}

/** The same choice on every saved screen: how notifications show, the darker night. */
export function saveForAll(patch: Partial<LockConfig>) {
  const { screens, at } = loadScreens();
  saveScreens(screens.map((s) => ({ ...s, ...patch })), at);
}

/** Puts the screen at this place in use. */
export function chooseScreen(index: number) {
  const { screens, at } = loadScreens();
  if (index !== at && screens[index]) saveScreens(screens, index);
}

/** A new screen, a copy of the one in use, put in use after the others. */
export function addScreen() {
  const { screens } = loadScreens();
  if (screens.length < MAX_SCREENS) saveScreens([...screens, loadLock()], screens.length);
}

export function removeScreen(index: number) {
  const { screens, at } = loadScreens();
  if (screens.length < 2 || !screens[index]) return;
  const left = screens.filter((_, i) => i !== index);
  saveScreens(left, Math.min(left.length - 1, index < at ? at - 1 : at));
}

/** The phone keeps one lock screen photo: a newly chosen one replaces it on every saved screen that shows a photo. */
export function sharePhoto(photo: string) {
  const { screens, at } = loadScreens();
  saveScreens(screens.map((s) => (s.photo ? { ...s, photo, cutout: '' } : s)), at);
}

/** The one photo's cut-out, for every saved screen that shows it. */
export function shareCutout(cutout: string) {
  const { screens, at } = loadScreens();
  saveScreens(screens.map((s) => (s.photo ? { ...s, cutout } : s)), at);
}

export const isLockOn = () => LauncherKit?.getSetting(ON_KEY) === 'on';
export const setLockOn = (on: boolean) => setKept(ON_KEY, on ? 'on' : 'off');

/** Touch and hold on the lock screen asks the home screen to open the editor once the phone is unlocked. */
const REQUEST_KEY = 'openLockEditor';
export const askForEditor = () => LauncherKit?.setSetting(REQUEST_KEY, String(Date.now()));
/** Whether there is a request from the last two minutes. */
export const editorPending = () => Date.now() - Number(LauncherKit?.getSetting(REQUEST_KEY) || 0) < 2 * 60 * 1000;
/** The lock screen says when it is up: both screens run in the same app. The editor must wait until it has gone. */
let lockScreens = 0;
export function lockScreenShown() {
  lockScreens += 1;
  return () => void (lockScreens -= 1);
}
export const editorAsked = () => lockScreens === 0 && editorPending();
export const editorOpened = () => LauncherKit?.setSetting(REQUEST_KEY, '0');
