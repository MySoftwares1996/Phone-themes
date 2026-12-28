import { LauncherKit } from '../../modules/launcher-kit';
import { noted } from '../support/errorLog';

/** Everything about the theme's lock screen the user can change (Settings › Lock screen › Customize). */

export type ClockFont = 'bold' | 'thin' | 'light' | 'stretch' | 'mono' | 'serif' | 'glass';
export type ClockColor = 'white' | 'peach' | 'sky' | 'mint' | 'rose' | 'gold' | 'lilac' | 'sunset' | 'rainbow';
export type InfoLine = 'weather' | 'event' | 'date';
export type LockWidget = 'weather' | 'battery' | 'buds' | 'event' | 'world' | 'unread' | 'date' | 'note' | 'highlow' | 'week' | 'year' | 'storage' | 'sound' | 'network' | 'steps';
export type LockButton = 'torch' | 'camera' | 'timer' | 'calculator' | 'lens' | 'recorder' | 'none';
export type NoteStyle = 'count' | 'stack' | 'list';
export type NotePrivacy = 'hide' | 'show' | 'none';
export type ClockStyle = 'tallGlass' | 'tall' | 'compact' | 'rounded' | 'serif' | 'outline' | 'neon' | 'duo' | 'digital' | 'side';
export type ClockWeight = 'thin' | 'light' | 'regular' | 'bold' | 'heavy';
export type ClockPlace = 'top' | 'middle' | 'lower';
export type DatePlace = 'above' | 'below' | 'hidden';
/** Where the widget row sits. */
export type WidgetPlace = 'top' | 'bottom';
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
  /** The music card with a big cover and controls of its own row. */
  bigMedia: boolean;
  /** How tall the clock is, CLOCK_MIN to CLOCK_MAX. */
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
  /** 'same' (the home screen's colours), 'shuffle' (another one each hour), one of WALLPAPERS, or 'photo' (the chosen picture). */
  wallpaper: string;
  /** The launcher's own copy of the chosen picture, or ''. */
  photo: string;
  /** The photo's person or thing, cut out to sit before the clock, or ''. */
  cutout: string;
  /** The front wave sits before the clock's foot. Not for a photo of one's own. */
  depth: boolean;
  /** The waves slide slowly; still on Battery saver. Not for a photo of one's own. */
  live: boolean;
  /** Whether the summary card names the next event and the note's words; anyone holding the phone can read them. */
  names: boolean;
  /** 4 since the card at the foot is off unless added; 5 since the rounded glass clock is the one to begin with. */
  version: number;
};

export const MAX_WIDGETS = 5;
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

export const DEFAULT_LOCK: LockConfig = {
  style: 'rounded',
  font: 'stretch',
  color: 'lilac',
  finish: 'contrast',
  clarity: 0.3,
  bigMedia: true,
  clockSize: 120,
  weight: 'light',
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
  wallpaper: 'ripples',
  photo: '',
  cutout: '',
  depth: true,
  live: true,
  names: false,
  version: 5,
};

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
  const size = typeof s.clockSize === 'number' ? s.clockSize : s.size === 'tall' ? 136 : DEFAULT_LOCK.clockSize;
  // A clock style that is gone (Classic, Stacked and the others): Tall glass, with its own font and size.
  const gone = !!s.style && !STYLE_IDS.includes(s.style);
  const made: LockConfig = {
    style: pick(s.style, STYLE_IDS, DEFAULT_LOCK.style),
    font: pick(s.font, FONT_IDS, DEFAULT_LOCK.font),
    color: pick(s.color, COLOR_IDS, DEFAULT_LOCK.color),
    finish: pick(s.finish, ['contrast', 'texture'] as const, DEFAULT_LOCK.finish),
    clarity: typeof s.clarity === 'number' ? Math.min(1, Math.max(0, s.clarity)) : DEFAULT_LOCK.clarity,
    bigMedia: bool(s.bigMedia, DEFAULT_LOCK.bigMedia),
    clockSize: Math.round(Math.min(CLOCK_MAX, Math.max(CLOCK_MIN, size))),
    weight: pick(s.weight, WEIGHT_IDS, DEFAULT_LOCK.weight),
    position: pick(s.position, ['top', 'middle', 'lower'] as const, DEFAULT_LOCK.position),
    date: pick(s.date, ['above', 'below', 'hidden'] as const, DEFAULT_LOCK.date),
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
      // "Same as home" was the only default before the wave wallpaper; chosen again afterwards, it stays.
      s.wallpaper === 'same' && (s.version ?? 0) >= 2
        ? 'same'
        : s.wallpaper === 'photo' || s.wallpaper === 'shuffle' || WALLPAPERS.some((w) => w.id === s.wallpaper)
          ? s.wallpaper!
          : DEFAULT_LOCK.wallpaper,
    photo: typeof s.photo === 'string' ? s.photo : DEFAULT_LOCK.photo,
    cutout: typeof s.cutout === 'string' ? s.cutout : DEFAULT_LOCK.cutout,
    depth: bool(s.depth, DEFAULT_LOCK.depth),
    live: bool(s.live, DEFAULT_LOCK.live),
    names: bool(s.names, DEFAULT_LOCK.names),
    version: 5,
  };
  // The rounded glass clock was asked for as the one to begin with: saves from before take it once.
  if (saved && (s.version ?? 0) < 5) Object.assign(made, { style: 'rounded', color: 'lilac', clarity: DEFAULT_LOCK.clarity, clockSize: DEFAULT_LOCK.clockSize });
  if (!gone) return made;
  const { font, weight, clockSize, leadingZero } = DEFAULT_LOCK;
  return { ...made, font, weight, clockSize, leadingZero };
}

export type SceneKind = 'aurora' | 'bloom' | 'horizon' | 'peaks' | 'ripples' | 'dunes';
/** A scene's colours: the sky, the soft lights, the far and near ground, and a rim of light. */
export type ScenePalette = {
  sky: readonly [string, string];
  glow: readonly [string, string, string];
  far: readonly [string, string];
  near: readonly [string, string];
  rim: string;
};

/** The backgrounds besides "Same as home" and a picture of one's own: scenes drawn by the app, each with a front layer that
 * passes over the clock for the depth effect. */
export const WALLPAPERS: { id: string; name: string; colors: readonly [string, string, ...string[]]; scene: SceneKind; palette: ScenePalette }[] = [
  {
    id: 'ripples',
    name: 'Ripples',
    colors: ['#16324F', '#3F7CB5', '#0B1B2E'],
    scene: 'ripples',
    palette: { sky: ['#0E2740', '#3F7CB5'], glow: ['#9CD6F5', '#4F9BD6', '#1E5C9A'], far: ['#7FC3E8', '#3E7FB4'], near: ['#102A46', '#0A1B30'], rim: '#CFEFFF' },
  },
  {
    id: 'aurora',
    name: 'Aurora',
    colors: ['#08201C', '#14625A', '#5AC8A8'],
    scene: 'aurora',
    palette: { sky: ['#061A1D', '#0F4F52'], glow: ['#5CF2B8', '#2FBFA0', '#3A86D8'], far: ['#0B3A38', '#082A2B'], near: ['#04140F', '#020A08'], rim: '#8FFFD6' },
  },
  {
    id: 'aurora-violet',
    name: 'Northern violet',
    colors: ['#1B1033', '#4A3A8C', '#9B8CE6'],
    scene: 'aurora',
    palette: { sky: ['#120B2B', '#3B2F7A'], glow: ['#B79CFF', '#6F7BFF', '#FF8BD0'], far: ['#27194F', '#1A1038'], near: ['#0B0620', '#05030F'], rim: '#D9CCFF' },
  },
  {
    id: 'bloom',
    name: 'Bloom',
    colors: ['#35245E', '#C46A7E', '#1F1640'],
    scene: 'bloom',
    palette: { sky: ['#2A1B52', '#A25A8E'], glow: ['#FF8FB1', '#8F7BFF', '#FFB36B'], far: ['#FFFFFF', '#FFFFFF'], near: ['#FFFFFF', '#FFFFFF'], rim: '#FFFFFF' },
  },
  {
    id: 'bloom-citrus',
    name: 'Citrus bloom',
    colors: ['#3B2410', '#E08A3C', '#5A2A14'],
    scene: 'bloom',
    palette: { sky: ['#4A1D12', '#D9783A'], glow: ['#FFD36B', '#FF6F4D', '#FF4F8B'], far: ['#FFFFFF', '#FFFFFF'], near: ['#FFFFFF', '#FFFFFF'], rim: '#FFFFFF' },
  },
  {
    id: 'horizon',
    name: 'Horizon',
    colors: ['#050816', '#10163A', '#2A6FB0'],
    scene: 'horizon',
    palette: { sky: ['#03050F', '#0F2349'], glow: ['#6FB8FF', '#3A7BD5', '#A5E1FF'], far: ['#16407A', '#0A2347'], near: ['#05080F', '#020409'], rim: '#9FD8FF' },
  },
  {
    id: 'horizon-nova',
    name: 'Nova',
    colors: ['#14061F', '#4A1A5E', '#E0508C'],
    scene: 'horizon',
    palette: { sky: ['#0E0418', '#3B1550'], glow: ['#FF6FB5', '#B05CFF', '#FFA06B'], far: ['#7A2A8A', '#3B1450'], near: ['#08030F', '#040208'], rim: '#FFB3DA' },
  },
  {
    id: 'peaks-dusk',
    name: 'Dusk peaks',
    colors: ['#2B1040', '#8E3A6B', '#F08A5D'],
    scene: 'peaks',
    palette: { sky: ['#2B1548', '#E0805C'], glow: ['#FFC48A', '#FF8F6B', '#C75D9A'], far: ['#8A4A8E', '#5A2E73'], near: ['#2A1646', '#14092A'], rim: '#FFE3C2' },
  },
  {
    id: 'peaks-alpine',
    name: 'Alpine',
    colors: ['#16324F', '#3F7CB5', '#9CCBF0'],
    scene: 'peaks',
    palette: { sky: ['#17314F', '#8FC1E8'], glow: ['#FFFFFF', '#CDE8FF', '#7FB5E6'], far: ['#6C9CC8', '#3D6C9B'], near: ['#1B3A5C', '#0E2138'], rim: '#FFFFFF' },
  },
  {
    id: 'dunes',
    name: 'Dunes',
    colors: ['#5B4638', '#C9AB8B', '#3A2C24'],
    scene: 'dunes',
    palette: { sky: ['#4A3426', '#D9AE86'], glow: ['#FFE6C2', '#F2B98A', '#C9805A'], far: ['#E8C7A2', '#BE8F68'], near: ['#6B472F', '#3D281A'], rim: '#FFF0DC' },
  },
];

/** The scene of the picture-less "Same as home" background: ripples in the colours of the home screen. */
export function scenePalette(id: string, colors: readonly string[]): ScenePalette {
  const found = WALLPAPERS.find((w) => w.id === id);
  if (found) return found.palette;
  const last = colors[colors.length - 1];
  const mid = colors[Math.floor(colors.length / 2)];
  return { sky: [colors[0], mid], glow: [last, mid, colors[0]], far: [last, mid], near: [colors[0], colors[0]], rim: last };
}

export function sceneKind(id: string): SceneKind {
  return WALLPAPERS.find((w) => w.id === id)?.scene ?? 'ripples';
}

/** Whether these settings draw waves (never over a photo of one's own). */
export function hasWaves(config: Pick<LockConfig, 'wallpaper' | 'depth' | 'live'>): boolean {
  return config.wallpaper !== 'photo' && (config.depth || config.live);
}

/** The styles, each with the fine-tuning it brings (colours, widgets, notifications and buttons stay). */
export const STYLES: { id: ClockStyle; label: string; hint: string; icon: string; preset: Partial<LockConfig> }[] = [
  {
    id: 'tallGlass',
    label: 'Tall glass',
    hint: 'Very tall see-through digits',
    icon: 'water-outline',
    preset: { font: 'stretch', weight: 'light', clockSize: 150, position: 'top', date: 'above', leadingZero: false },
  },
  {
    id: 'tall',
    label: 'Tall solid',
    hint: 'Very tall digits',
    icon: 'resize',
    preset: { font: 'stretch', weight: 'light', clockSize: 150, position: 'top', date: 'above', leadingZero: false },
  },
  {
    id: 'compact',
    label: 'Small on top',
    hint: 'The time beside the date, wallpaper clear',
    icon: 'contract',
    preset: { position: 'top', date: 'above', leadingZero: false },
  },
  {
    id: 'rounded',
    label: 'Rounded',
    hint: 'Big round digits',
    icon: 'ellipse-outline',
    preset: { clockSize: 120, position: 'top', date: 'above', leadingZero: false },
  },
  {
    id: 'serif',
    label: 'Serif',
    hint: 'Classic book digits',
    icon: 'book-outline',
    preset: { clockSize: 130, position: 'top', date: 'above', leadingZero: false },
  },
  {
    id: 'outline',
    label: 'Outline',
    hint: 'Only the edges drawn',
    icon: 'square-outline',
    preset: { clockSize: 130, position: 'top', date: 'above', leadingZero: false },
  },
  {
    id: 'neon',
    label: 'Neon',
    hint: 'A glowing sign',
    icon: 'bulb-outline',
    preset: { clockSize: 120, position: 'top', date: 'above', leadingZero: false },
  },
  {
    id: 'duo',
    label: 'Two colours',
    hint: 'Hours white, minutes in your colour',
    icon: 'contrast',
    preset: { clockSize: 130, position: 'top', date: 'above', leadingZero: false },
  },
  {
    id: 'digital',
    label: 'Digital',
    hint: 'Like a desk clock',
    icon: 'hardware-chip-outline',
    preset: { clockSize: 110, position: 'top', date: 'above', leadingZero: false },
  },
  {
    id: 'side',
    label: 'Side',
    hint: 'Hour over minutes, on the left',
    icon: 'reorder-two',
    preset: { clockSize: 130, position: 'top', date: 'above', leadingZero: true },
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

/** "9:04", "09:04" or "21:04", as chosen. */
export function clockText(now: Date, config: Pick<LockConfig, 'hour24' | 'leadingZero'>): string {
  const h = config.hour24 ? now.getHours() : now.getHours() % 12 || 12;
  const two = (n: number) => String(n).padStart(2, '0');
  const hh = config.leadingZero ? two(h) : String(h);
  return `${hh}:${two(now.getMinutes())}`;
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
  { id: 'lilac', label: 'Lilac', colors: ['#CFCAF7'] },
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
