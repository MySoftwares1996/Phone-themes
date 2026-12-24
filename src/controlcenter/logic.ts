/** What the Control Center's screens work out from what the phone says. No native calls here. */

/** The kinds the Android side sorts into, which rules can use. */
export const RULE_CATEGORIES = ['banking', 'payments', 'office', 'personal', 'shopping', 'travel', 'social', 'other'] as const;
/** Every kind shown: the finer ones are worked out here from the app and the words. */
export const CATEGORIES = [
  'security', 'otp', 'banking', 'upi', 'payments', 'bills', 'office', 'communication', 'personal', 'shopping', 'travel',
  'social', 'entertainment', 'other',
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_NAMES: Record<Category, string> = {
  security: 'Security',
  otp: 'OTP',
  banking: 'Banking',
  upi: 'UPI',
  payments: 'Payments',
  bills: 'Bills',
  office: 'Office',
  communication: 'Calls',
  personal: 'Personal',
  shopping: 'Shopping',
  travel: 'Travel',
  social: 'Social',
  entertainment: 'Entertainment',
  other: 'Other',
};

export const PRIORITY_LEVELS = ['critical', 'high', 'normal', 'low'] as const;
export type Priority = (typeof PRIORITY_LEVELS)[number];
export const PRIORITY_LABELS: Record<Priority, string> = { critical: 'Critical', high: 'High', normal: 'Normal', low: 'Low' };

export type HistoryItem = {
  id: number;
  packageName: string;
  appName: string;
  title: string;
  text: string;
  category: Category;
  kind: string;
  postedAt: number;
  viewed: boolean;
  pinned: boolean;
  important: boolean;
  archived: boolean;
  priority?: Priority;
};

/** What the person corrected by hand, by history entry. */
export type Override = { category?: Category; priority?: Priority };
export type Overrides = Record<string, Override>;

const UPI_APPS = ['com.phonepe.app', 'com.google.android.apps.nbu.paisa.user', 'net.one97.paytm', 'in.org.npci.upiapp'];
const CALL_APPS = ['com.google.android.dialer', 'com.android.dialer', 'com.android.server.telecom', 'com.android.incallui'];
const PLAY_APPS = [
  'com.google.android.youtube', 'com.netflix.mediaclient', 'com.spotify.music', 'in.startv.hotstar', 'com.jio.media.ondemand',
  'com.amazon.avod.thirdpartyclient', 'com.sonyliv', 'com.gaana', 'com.google.android.apps.youtube.music',
];
const SECURITY = /new (sign[- ]?in|log[- ]?in|device)|password (was |has been )?(changed|reset)|suspicious|unauthori[sz]ed|fraud|security alert|account (has been )?(locked|blocked)/i;

export function categoryOf(n: HistoryItem): Category {
  const words = `${n.title}\n${n.text}`;
  if (SECURITY.test(words)) return 'security';
  if (n.kind === 'otp') return 'otp';
  if (n.kind === 'bill') return 'bills';
  if (UPI_APPS.includes(n.packageName) || /\bUPI\b/.test(words)) return 'upi';
  if (PLAY_APPS.includes(n.packageName)) return 'entertainment';
  if (n.kind === 'missed_call' || CALL_APPS.includes(n.packageName)) return 'communication';
  return n.category;
}

function priorityOf(n: HistoryItem, category: Category): Priority {
  if (category === 'security') return 'critical';
  if (n.important || category === 'otp' || category === 'bills') return 'high';
  if (category === 'shopping' || category === 'social' || category === 'entertainment') return 'low';
  return 'normal';
}

/** Each entry with the kind and priority shown for it: the person's correction, else what its words say. */
export function decorate(items: HistoryItem[], overrides: Overrides): HistoryItem[] {
  return items.map((n) => {
    const own = overrides[n.id];
    const category = own?.category ?? categoryOf(n);
    const priority = own?.priority ?? priorityOf(n, category);
    return { ...n, category, priority, important: n.important || priority === 'critical' || own?.priority === 'high' };
  });
}

export function readOverrides(saved: unknown): Overrides {
  return saved && typeof saved === 'object' && !Array.isArray(saved) ? (saved as Overrides) : {};
}

/** Keeps the newest corrections only, as many as history can show. */
export function setOverride(all: Overrides, id: number, patch: Override): Overrides {
  const next: Overrides = { ...all, [id]: { ...all[id], ...patch } };
  const newest = Object.keys(next).sort((a, b) => Number(b) - Number(a)).slice(0, 500);
  return Object.fromEntries(newest.map((key) => [key, next[key]]));
}

/** Apps with the newest entry first, each with its entries in order. */
export function groupByApp(items: HistoryItem[]): { packageName: string; appName: string; items: HistoryItem[] }[] {
  const groups = new Map<string, { packageName: string; appName: string; items: HistoryItem[] }>();
  for (const n of items) {
    const g = groups.get(n.packageName) ?? { packageName: n.packageName, appName: n.appName, items: [] };
    g.items.push(n);
    groups.set(n.packageName, g);
  }
  const newest = (g: { items: HistoryItem[] }) => Math.max(...g.items.map((n) => n.postedAt));
  return [...groups.values()].sort((a, b) => newest(b) - newest(a));
}

/** Counts from what is saved: today, the last 7 and 30 days, by app, by kind, and each of the last 7 days. */
export function statistics(items: HistoryItem[], now: number) {
  const today = startOfDay(now);
  const daysAgo = (n: HistoryItem) => Math.round((today - startOfDay(n.postedAt)) / 86_400_000);
  const month = items.filter((n) => daysAgo(n) < 30);
  const week = month.filter((n) => daysAgo(n) < 7);
  const count = (keys: string[]) => {
    const totals = new Map<string, number>();
    keys.forEach((k) => totals.set(k, (totals.get(k) ?? 0) + 1));
    return [...totals].sort((a, b) => b[1] - a[1]);
  };
  return {
    today: week.filter((n) => daysAgo(n) === 0).length,
    week: week.length,
    month: month.length,
    important: month.filter((n) => n.important).length,
    byApp: count(month.map((n) => n.appName)).slice(0, 5),
    byCategory: count(month.map((n) => n.category)) as [Category, number][],
    byDay: Array.from({ length: 7 }, (_, i) => ({ at: today - (6 - i) * 86_400_000 + 43_200_000, count: week.filter((n) => daysAgo(n) === 6 - i).length })),
  };
}

export type Rule = {
  id: number;
  name: string;
  on: boolean;
  /** Conditions: empty is not checked. */
  packageName: string;
  appName: string;
  keyword: string;
  category: Category | '';
  /** What it does, to this app's own copy and alerts only. */
  setCategory: Category | '';
  important: boolean;
  pin: boolean;
  archive: boolean;
  alert: boolean;
};

export const REPEATS = ['none', 'daily', 'weekly', 'monthly'] as const;
export const PRIORITIES = ['low', 'normal', 'high'] as const;

export type Reminder = {
  id: number;
  title: string;
  note: string;
  priority: (typeof PRIORITIES)[number];
  /** The first time asked for; a repeating reminder is counted from here. */
  startAt: number;
  repeat: (typeof REPEATS)[number];
  /** When it rings next; null once a one-time reminder has rung. */
  dueAt: number | null;
  done: boolean;
};

/** Tiles that switch something here. */
export const SWITCH_TILES = ['torch', 'ringer', 'dnd', 'rotation'] as const;
/** Tiles that open the phone's own page: a normal app may not switch these. */
export const PAGE_TILES = {
  wifi: 'Wi-Fi', bluetooth: 'Bluetooth', mobileData: 'Mobile data', hotspot: 'Hotspot', airplane: 'Aeroplane mode',
  location: 'Location', nfc: 'NFC', batterySaver: 'Battery saver', darkMode: 'Dark mode', sound: 'Sound', display: 'Display',
  battery: 'Battery use', storage: 'Storage', apps: 'Apps', permissions: 'Privacy', accessibility: 'Accessibility',
  security: 'Security', date: 'Date and time', about: 'About phone',
} as const;
export type PageTile = keyof typeof PAGE_TILES;
export type TileId = (typeof SWITCH_TILES)[number] | PageTile;
export const TILE_NAMES: Record<TileId, string> = { torch: 'Torch', ringer: 'Ring mode', dnd: 'Do not disturb', rotation: 'Auto rotate', ...PAGE_TILES };
export const ALL_TILES = Object.keys(TILE_NAMES) as TileId[];

export function searchTiles(query: string): TileId[] {
  const q = query.trim().toLowerCase();
  return q ? ALL_TILES.filter((t) => TILE_NAMES[t].toLowerCase().includes(q)) : ALL_TILES;
}

export const BLOCKS = ['battery', 'switches', 'brightness', 'sound', 'shortcuts', 'storage'] as const;
export type Block = (typeof BLOCKS)[number];
export const BLOCK_NAMES: Record<Block, string> = {
  battery: 'Battery and network',
  switches: 'Quick switches',
  brightness: 'Screen',
  sound: 'Volume',
  shortcuts: 'Phone settings',
  storage: 'Storage',
};

/** Days of history to keep; 0 keeps everything. */
export const KEEP_DAYS = [7, 30, 90, 0] as const;

export type CcSettings = {
  /** Notification history: off until the user turns it on. */
  record: boolean;
  retentionDays: number;
  /** Apps whose notifications are never saved. */
  excluded: string[];
  order: Block[];
  hidden: Block[];
  /** The tiles shown, in order. */
  tiles: TileId[];
};

export function readCcSettings(saved: unknown): CcSettings {
  const s = (saved && typeof saved === 'object' ? saved : {}) as Partial<Record<keyof CcSettings, unknown>>;
  const blocks = (v: unknown) => (Array.isArray(v) ? v.filter((b): b is Block => (BLOCKS as readonly unknown[]).includes(b)) : []);
  return {
    tiles: Array.isArray(s.tiles) ? [...new Set(s.tiles.filter((t): t is TileId => (ALL_TILES as unknown[]).includes(t)))] : [...SWITCH_TILES],
    record: s.record === true,
    retentionDays: (KEEP_DAYS as readonly unknown[]).includes(s.retentionDays) ? (s.retentionDays as number) : 30,
    excluded: Array.isArray(s.excluded) ? s.excluded.filter((p): p is string => typeof p === 'string') : [],
    // A block added by a later version shows up at the end.
    order: [...new Set([...blocks(s.order), ...BLOCKS])],
    hidden: blocks(s.hidden),
  };
}

export const VIEWS = ['all', 'unread', 'pinned', 'important', 'archived'] as const;
export type View = (typeof VIEWS)[number];

export type Filter = { view: View; category: Category | ''; priority?: Priority | ''; today: boolean; query: string };

export const startOfDay = (now: number) => new Date(now).setHours(0, 0, 0, 0);

export function filterHistory(items: HistoryItem[], f: Filter, now: number): HistoryItem[] {
  const query = f.query.trim().toLowerCase();
  const from = f.today ? startOfDay(now) : 0;
  return items.filter((n) => {
    const inView =
      f.view === 'all' ? !n.archived
      : f.view === 'unread' ? !n.archived && !n.viewed
      : f.view === 'pinned' ? n.pinned
      : f.view === 'important' ? !n.archived && n.important
      : n.archived;
    return (
      inView &&
      (!f.category || n.category === f.category) &&
      (!f.priority || n.priority === f.priority) &&
      n.postedAt >= from &&
      (!query || [n.title, n.text, n.appName].some((t) => t.toLowerCase().includes(query)))
    );
  });
}

export function historyStats(items: HistoryItem[], now: number) {
  const start = startOfDay(now);
  const shown = items.filter((n) => !n.archived);
  return {
    today: shown.filter((n) => n.postedAt >= start).length,
    unread: shown.filter((n) => !n.viewed).length,
    important: shown.filter((n) => n.important && !n.viewed).length,
  };
}

export const ruleHasCondition = (r: Rule) => !!(r.packageName || r.keyword.trim() || r.category);
export const ruleHasAction = (r: Rule) => !!(r.setCategory || r.important || r.pin || r.archive || r.alert);

/** The time `days` days from today at the hour and minute asked. */
export function reminderTime(now: number, days: number, hour: number, minute: number): number {
  const d = new Date(now);
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d.getTime();
}

/** How many days after today a time falls (0 today, 1 tomorrow), across clock changes too. */
export const daysFromToday = (at: number, now: number) => Math.round((startOfDay(at) - startOfDay(now)) / 86_400_000);

/** A one-time reminder needs a time still to come; a repeating one finds its own next time. */
export const canSaveReminder = (title: string, at: number, repeat: Reminder['repeat'], now: number) =>
  title.trim().length > 0 && (repeat !== 'none' || at > now);

export function whenText(at: number, now: number): string {
  const d = new Date(at);
  const time = `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'am' : 'pm'}`;
  const days = daysFromToday(at, now);
  if (days === 0) return `Today ${time}`;
  if (days === 1) return `Tomorrow ${time}`;
  if (days === -1) return `Yesterday ${time}`;
  const month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()];
  return `${d.getDate()} ${month} ${time}`;
}

export const gigabytes = (bytes: number) => `${(bytes / 1e9).toFixed(bytes < 1e10 ? 1 : 0)} GB`;

export const TIMEOUTS = [15_000, 30_000, 60_000, 120_000, 300_000, 600_000] as const;
export const timeoutName = (ms: number) => (ms < 60_000 ? `${ms / 1000} s` : `${ms / 60_000} min`);
