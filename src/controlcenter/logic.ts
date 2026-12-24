/** What the Control Center's screens work out from what the phone says. No native calls here. */

export const CATEGORIES = ['banking', 'payments', 'office', 'personal', 'shopping', 'travel', 'social', 'other'] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_NAMES: Record<Category, string> = {
  banking: 'Banking',
  payments: 'Payments',
  office: 'Office',
  personal: 'Personal',
  shopping: 'Shopping',
  travel: 'Travel',
  social: 'Social',
  other: 'Other',
};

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
};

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
};

export function readCcSettings(saved: unknown): CcSettings {
  const s = (saved && typeof saved === 'object' ? saved : {}) as Partial<Record<keyof CcSettings, unknown>>;
  const blocks = (v: unknown) => (Array.isArray(v) ? v.filter((b): b is Block => (BLOCKS as readonly unknown[]).includes(b)) : []);
  return {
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

export type Filter = { view: View; category: Category | ''; today: boolean; query: string };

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
