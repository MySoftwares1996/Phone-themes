/** Everything about the theme's lock screen the user can change (Settings › Lock screen › Customize). */

export type ClockFont = 'bold' | 'thin' | 'light' | 'stretch' | 'mono' | 'serif' | 'glass';
export type ClockColor = 'white' | 'peach' | 'sky' | 'mint' | 'rose' | 'gold' | 'lilac' | 'sunset' | 'rainbow';
export type InfoLine = 'weather' | 'alarm' | 'event' | 'date';
export type LockWidget = 'weather' | 'battery' | 'buds' | 'event' | 'alarm' | 'world' | 'unread' | 'date';
export type LockButton = 'torch' | 'camera' | 'timer' | 'calculator' | 'dnd' | 'lens' | 'recorder' | 'none';
export type NoteStyle = 'count' | 'stack' | 'list';
export type NotePrivacy = 'hide' | 'show' | 'none';

export type LockConfig = {
  font: ClockFont;
  color: ClockColor;
  /** Tall: a bigger, narrower clock. */
  size: 'normal' | 'tall';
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
  live: boolean;
  media: boolean;
  /** Darker cards behind notifications, for busy photos. */
  shade: boolean;
  /** Always-on dimming of the wallpaper, 0 to 0.45. */
  dim: number;
  /** Darker after 8 pm and before 6 am, easier on the eyes in the dark. */
  nightDim: boolean;
  /** A filling ring for two seconds when the charger goes in. */
  chargeRing: boolean;
};

export const MAX_WIDGETS = 4;

export const DEFAULT_LOCK: LockConfig = {
  font: 'bold',
  color: 'white',
  size: 'normal',
  seconds: false,
  info: 'weather',
  widgets: ['weather', 'battery', 'event'],
  worldZone: 'Europe/London',
  left: 'torch',
  right: 'camera',
  notes: 'stack',
  privacy: 'hide',
  live: true,
  media: true,
  shade: false,
  dim: 0,
  nightDim: true,
  chargeRing: true,
};

/** Saved settings from any version, made whole (new fields get their defaults, unknown values are dropped). */
export function normalizeLock(saved: unknown): LockConfig {
  const s = (saved && typeof saved === 'object' ? saved : {}) as Partial<LockConfig>;
  const pick = <T extends string>(v: unknown, ok: readonly T[], d: T): T => (ok.includes(v as T) ? (v as T) : d);
  const widgets = Array.isArray(s.widgets)
    ? s.widgets.filter((w): w is LockWidget => WIDGET_IDS.includes(w as LockWidget)).slice(0, MAX_WIDGETS)
    : DEFAULT_LOCK.widgets;
  return {
    font: pick(s.font, FONT_IDS, DEFAULT_LOCK.font),
    color: pick(s.color, COLOR_IDS, DEFAULT_LOCK.color),
    size: pick(s.size, ['normal', 'tall'] as const, DEFAULT_LOCK.size),
    seconds: typeof s.seconds === 'boolean' ? s.seconds : DEFAULT_LOCK.seconds,
    info: pick(s.info, ['weather', 'alarm', 'event', 'date'] as const, DEFAULT_LOCK.info),
    widgets: Array.from(new Set(widgets)),
    worldZone: typeof s.worldZone === 'string' && s.worldZone ? s.worldZone : DEFAULT_LOCK.worldZone,
    left: pick(s.left, BUTTON_IDS, DEFAULT_LOCK.left),
    right: pick(s.right, BUTTON_IDS, DEFAULT_LOCK.right),
    notes: pick(s.notes, ['count', 'stack', 'list'] as const, DEFAULT_LOCK.notes),
    privacy: pick(s.privacy, ['hide', 'show', 'none'] as const, DEFAULT_LOCK.privacy),
    live: typeof s.live === 'boolean' ? s.live : DEFAULT_LOCK.live,
    media: typeof s.media === 'boolean' ? s.media : DEFAULT_LOCK.media,
    shade: typeof s.shade === 'boolean' ? s.shade : DEFAULT_LOCK.shade,
    dim: typeof s.dim === 'number' ? Math.min(0.45, Math.max(0, s.dim)) : DEFAULT_LOCK.dim,
    nightDim: typeof s.nightDim === 'boolean' ? s.nightDim : DEFAULT_LOCK.nightDim,
    chargeRing: typeof s.chargeRing === 'boolean' ? s.chargeRing : DEFAULT_LOCK.chargeRing,
  };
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
  { id: 'alarm', label: 'Next alarm' },
  { id: 'world', label: 'World clock' },
  { id: 'unread', label: 'Unread' },
  { id: 'date', label: 'Date' },
];
const WIDGET_IDS = WIDGETS.map((w) => w.id);

export const INFO_LINES: { id: InfoLine; label: string }[] = [
  { id: 'weather', label: 'Date + weather' },
  { id: 'alarm', label: 'Date + next alarm' },
  { id: 'event', label: 'Date + next event' },
  { id: 'date', label: 'Date only' },
];

export const BUTTONS: { id: LockButton; label: string; icon: string }[] = [
  { id: 'torch', label: 'Torch', icon: 'flashlight' },
  { id: 'camera', label: 'Camera', icon: 'camera' },
  { id: 'timer', label: 'Timer', icon: 'timer-outline' },
  { id: 'calculator', label: 'Calculator', icon: 'calculator' },
  { id: 'dnd', label: 'Do Not Disturb', icon: 'moon' },
  { id: 'lens', label: 'Lens / QR', icon: 'scan' },
  { id: 'recorder', label: 'Recorder', icon: 'mic' },
  { id: 'none', label: 'None', icon: 'close' },
];
const BUTTON_IDS = BUTTONS.map((b) => b.id);
