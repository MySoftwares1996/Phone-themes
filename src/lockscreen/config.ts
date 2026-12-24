import { LauncherKit } from '../../modules/launcher-kit';
import { noted } from '../support/errorLog';

/** Everything about the theme's lock screen the user can change (Settings › Lock screen › Customize). */

export type ClockFont = 'bold' | 'thin' | 'light' | 'stretch' | 'mono' | 'serif' | 'glass';
export type ClockColor = 'white' | 'peach' | 'sky' | 'mint' | 'rose' | 'gold' | 'lilac' | 'sunset' | 'rainbow';
export type InfoLine = 'weather' | 'event' | 'date';
export type LockWidget = 'weather' | 'battery' | 'buds' | 'event' | 'world' | 'unread' | 'date';
export type LockButton = 'torch' | 'camera' | 'timer' | 'calculator' | 'lens' | 'recorder' | 'none';
export type NoteStyle = 'count' | 'stack' | 'list';
export type NotePrivacy = 'hide' | 'show' | 'none';
export type ClockStyle = 'classic' | 'stacked' | 'analog' | 'minimal' | 'outline' | 'neon' | 'editorial' | 'digital' | 'tallGlass' | 'tall' | 'compact';
export type ClockWeight = 'thin' | 'light' | 'regular' | 'bold' | 'heavy';
export type ClockPlace = 'top' | 'middle' | 'lower';
export type ClockAlign = 'left' | 'center' | 'right';
export type DatePlace = 'above' | 'below' | 'hidden';
export type ClockFinish = 'contrast' | 'texture';

export type LockConfig = {
  /** The whole look of the clock; picking one also sets the fine-tuning below to that look's own. */
  style: ClockStyle;
  font: ClockFont;
  color: ClockColor;
  /** Contrast is solid digits; Texture lets the wallpaper show softly through them. */
  finish: ClockFinish;
  /** How solid the Tall glass digits are, 0 (clearest) to 1. */
  clarity: number;
  /** Widgets sit at the foot of the screen, above the buttons, instead of under the clock. */
  widgetsLow: boolean;
  /** The music card with a big cover and controls of its own row. */
  bigMedia: boolean;
  /** The clock's text size (the dial's size for Analog), CLOCK_MIN to CLOCK_MAX; shrunk to fit the width. */
  clockSize: number;
  weight: ClockWeight;
  position: ClockPlace;
  align: ClockAlign;
  date: DatePlace;
  hour24: boolean;
  leadingZero: boolean;
  seconds: boolean;
  /** The line above the clock: the date, plus one more thing. */
  info: InfoLine;
  /** Up to four small widgets under the clock, in this order. */
  widgets: LockWidget[];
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
  /** 'same' (the home screen's colours), one of WALLPAPERS, or 'photo' (the chosen picture). */
  wallpaper: string;
  /** The launcher's own copy of the chosen picture, or ''. */
  photo: string;
  /** 2 since the wave wallpaper arrived: an older save with no background of its own moves to it once. */
  version: number;
};

export const MAX_WIDGETS = 4;
export const CLOCK_MIN = 40;
export const CLOCK_MAX = 210;

/** The size slider's quick picks. */
export const SIZE_PICKS: { label: string; size: number }[] = [
  { label: 'S', size: 56 },
  { label: 'M', size: 80 },
  { label: 'L', size: 104 },
  { label: 'XL', size: 136 },
  { label: 'Fill', size: CLOCK_MAX },
];

/** Pixel's lock-screen clock: hours above minutes, big, regular weight. */
export const PIXEL_LOCK_CLOCK: Partial<LockConfig> = { style: 'stacked', font: 'bold', weight: 'regular', clockSize: 150, leadingZero: true, date: 'above' };

export const DEFAULT_LOCK: LockConfig = {
  style: 'stacked',
  font: 'bold',
  color: 'white',
  finish: 'contrast',
  clarity: 0.55,
  widgetsLow: false,
  bigMedia: true,
  clockSize: 150,
  weight: 'regular',
  position: 'top',
  align: 'center',
  date: 'above',
  hour24: false,
  leadingZero: true,
  seconds: false,
  info: 'weather',
  widgets: ['weather', 'battery', 'event'],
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
  wallpaper: 'waves',
  photo: '',
  version: 2,
};

/** Saved settings from any version, made whole (new fields get their defaults, unknown values are dropped). */
export function normalizeLock(saved: unknown): LockConfig {
  const s = (saved && typeof saved === 'object' ? saved : {}) as Partial<LockConfig> & { size?: string };
  const pick = <T extends string>(v: unknown, ok: readonly T[], d: T): T => (ok.includes(v as T) ? (v as T) : d);
  const widgets = Array.isArray(s.widgets)
    ? s.widgets.filter((w): w is LockWidget => WIDGET_IDS.includes(w as LockWidget)).slice(0, MAX_WIDGETS)
    : DEFAULT_LOCK.widgets;
  const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
  // Saved before clock sizes: Normal and Tall become 104 and 136.
  const size = typeof s.clockSize === 'number' ? s.clockSize : s.size === 'tall' ? 136 : DEFAULT_LOCK.clockSize;
  return {
    style: pick(s.style, STYLE_IDS, DEFAULT_LOCK.style),
    font: pick(s.font, FONT_IDS, DEFAULT_LOCK.font),
    color: pick(s.color, COLOR_IDS, DEFAULT_LOCK.color),
    finish: pick(s.finish, ['contrast', 'texture'] as const, DEFAULT_LOCK.finish),
    clarity: typeof s.clarity === 'number' ? Math.min(1, Math.max(0, s.clarity)) : DEFAULT_LOCK.clarity,
    widgetsLow: bool(s.widgetsLow, DEFAULT_LOCK.widgetsLow),
    bigMedia: bool(s.bigMedia, DEFAULT_LOCK.bigMedia),
    clockSize: Math.round(Math.min(CLOCK_MAX, Math.max(CLOCK_MIN, size))),
    weight: pick(s.weight, WEIGHT_IDS, DEFAULT_LOCK.weight),
    position: pick(s.position, ['top', 'middle', 'lower'] as const, DEFAULT_LOCK.position),
    align: pick(s.align, ['left', 'center', 'right'] as const, DEFAULT_LOCK.align),
    date: pick(s.date, ['above', 'below', 'hidden'] as const, DEFAULT_LOCK.date),
    hour24: bool(s.hour24, DEFAULT_LOCK.hour24),
    leadingZero: bool(s.leadingZero, DEFAULT_LOCK.leadingZero),
    seconds: typeof s.seconds === 'boolean' ? s.seconds : DEFAULT_LOCK.seconds,
    info: pick(s.info, ['weather', 'event', 'date'] as const, DEFAULT_LOCK.info),
    widgets: Array.from(new Set(widgets)),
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
      // "Same as home" was the only default before the wave wallpaper; chosen again afterwards, it stays.
      s.wallpaper === 'same' && s.version === 2
        ? 'same'
        : s.wallpaper === 'photo' || WALLPAPERS.some((w) => w.id === s.wallpaper)
          ? s.wallpaper!
          : DEFAULT_LOCK.wallpaper,
    photo: typeof s.photo === 'string' ? s.photo : DEFAULT_LOCK.photo,
    version: 2,
  };
}

/** The backgrounds besides "Same as home" and a picture of one's own. */
export const WALLPAPERS: { id: string; name: string; colors: readonly [string, string, ...string[]]; image?: number }[] = [
  { id: 'waves', name: 'Waves', colors: ['#1C3A55', '#4D8FAE', '#0D2236'], image: require('../../assets/lock/waves.jpg') },
  { id: 'waves-dusk', name: 'Dusk waves', colors: ['#35245E', '#C46A7E', '#1F1640'], image: require('../../assets/lock/waves-dusk.jpg') },
  { id: 'waves-sand', name: 'Sand waves', colors: ['#5B4638', '#C9AB8B', '#3A2C24'], image: require('../../assets/lock/waves-sand.jpg') },
  { id: 'waves-red', name: 'Red waves', colors: ['#14060A', '#5A1420', '#2C0A10'], image: require('../../assets/lock/waves-red.jpg') },
  { id: 'default', name: 'Slate', colors: ['#1E2A3A', '#2E4057', '#4F6D7A'] },
  { id: 'midnight', name: 'Midnight', colors: ['#050816', '#10163A', '#2A2F6B'] },
  { id: 'ocean', name: 'Ocean', colors: ['#0B2A3A', '#14506B', '#2A8FA3'] },
  { id: 'aurora', name: 'Aurora', colors: ['#0A1F1C', '#14625A', '#5AC8A8'] },
  { id: 'sunset', name: 'Sunset', colors: ['#2B1040', '#8E3A6B', '#F08A5D'] },
  { id: 'dusk', name: 'Dusk', colors: ['#1B1033', '#4A3A8C', '#9B8CE6'] },
  { id: 'forest', name: 'Forest', colors: ['#0B1F14', '#1F4D2E', '#5E9E5A'] },
  { id: 'rose', name: 'Rose', colors: ['#2A0F1E', '#8C2F55', '#F28CA8'] },
  { id: 'sky', name: 'Sky', colors: ['#16324F', '#3F7CB5', '#9CCBF0'] },
  { id: 'sand', name: 'Sand', colors: ['#3B2F26', '#8A6F57', '#D9BE9B'] },
  { id: 'graphite', name: 'Graphite', colors: ['#0E0F12', '#23262D', '#3A3F4A'] },
  { id: 'black', name: 'Black', colors: ['#000000', '#050505', '#0C0C0C'] },
];

/** The styles, each with the fine-tuning it brings (colours, widgets, notifications and buttons stay). */
export const STYLES: { id: ClockStyle; label: string; hint: string; icon: string; preset: Partial<LockConfig> }[] = [
  {
    id: 'classic',
    label: 'Classic',
    hint: 'The clock as it was',
    icon: 'time',
    preset: { font: 'bold', weight: 'bold', clockSize: 104, position: 'top', align: 'center', date: 'above', seconds: false, leadingZero: false },
  },
  {
    id: 'stacked',
    label: 'Stacked',
    hint: 'Hours above minutes, huge',
    icon: 'reorder-two',
    preset: { font: 'bold', weight: 'heavy', clockSize: 150, position: 'top', align: 'center', date: 'above', seconds: false, leadingZero: true },
  },
  {
    id: 'analog',
    label: 'Analog',
    hint: 'A dial with hands',
    icon: 'stopwatch',
    preset: { clockSize: 104, position: 'top', align: 'center', date: 'above', seconds: false, leadingZero: false },
  },
  {
    id: 'minimal',
    label: 'Minimal',
    hint: 'Small, top-left, quiet',
    icon: 'remove',
    preset: { font: 'light', weight: 'light', clockSize: 56, position: 'top', align: 'left', date: 'above', seconds: false, leadingZero: false },
  },
  {
    id: 'outline',
    label: 'Outline',
    hint: 'Hollow digits',
    icon: 'ellipse-outline',
    preset: { font: 'bold', weight: 'bold', clockSize: 112, position: 'top', align: 'center', date: 'above', seconds: false, leadingZero: false },
  },
  {
    id: 'neon',
    label: 'Neon',
    hint: 'A glowing tube',
    icon: 'flash',
    preset: { font: 'light', weight: 'light', clockSize: 108, position: 'top', align: 'center', date: 'above', color: 'rose', seconds: false, leadingZero: false },
  },
  {
    id: 'editorial',
    label: 'Editorial',
    hint: 'Big on the left, date on the right',
    icon: 'newspaper',
    preset: { font: 'bold', weight: 'heavy', clockSize: 130, position: 'top', align: 'left', date: 'above', leadingZero: false, seconds: false },
  },
  {
    id: 'digital',
    label: 'Digital',
    hint: 'A mono display with seconds',
    icon: 'keypad',
    preset: { font: 'mono', weight: 'regular', clockSize: 84, position: 'top', align: 'center', date: 'above', seconds: true, leadingZero: true, color: 'mint' },
  },
  {
    id: 'tallGlass',
    label: 'Tall glass',
    hint: 'Very tall see-through digits',
    icon: 'water-outline',
    preset: { font: 'stretch', weight: 'light', clockSize: 150, position: 'top', align: 'center', date: 'above', seconds: false, leadingZero: false, widgetsLow: true },
  },
  {
    id: 'tall',
    label: 'Tall solid',
    hint: 'Very tall digits',
    icon: 'resize',
    preset: { font: 'stretch', weight: 'light', clockSize: 150, position: 'top', align: 'center', date: 'above', seconds: false, leadingZero: false, widgetsLow: true },
  },
  {
    id: 'compact',
    label: 'Small on top',
    hint: 'The time beside the date, wallpaper clear',
    icon: 'contract',
    preset: { position: 'top', align: 'center', date: 'above', seconds: false, leadingZero: false, widgetsLow: false },
  },
];
const STYLE_IDS = STYLES.map((s) => s.id);

export const WEIGHTS: { id: ClockWeight; label: string }[] = [
  { id: 'thin', label: 'Thin' },
  { id: 'light', label: 'Light' },
  { id: 'regular', label: 'Regular' },
  { id: 'bold', label: 'Bold' },
  { id: 'heavy', label: 'Heavy' },
];
const WEIGHT_IDS = WEIGHTS.map((w) => w.id);

/** "9:04", "09:04" or "21:04", as chosen; with seconds when asked. */
export function clockText(now: Date, config: Pick<LockConfig, 'hour24' | 'leadingZero'>, seconds = false): string {
  const h = config.hour24 ? now.getHours() : now.getHours() % 12 || 12;
  const two = (n: number) => String(n).padStart(2, '0');
  const hh = config.leadingZero ? two(h) : String(h);
  return `${hh}:${two(now.getMinutes())}${seconds ? `:${two(now.getSeconds())}` : ''}`;
}

export const FONTS: { id: ClockFont; label: string }[] = [
  { id: 'bold', label: 'Bold' },
  { id: 'thin', label: 'Thin' },
  { id: 'light', label: 'Light' },
  { id: 'stretch', label: 'Stretch' },
  { id: 'mono', label: 'Mono' },
  { id: 'serif', label: 'Serif' },
  { id: 'glass', label: 'Glass' },
];
const FONT_IDS = FONTS.map((f) => f.id);

/** A plain colour, or (sunset, rainbow) top-to-bottom colours. */
export const COLORS: { id: ClockColor; label: string; colors: string[] }[] = [
  { id: 'white', label: 'White', colors: ['#FFFFFF'] },
  { id: 'peach', label: 'Peach', colors: ['#FFD9A8'] },
  { id: 'sky', label: 'Sky', colors: ['#9CC9FF'] },
  { id: 'mint', label: 'Mint', colors: ['#B6F0C2'] },
  { id: 'rose', label: 'Rose', colors: ['#FFB3C7'] },
  { id: 'gold', label: 'Gold', colors: ['#FFE27A'] },
  { id: 'lilac', label: 'Lilac', colors: ['#D7C2FF'] },
  { id: 'sunset', label: 'Sunset', colors: ['#FFB36B', '#FF6F91', '#C86BFF'] },
  { id: 'rainbow', label: 'Rainbow', colors: ['#FF6B6B', '#FFD36B', '#7BFF8E', '#6BD9FF', '#8F7BFF', '#FF7BE5'] },
];
const COLOR_IDS = COLORS.map((c) => c.id);

export const WIDGETS: { id: LockWidget; label: string }[] = [
  { id: 'weather', label: 'Weather' },
  { id: 'battery', label: 'Battery' },
  { id: 'buds', label: 'Earbuds' },
  { id: 'event', label: 'Next event' },
  { id: 'world', label: 'World clock' },
  { id: 'unread', label: 'Unread' },
  { id: 'date', label: 'Date' },
];
const WIDGET_IDS = WIDGETS.map((w) => w.id);

export const INFO_LINES: { id: InfoLine; label: string }[] = [
  { id: 'weather', label: 'Date + weather' },
  { id: 'event', label: 'Date + next event' },
  { id: 'date', label: 'Date only' },
];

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

export const isLockOn = () => LauncherKit?.getSetting(ON_KEY) === 'on';
export const setLockOn = (on: boolean) => LauncherKit?.setSetting(ON_KEY, on ? 'on' : 'off');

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
