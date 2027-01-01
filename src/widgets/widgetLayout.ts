import { useCallback, useState } from 'react';

import { LauncherKit } from '../../modules/launcher-kit';

export type WidgetType =
  | 'clock'
  | 'weather'
  | 'calendar'
  | 'music'
  | 'photos'
  | 'battery'
  | 'suggested'
  | 'notes'
  | 'weight'
  | 'app'
  | 'worldclock'
  | 'favourites'
  | 'calls'
  | 'countdown'
  | 'steps'
  | 'shortcuts'
  | 'money'
  | 'android';
export type WidgetSize = 'small' | 'medium' | 'large';
/** Height chosen by hand, on top of the width (Half or Full): shorter, 1.5 times, or twice as tall. Unset is Normal. */
export type HeightStep = 'short' | 'tall' | 'double';
export type PlacedWidget = {
  id: string;
  type: WidgetType;
  size: WidgetSize;
  /** A height set by hand (Settings of the widget); unset means as tall as what is in it. */
  step?: HeightStep;
  /** Which home screen it is on, counted from 0; unset means the first. */
  page?: number;
  /** The app an "App" widget shows (package name). */
  app?: string;
  /** The apps of a row of app icons (package names). */
  apps?: string[];
  /** A widget from another app: its id with Android, which widget it is, and its name. */
  hostId?: number;
  provider?: string;
  label?: string;
  /** Another app's widget in the Clear style: how its words are kept readable; unset turns dark words light. */
  words?: 'panel' | 'app';
  /** More widgets in the same place: a swipe up or down turns to them. */
  stack?: PlacedWidget[];
};

export const WIDGET_INFO: Record<
  WidgetType,
  {
    name: string;
    description: string;
    icon: string;
    color: string;
    sizes: WidgetSize[];
  }
> = {
  clock: {
    name: 'Clock',
    description: 'The time and date at a glance.',
    icon: 'time',
    color: '#FF9F0A',
    sizes: ['small', 'medium'],
  },
  weather: {
    name: 'Weather',
    description: 'Local temperature and conditions.',
    icon: 'partly-sunny',
    color: '#0A84FF',
    sizes: ['small', 'medium'],
  },
  calendar: {
    name: 'Calendar',
    description: 'Today and your next event.',
    icon: 'calendar',
    color: '#FF453A',
    sizes: ['small', 'medium'],
  },
  music: {
    name: 'Music',
    description: "What's playing, with controls.",
    icon: 'musical-notes',
    color: '#FF375F',
    sizes: ['small', 'medium'],
  },
  photos: {
    name: 'Photos',
    description: 'Your own photos, one after the other.',
    icon: 'images',
    color: '#00A79D',
    sizes: ['small', 'medium', 'large'],
  },
  battery: {
    name: 'Battery',
    description: "Your phone's charge.",
    icon: 'battery-half',
    color: '#30D158',
    sizes: ['small', 'medium'],
  },
  suggested: {
    name: 'Suggested apps',
    description: 'The apps you opened last from the home screen.',
    icon: 'apps',
    color: '#5E5CE6',
    sizes: ['small', 'medium', 'large'],
  },
  notes: {
    name: 'Notes',
    description: 'A quick note or list. Tap to write.',
    icon: 'document-text',
    color: '#FFB800',
    sizes: ['small', 'medium', 'large'],
  },
  weight: {
    name: 'Weight tracker',
    description: 'Log your weight and see the change.',
    icon: 'barbell',
    color: '#32ADE6',
    sizes: ['small', 'medium'],
  },
  app: {
    name: 'App',
    description: 'Pick any installed app: its icon, its latest notification, one tap to open.',
    icon: 'grid',
    color: '#FF6B35',
    sizes: ['small', 'medium'],
  },
  worldclock: {
    name: 'World clock',
    description: 'The time in other cities.',
    icon: 'globe',
    color: '#64D2FF',
    sizes: ['small', 'medium'],
  },
  favourites: {
    name: 'Favourites',
    description: 'Your starred contacts: tap to call.',
    icon: 'star',
    color: '#FFD60A',
    sizes: ['small', 'medium'],
  },
  calls: {
    name: 'Recent calls',
    description: 'Missed and recent calls, tap to call back.',
    icon: 'call',
    color: '#34C759',
    sizes: ['medium', 'large'],
  },
  countdown: {
    name: 'Countdown',
    description: 'Days to a birthday, a trip or salary day.',
    icon: 'hourglass',
    color: '#BF5AF2',
    sizes: ['small', 'medium'],
  },
  steps: {
    name: 'Steps',
    description: "Today's steps and how close you are to your goal.",
    icon: 'footsteps',
    color: '#30D158',
    sizes: ['small', 'medium'],
  },
  money: {
    name: 'Money',
    description: 'What you spent this month, from your bank messages.',
    icon: 'wallet',
    color: '#30D158',
    sizes: ['small', 'medium'],
  },
  shortcuts: {
    name: 'App icons',
    description: 'Apps you added to the home screen.',
    icon: 'apps',
    color: '#8E8E93',
    sizes: ['medium'],
  },
  android: {
    name: 'App widget',
    description: 'A widget from one of your apps, drawn by the app itself.',
    icon: 'apps',
    color: '#8E8E93',
    sizes: ['small', 'medium', 'large'],
  },
};

/** The launcher's own widgets, for the gallery (widgets from other apps are listed separately; app icons are added by
 * holding an app). */
export const WIDGET_TYPES = (Object.keys(WIDGET_INFO) as WidgetType[]).filter((t) => t !== 'android' && t !== 'shortcuts');

/** How tall each height step is, as a share of a small widget's square. */
const STEP_FACTOR: Record<HeightStep, number> = { short: 0.6, tall: 1.5, double: 2 };

/** The height steps that look right for a widget (a clock or a battery ring has no use for twice the height). */
export function stepsFor(type: WidgetType): HeightStep[] {
  // A row of icons is as tall as an icon and its name.
  if (type === 'shortcuts') return [];
  return type === 'clock' || type === 'battery' || type === 'steps' || type === 'weight' || type === 'worldclock' || type === 'money'
    ? ['short', 'tall']
    : ['short', 'tall', 'double'];
}

/** What a widget looks like: Half or Full wide (a Large widget is Full and Double), and its height. */
export type Look = { width: 'half' | 'full'; height: 'short' | 'normal' | 'tall' | 'double' };

export function lookOf(w: { size: WidgetSize; step?: HeightStep }): Look {
  return {
    width: w.size === 'small' ? 'half' : 'full',
    height: w.size === 'large' ? 'double' : (w.step ?? 'normal'),
  };
}

/** The size and height step for a look; null when this widget can't be that. */
export function shapeFor(type: WidgetType, look: Look): { size: WidgetSize; step?: HeightStep } | null {
  const info = WIDGET_INFO[type];
  const size: WidgetSize = look.width === 'half' ? 'small' : 'medium';
  // A Half-wide widget has no room for its text at 0.6 of a square: Short is for Full-wide ones.
  if (look.height === 'short' && look.width === 'half') return null;
  if (look.height !== 'normal' && !stepsFor(type).includes(look.height)) {
    // A Large widget is a Full one at twice the height.
    return look.width === 'full' && look.height === 'double' && info.sizes.includes('large') ? { size: 'large' } : null;
  }
  const step = look.height === 'normal' ? undefined : look.height;
  if (info.sizes.includes(size)) return { size, ...(step ? { step } : {}) };
  // No Half version (Recent calls): not possible.
  return null;
}

export const DEFAULT_LAYOUT: PlacedWidget[] = [
  { id: 'w1', type: 'weather', size: 'small' },
  { id: 'w2', type: 'calendar', size: 'small' },
  { id: 'w3', type: 'music', size: 'medium' },
  { id: 'w4', type: 'battery', size: 'small' },
  { id: 'w5', type: 'suggested', size: 'small' },
];

/** The most home screens there can be. */
export const MAX_PAGES = 5;

export const pageOf = (w: PlacedWidget) => w.page ?? 0;

/** The widgets of one home screen, in order. */
export const onPage = (list: PlacedWidget[], page: number) => list.filter((w) => pageOf(w) === page);

/** How many home screens the widgets fill (at least one). */
export const pageCount = (list: PlacedWidget[]) => Math.max(0, ...list.map(pageOf)) + 1;

/** Widget `id` moved to position `at` among the widgets of home screen `page` (past the end: last). */
export function placeWidget(list: PlacedWidget[], id: string, page: number, at: number): PlacedWidget[] {
  const w = list.find((x) => x.id === id);
  if (!w) return list;
  const others = list.filter((x) => x !== w);
  const before = onPage(others, page)[Math.max(0, at)];
  others.splice(before ? others.indexOf(before) : others.length, 0, { ...w, page });
  return others;
}

/** Home screens left empty are closed up, so there is never a blank one between two others. */
export function closeEmptyPages(list: PlacedWidget[]): PlacedWidget[] {
  const used = [...new Set(list.map(pageOf))].sort((a, b) => a - b);
  if (used.every((p, i) => p === i)) return list;
  return list.map((w) => ({ ...w, page: used.indexOf(pageOf(w)) }));
}

/** A whole home screen moved to another place among them. */
export function movePage(list: PlacedWidget[], from: number, to: number): PlacedWidget[] {
  const count = pageCount(list);
  if (from === to || to < 0 || to >= count || from < 0 || from >= count) return list;
  const order = Array.from({ length: count }, (_, i) => i);
  order.splice(to, 0, ...order.splice(from, 1));
  return order.flatMap((old, page) => onPage(list, old).map((w) => ({ ...w, page })));
}

/** Asked of the home screen from elsewhere (an app's menu). */
export type WidgetRequest =
  | { kind: 'pin'; packageName: string }
  | { kind: 'unpin'; id: string; packageName: string }
  | { kind: 'edit' }
  /** The list of widgets, opened from Settings. */
  | { kind: 'gallery' }
  /** Another app's widget, already allowed by Android, to be put on a home screen. */
  | { kind: 'hosted'; hostId: number; provider: string; label: string; size: WidgetSize };
const requestListeners = new Set<(r: WidgetRequest) => void>();
export function onWidgetRequest(listener: (r: WidgetRequest) => void) {
  requestListeners.add(listener);
  return () => void requestListeners.delete(listener);
}
export const requestWidgets = (r: WidgetRequest) => requestListeners.forEach((l) => l(r));

/**
 * An app's icon put on the home screen: into the first row of icons with room, else a new row on the first screen
 * that has room for one. Null when no screen has.
 */
export function addIcon(
  list: PlacedWidget[],
  packageName: string,
  fits: (screen: PlacedWidget[]) => boolean,
  installed: (packageName: string) => boolean = () => true,
): { list: PlacedWidget[]; page: number; already?: boolean } | null {
  const rows = list.filter((w) => w.type === 'shortcuts');
  const there = rows.find((w) => w.apps?.includes(packageName));
  if (there) return { list, page: pageOf(there), already: true };
  // Apps uninstalled since do not keep their place. A work app's may only be switched off, so it stays.
  const kept = (w: PlacedWidget) => (w.apps ?? []).filter((p) => p.includes('@') || installed(p));
  const open = rows.find((w) => kept(w).length < ICONS_IN_ROW);
  if (open) {
    return { list: list.map((w) => (w === open ? { ...w, apps: [...kept(w), packageName] } : w)), page: pageOf(open) };
  }
  for (let page = 0; page < Math.min(MAX_PAGES, pageCount(list) + 1); page++) {
    const row: PlacedWidget = { id: `w${Date.now().toString(36)}${list.length}`, type: 'shortcuts', size: 'medium', page, apps: [packageName] };
    if (fits([...onPage(list, page), row])) return { list: [...list, row], page };
  }
  return null;
}

/** An icon taken off its row; a row left empty goes, and so does a screen left empty. */
export function removeIcon(list: PlacedWidget[], id: string, packageName: string): PlacedWidget[] {
  const next = list.map((w) => (w.id === id ? { ...w, apps: (w.apps ?? []).filter((p) => p !== packageName) } : w));
  return closeEmptyPages(next.filter((w) => w.type !== 'shortcuts' || !!w.apps?.length));
}

const KEY = 'homeWidgets';

/** Whether the widget holds something the person typed or picked (a note, a countdown, photos), which removing it deletes. */
export function holdsWriting(id: string): boolean {
  try {
    const raw = LauncherKit?.getSetting(`note:${id}`);
    if (!raw) return false;
    const saved = JSON.parse(raw) as string | { title?: string; date?: string; ids?: string[] };
    return typeof saved === 'string' ? !!saved.trim() : !!(saved.title?.trim() || saved.date || saved.ids?.length);
  } catch {
    return false;
  }
}

/** Each Focus can have a home screen of its own (Settings → Focus); `''` is the usual one. */
const keyOf = (of: string) => (of ? `${KEY}:${of}` : KEY);
const LAYOUTS = ['', 'work', 'driving', 'sleep', 'personal'];

/** A home screen of its own begins as the usual one is now. What was made of it before is there again. */
export function beginOwnHome(of: string) {
  if (!LauncherKit?.getSetting(keyOf(of))) LauncherKit?.setSetting(keyOf(of), LauncherKit.getSetting(KEY) || JSON.stringify(DEFAULT_LAYOUT));
}

/** Whether another home screen shows the same widget: its note, or its number with Android, is still needed then. */
function elsewhere(of: string, same: (w: PlacedWidget) => boolean) {
  return LAYOUTS.some((l) => {
    if (l === of) return false;
    try {
      return (JSON.parse(LauncherKit?.getSetting(keyOf(l)) || '[]') as PlacedWidget[]).some((w) => same(w) || !!w.stack?.some(same));
    } catch {
      return false;
    }
  });
}

function load(of: string): PlacedWidget[] {
  try {
    const raw = LauncherKit?.getSetting(keyOf(of));
    if (!raw) return DEFAULT_LAYOUT;
    const list = JSON.parse(raw) as PlacedWidget[];
    return list
      .filter((w) => WIDGET_INFO[w?.type]?.sizes.includes(w.size))
      .map((w) => (w.step && !stepsFor(w.type).includes(w.step) ? { ...w, step: undefined } : w));
  } catch {
    return DEFAULT_LAYOUT;
  }
}

/** The widgets on the widgets page, in order, saved on the phone. `of`: the home screen of that Focus. */
export function useWidgetLayout(of = '') {
  const [widgets, setWidgets] = useState(() => load(of));
  const save = useCallback((update: (prev: PlacedWidget[]) => PlacedWidget[]) => {
    setWidgets((prev) => {
      const next = update(prev);
      LauncherKit?.setSetting(keyOf(of), JSON.stringify(next));
      return next;
    });
  }, [of]);

  /** For good: what was written in it goes, and another app's widget gives its id back to Android. */
  const forget = useCallback((w: PlacedWidget) => {
    for (const one of [w, ...(w.stack ?? [])]) if (!elsewhere(of, (x) => x.id === one.id)) LauncherKit?.setSetting(`note:${one.id}`, '');
    if (w.hostId != null && !elsewhere(of, (x) => x.hostId === w.hostId)) LauncherKit?.removeHostedWidget(w.hostId);
  }, [of]);

  return {
    widgets,
    forget,
    /** Puts a widget just removed back where it was. */
    restore: (w: PlacedWidget, at: number) =>
      save((prev) => (prev.some((x) => x.id === w.id) ? prev : [...prev.slice(0, at), { ...w, page: Math.min(pageOf(w), pageCount(prev)) }, ...prev.slice(at)])),
    add: (type: WidgetType, size: WidgetSize, app?: string, page = 0) =>
      save((prev) => [...prev, { id: `w${Date.now().toString(36)}`, type, size, page, ...(app ? { app } : {}) }]),
    /** A widget from another app that Android has allowed (its id from addHostedWidgetAsync). */
    addHosted: (hostId: number, provider: string, label: string, size: WidgetSize, page = 0) =>
      save((prev) => [...prev, { id: `w${Date.now().toString(36)}`, type: 'android', size, page, hostId, provider, label }]),
    /** Off the screen only: `forget` it once it can no longer be undone. */
    remove: (id: string) => save((prev) => prev.filter((w) => w.id !== id)),
    setWords: (id: string, words: PlacedWidget['words']) => save((prev) => prev.map((w) => (w.id === id ? { ...w, words } : w))),
    resize: (id: string, size: WidgetSize, step?: HeightStep) =>
      save((prev) => prev.map((w) => (w.id === id ? { ...w, size, step } : w))),
    /** Put widget `id` at position `at` of home screen `page` (drag and drop). */
    place: (id: string, page: number, at: number) => save((prev) => placeWidget(prev, id, page, at)),
    /** One place earlier or later on its own home screen. */
    move: (id: string, by: -1 | 1) =>
      save((prev) => {
        const w = prev.find((x) => x.id === id);
        if (!w) return prev;
        const list = onPage(prev, pageOf(w));
        const to = list.indexOf(w) + by;
        return to < 0 || to >= list.length ? prev : placeWidget(prev, id, pageOf(w), to);
      }),
    closeEmptyPages: () => save(closeEmptyPages),
    change: save,
  };
}

type Row = { kind: 'pair'; items: PlacedWidget[] } | { kind: 'full'; item: PlacedWidget };

/** iOS-style flow: small widgets sit two to a row; medium and large take a whole row. */
export function toRows(widgets: PlacedWidget[]): Row[] {
  const rows: Row[] = [];
  for (const w of widgets) {
    const last = rows[rows.length - 1];
    if (w.size === 'small') {
      if (last?.kind === 'pair' && last.items.length === 1) last.items.push(w);
      else rows.push({ kind: 'pair', items: [w] });
    } else {
      rows.push({ kind: 'full', item: w });
    }
  }
  return rows;
}

/**
 * How tall a widget needs to be, as a share of the square it used to get: a row is only as tall as what is in it
 * (the battery rings and the music player don't need a whole square). Large widgets keep their full height.
 */
export function heightFactor(type: WidgetType, size: WidgetSize, step?: HeightStep): number {
  // A Large widget is twice as tall; a height chosen by hand stands as chosen.
  if (size === 'large') return 2;
  if (step) return STEP_FACTOR[step];
  if (size === 'small') return type === 'battery' ? 0.72 : type === 'weather' || type === 'calendar' ? 0.85 : 1;
  return type === 'music' ? 0.7 : 1;
}

/** The height share of a row: the tallest widget in it (widgets side by side match). */
export function rowFactor(row: Row): number {
  return row.kind === 'pair'
    ? Math.max(...row.items.map((w) => heightFactor(w.type, w.size, w.step)))
    : heightFactor(row.item.type, row.item.size, row.item.step);
}

/** Height of the rows in "small widget" units, plus the gaps between rows. */
export function measure(rows: Row[]) {
  let units = 0;
  let innerGaps = 0;
  for (const r of rows) {
    const f = rowFactor(r);
    units += f;
    // A row twice as tall as a square has the gap between its two squares inside it.
    if (f >= 2) innerGaps += 1;
  }
  return { units, gaps: Math.max(0, rows.length - 1) + innerGaps };
}

export const GAP = 12;
export const MIN_UNIT = 84;
const MAX_UNIT = 240;

/** Height of a row that is one line: an icon, a few words and at most one button. */
export const LINE_HEIGHT = 60;

/**
 * Whether a row is drawn as one line across the page instead of a card: a widget that only asks for a permission,
 * or a battery alone in its row (half the width would stay empty). A battery height chosen by hand is kept.
 */
export function isLineRow(row: Row, asking: ReadonlySet<string>): boolean {
  if (row.kind === 'full') return asking.has(row.item.id);
  const [only, second] = row.items;
  return !second && only.type === 'battery' && !only.step;
}

/** Height of a row of app icons, names and all. */
export const ICON_ROW = 92;
export const ICONS_IN_ROW = 4;
export const isIconRow = (row: Row) => row.kind === 'full' && row.item.type === 'shortcuts';

/** Side of a small widget that fits `rows` into width × height, `lines` of them drawn as one line. */
export function unitFor(rows: Row[], width: number, height: number, lines: Row[] = []) {
  const fixed = rows.filter((r) => isIconRow(r) || lines.includes(r));
  const { units, gaps } = measure(rows.filter((r) => !fixed.includes(r)));
  // Each line or row of icons takes its own height and one gap (the last gap only with other rows next to it).
  const taken = fixed.reduce((sum, r) => sum + (isIconRow(r) ? ICON_ROW : LINE_HEIGHT) + GAP, 0) - (units ? 0 : GAP);
  // Rows of a set height only, and already too many of them: no room.
  if (!units && taken > height && rows.some(isIconRow)) return 0;
  const byWidth = (width - GAP) / 2;
  const byHeight = units ? (height - gaps * GAP - taken) / units : MAX_UNIT;
  return Math.min(byWidth, byHeight, MAX_UNIT);
}

/** The corner radius every widget shares (hosted Android widgets too). */
export const widgetRadius = (height: number) => Math.min(32, height * 0.23);
