/** Everything about the theme's lock screen the user can change (Settings › Lock screen › Customize). */

export type ClockFont = 'bold' | 'thin' | 'light' | 'stretch' | 'mono' | 'serif' | 'glass';
export type ClockColor = 'white' | 'peach' | 'sky' | 'mint' | 'rose' | 'gold' | 'lilac' | 'sunset' | 'rainbow';
export type InfoLine = 'weather' | 'alarm' | 'event' | 'date';
export type LockWidget = 'weather' | 'battery' | 'buds' | 'event' | 'alarm' | 'world' | 'unread' | 'date';
export type LockButton = 'torch' | 'camera' | 'timer' | 'calculator' | 'dnd' | 'lens' | 'recorder' | 'none';
export type NoteStyle = 'count' | 'stack' | 'list';
export type NotePrivacy = 'hide' | 'show' | 'none';
export type ClockStyle =
  | 'classic'
  | 'stacked'
  | 'analog'
  | 'minimal'
  | 'outline'
  | 'neon'
  | 'editorial'
  | 'digital'
  | 'glass'
  | 'tint'
  | 'poster'
  | 'terminal'
  | 'dim';
/** How the widget tiles are drawn: the phone's own card colour, frosted glass, tinted by the clock colour, or no card. */
export type WidgetTiles = 'solid' | 'glass' | 'tint' | 'plain';
export type LookId = 'glass' | 'tint' | 'editorial' | 'poster' | 'terminal' | 'analog' | 'live' | 'dim';
export type ClockWeight = 'thin' | 'light' | 'regular' | 'bold' | 'heavy';
export type ClockPlace = 'top' | 'middle' | 'lower';
export type ClockAlign = 'left' | 'center' | 'right';
export type DatePlace = 'above' | 'below' | 'hidden';

export type LockConfig = {
  /** The finished design last picked in the editor ('custom' once made from scratch); details stay editable. */
  look: LookId | 'custom';
  /** The whole look of the clock; picking one also sets the fine-tuning below to that look's own. */
  style: ClockStyle;
  /** How the widget tiles under the clock are drawn. */
  tiles: WidgetTiles;
  font: ClockFont;
  color: ClockColor;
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
  /** A filling ring for two seconds when the charger goes in. */
  chargeRing: boolean;
  /** After 8 pm and on the charger: a smaller, darker clock with the charge and the next alarm under it. */
  glance: boolean;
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
  look: 'custom',
  tiles: 'solid',
  style: 'stacked',
  font: 'bold',
  color: 'white',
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
  chargeRing: true,
  glance: true,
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
    look: pick(s.look, [...LOOK_IDS, 'custom'] as const, DEFAULT_LOCK.look),
    tiles: pick(s.tiles, ['solid', 'glass', 'tint', 'plain'] as const, DEFAULT_LOCK.tiles),
    style: pick(s.style, STYLE_IDS, DEFAULT_LOCK.style),
    font: pick(s.font, FONT_IDS, DEFAULT_LOCK.font),
    color: pick(s.color, COLOR_IDS, DEFAULT_LOCK.color),
    clockSize: Math.round(Math.min(CLOCK_MAX, Math.max(CLOCK_MIN, size))),
    weight: pick(s.weight, WEIGHT_IDS, DEFAULT_LOCK.weight),
    position: pick(s.position, ['top', 'middle', 'lower'] as const, DEFAULT_LOCK.position),
    align: pick(s.align, ['left', 'center', 'right'] as const, DEFAULT_LOCK.align),
    date: pick(s.date, ['above', 'below', 'hidden'] as const, DEFAULT_LOCK.date),
    hour24: bool(s.hour24, DEFAULT_LOCK.hour24),
    leadingZero: bool(s.leadingZero, DEFAULT_LOCK.leadingZero),
    seconds: typeof s.seconds === 'boolean' ? s.seconds : DEFAULT_LOCK.seconds,
    info: pick(s.info, ['weather', 'alarm', 'event', 'date'] as const, DEFAULT_LOCK.info),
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
    chargeRing: typeof s.chargeRing === 'boolean' ? s.chargeRing : DEFAULT_LOCK.chargeRing,
    glance: typeof s.glance === 'boolean' ? s.glance : DEFAULT_LOCK.glance,
  };
}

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
    hint: 'A magazine page: serif time, one line of facts',
    icon: 'newspaper',
    preset: { font: 'serif', weight: 'regular', clockSize: 96, position: 'top', align: 'left', date: 'above', leadingZero: false, seconds: false },
  },
  {
    id: 'digital',
    label: 'Digital',
    hint: 'A mono display with seconds',
    icon: 'keypad',
    preset: { font: 'mono', weight: 'regular', clockSize: 84, position: 'top', align: 'center', date: 'above', seconds: true, leadingZero: true, color: 'mint' },
  },
  {
    id: 'glass',
    label: 'Glass',
    hint: 'See-through numerals, hours above minutes',
    icon: 'diamond-outline',
    preset: { font: 'glass', weight: 'bold', clockSize: 190, position: 'top', align: 'center', date: 'above', seconds: false, leadingZero: true },
  },
  {
    id: 'tint',
    label: 'Tinted',
    hint: 'Heavy digits, widgets tinted to match',
    icon: 'color-palette-outline',
    preset: { font: 'bold', weight: 'heavy', clockSize: 124, position: 'top', align: 'center', date: 'above', seconds: false, leadingZero: false },
  },
  {
    id: 'poster',
    label: 'Poster',
    hint: 'Giant numerals low on the left',
    icon: 'albums-outline',
    preset: { font: 'bold', weight: 'heavy', clockSize: 210, position: 'top', align: 'left', date: 'above', seconds: false, leadingZero: true },
  },
  {
    id: 'terminal',
    label: 'Terminal',
    hint: 'Monospace, facts as plain text',
    icon: 'terminal-outline',
    preset: { font: 'mono', weight: 'regular', clockSize: 76, position: 'top', align: 'left', date: 'hidden', seconds: false, leadingZero: true, color: 'mint' },
  },
  {
    id: 'dim',
    label: 'Dim',
    hint: 'Pure black, thin numerals, quiet',
    icon: 'moon-outline',
    preset: { font: 'thin', weight: 'thin', clockSize: 150, position: 'top', align: 'center', date: 'hidden', seconds: false, leadingZero: true },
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

/**
 * The finished designs of the editor: each sets the clock, colours, widgets, notifications and buttons in one tap, and
 * everything stays editable afterwards. Privacy, 24-hour time, dimming and the other comfort settings are kept.
 * `swatch` is the card's wallpaper-like gradient in the picker.
 */
export type Look = {
  id: LookId;
  label: string;
  blurb: string;
  swatch: [string, string];
  preset: Partial<LockConfig>;
};

export const LOOKS: Look[] = [
  {
    id: 'glass',
    label: 'Glass',
    blurb: 'See-through numerals; widgets as frosted glass.',
    swatch: ['#7FB4E8', '#1B2A55'],
    preset: {
      style: 'glass', font: 'glass', weight: 'bold', color: 'white', clockSize: 190, position: 'top', align: 'center', date: 'above',
      leadingZero: true, seconds: false, info: 'weather', widgets: ['weather', 'battery', 'event'], tiles: 'glass', notes: 'stack', media: true, left: 'torch', right: 'camera',
    },
  },
  {
    id: 'tint',
    label: 'Rounded tint',
    blurb: 'Heavy digits and widgets tinted from one colour.',
    swatch: ['#FFC1D6', '#7A3E8A'],
    preset: {
      style: 'tint', font: 'bold', weight: 'heavy', color: 'rose', clockSize: 124, position: 'top', align: 'center', date: 'above',
      leadingZero: false, seconds: false, info: 'date', widgets: ['weather', 'battery', 'event'], tiles: 'tint', notes: 'count', media: true, left: 'torch', right: 'camera',
    },
  },
  {
    id: 'editorial',
    label: 'Editorial',
    blurb: 'A magazine page: serif time, one line of facts.',
    swatch: ['#F5B08A', '#6C4A9C'],
    preset: {
      style: 'editorial', font: 'serif', weight: 'regular', color: 'white', clockSize: 96, position: 'top', align: 'left', date: 'above',
      leadingZero: false, seconds: false, info: 'weather', widgets: [], tiles: 'plain', notes: 'count', media: true, left: 'torch', right: 'camera',
    },
  },
  {
    id: 'poster',
    label: 'Poster',
    blurb: 'Giant numerals low on the left, widgets across the top.',
    swatch: ['#9FE5CF', '#1F6F63'],
    preset: {
      style: 'poster', font: 'bold', weight: 'heavy', color: 'mint', clockSize: 210, position: 'top', align: 'left', date: 'above',
      leadingZero: true, seconds: false, info: 'date', widgets: ['weather', 'battery', 'event'], tiles: 'glass', notes: 'count', media: false, left: 'torch', right: 'camera',
    },
  },
  {
    id: 'terminal',
    label: 'Terminal',
    blurb: 'Monospace; the facts as plain text lines.',
    swatch: ['#06150D', '#020A06'],
    preset: {
      style: 'terminal', font: 'mono', weight: 'regular', color: 'mint', clockSize: 76, position: 'top', align: 'left', date: 'hidden',
      leadingZero: true, seconds: false, info: 'date', widgets: [], tiles: 'plain', notes: 'list', media: false, left: 'torch', right: 'camera',
    },
  },
  {
    id: 'analog',
    label: 'Analog',
    blurb: 'A calm dial with a warm second hand.',
    swatch: ['#A8DCC4', '#1F5A48'],
    preset: {
      style: 'analog', font: 'bold', weight: 'regular', color: 'white', clockSize: 104, position: 'top', align: 'center', date: 'above',
      seconds: false, info: 'weather', widgets: ['weather', 'battery'], tiles: 'glass', notes: 'stack', media: true, left: 'torch', right: 'camera',
    },
  },
  {
    id: 'live',
    label: 'Live',
    blurb: 'A compact clock with room for music and live cards.',
    swatch: ['#3C6FB0', '#101636'],
    preset: {
      style: 'classic', font: 'light', weight: 'light', color: 'white', clockSize: 84, position: 'top', align: 'center', date: 'above',
      leadingZero: false, seconds: false, info: 'weather', widgets: [], tiles: 'glass', notes: 'count', media: true, left: 'torch', right: 'camera',
    },
  },
  {
    id: 'dim',
    label: 'Dim',
    blurb: 'Pure black, hairline numerals, three dots for waiting notifications.',
    swatch: ['#0B0B0D', '#000000'],
    preset: {
      style: 'dim', font: 'thin', weight: 'thin', color: 'white', clockSize: 150, position: 'top', align: 'center', date: 'hidden',
      leadingZero: true, seconds: false, info: 'date', widgets: [], tiles: 'plain', notes: 'count', media: false, left: 'torch', right: 'camera',
    },
  },
];
const LOOK_IDS = LOOKS.map((l) => l.id);

/** The lock screen with a finished look applied; the person's privacy, time format and comfort settings stay. */
export function applyLook(lock: LockConfig, look: Look): LockConfig {
  return normalizeLock({ ...lock, ...look.preset, look: look.id });
}

/** A lock screen saved by name in the editor's gallery. */
export type SavedLock = { id: string; name: string; config: LockConfig };
export const MAX_SAVED_LOCKS = 8;

/** Saved lock screens from storage, made whole (a broken entry is dropped, at most MAX_SAVED_LOCKS kept). */
export function normalizeSaved(value: unknown): SavedLock[] {
  if (!Array.isArray(value)) return [];
  const out: SavedLock[] = [];
  const seen = new Set<string>();
  for (const v of value) {
    if (!v || typeof v !== 'object') continue;
    const { id, name, config } = v as Partial<SavedLock>;
    if (typeof id !== 'string' || !id || seen.has(id) || typeof name !== 'string' || !config || typeof config !== 'object') continue;
    seen.add(id);
    out.push({ id, name: name.slice(0, 24) || 'My lock screen', config: normalizeLock(config) });
    if (out.length >= MAX_SAVED_LOCKS) break;
  }
  return out;
}
