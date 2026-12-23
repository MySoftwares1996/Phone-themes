import { useCallback, useState, useSyncExternalStore } from 'react';

import { LauncherKit } from '../../modules/launcher-kit';
import { noted } from '../support/errorLog';

export type WidgetType =
  | 'clock'
  | 'weather'
  | 'calendar'
  | 'music'
  | 'battery'
  | 'suggested'
  | 'notes'
  | 'weight'
  | 'app'
  | 'worldclock'
  | 'favourites'
  | 'calls'
  | 'android';
export type WidgetSize = 'small' | 'medium' | 'large';
/** Height chosen by hand, on top of the width (Half or Full): shorter, 1.5 times, or twice as tall. Unset is Normal. */
export type HeightStep = 'short' | 'tall' | 'double';
export type PlacedWidget = {
  id: string;
  type: WidgetType;
  size: WidgetSize;
  /** A height set by hand (Settings of the widget); unset means Normal, which follows "Auto height". */
  step?: HeightStep;
  /** The app an "App" widget shows (package name). */
  app?: string;
  /** A widget from another app: its id with Android, which widget it is, and its name. */
  hostId?: number;
  provider?: string;
  label?: string;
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
  android: {
    name: 'App widget',
    description: 'A widget from one of your apps, drawn by the app itself.',
    icon: 'apps',
    color: '#8E8E93',
    sizes: ['small', 'medium', 'large'],
  },
};

/** The launcher's own widgets, for the gallery (widgets from other apps are listed separately). */
export const WIDGET_TYPES = (Object.keys(WIDGET_INFO) as WidgetType[]).filter((t) => t !== 'android');

/** How tall each height step is, as a share of a small widget's square. */
export const STEP_FACTOR: Record<HeightStep, number> = { short: 0.6, tall: 1.5, double: 2 };

/** The height steps that look right for a widget (a clock or a battery ring has no use for twice the height). */
export function stepsFor(type: WidgetType): HeightStep[] {
  return type === 'clock' || type === 'battery' || type === 'weight' || type === 'worldclock'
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

const DEFAULT: PlacedWidget[] = [
  { id: 'w1', type: 'weather', size: 'small' },
  { id: 'w2', type: 'calendar', size: 'small' },
  { id: 'w3', type: 'music', size: 'medium' },
  { id: 'w4', type: 'battery', size: 'small' },
  { id: 'w5', type: 'suggested', size: 'small' },
];

const KEY = 'homeWidgets';

function load(): PlacedWidget[] {
  try {
    const raw = LauncherKit?.getSetting(KEY);
    if (!raw) return DEFAULT;
    const list = JSON.parse(raw) as PlacedWidget[];
    return list
      .filter((w) => WIDGET_INFO[w.type]?.sizes.includes(w.size))
      .map((w) => (w.step && !stepsFor(w.type).includes(w.step) ? { ...w, step: undefined } : w));
  } catch {
    return DEFAULT;
  }
}

/** The widgets on the widgets page, in order, saved on the phone. */
export function useWidgetLayout() {
  const [widgets, setWidgets] = useState(load);
  const save = useCallback((update: (prev: PlacedWidget[]) => PlacedWidget[]) => {
    setWidgets((prev) => {
      const next = update(prev);
      LauncherKit?.setSetting(KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  return {
    widgets,
    add: (type: WidgetType, size: WidgetSize, app?: string) =>
      save((prev) => [...prev, { id: `w${Date.now().toString(36)}`, type, size, ...(app ? { app } : {}) }]),
    /** A widget from another app that Android has allowed (its id from addHostedWidgetAsync). */
    addHosted: (hostId: number, provider: string, label: string, size: WidgetSize) =>
      save((prev) => [...prev, { id: `w${Date.now().toString(36)}`, type: 'android', size, hostId, provider, label }]),
    remove: (id: string) => {
      LauncherKit?.setSetting(`note:${id}`, '');
      // A widget from another app also gives its id back to Android.
      const hosted = widgets.find((w) => w.id === id)?.hostId;
      if (hosted != null) LauncherKit?.removeHostedWidget?.(hosted);
      save((prev) => prev.filter((w) => w.id !== id));
    },
    resize: (id: string, size: WidgetSize, step?: HeightStep) =>
      save((prev) => prev.map((w) => (w.id === id ? { ...w, size, step } : w))),
    /** Put widget `id` at position `to` (drag and drop). */
    reorder: (id: string, to: number) =>
      save((prev) => {
        const from = prev.findIndex((w) => w.id === id);
        if (from < 0 || from === to) return prev;
        const next = [...prev];
        const [w] = next.splice(from, 1);
        next.splice(Math.max(0, Math.min(to, next.length)), 0, w);
        return next;
      }),
    move: (id: string, by: -1 | 1) =>
      save((prev) => {
        const i = prev.findIndex((w) => w.id === id);
        const j = i + by;
        if (i < 0 || j < 0 || j >= prev.length) return prev;
        const next = [...prev];
        [next[i], next[j]] = [next[j], next[i]];
        return next;
      }),
  };
}

export type Row = { kind: 'pair'; items: PlacedWidget[] } | { kind: 'full'; item: PlacedWidget };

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
export function heightFactor(type: WidgetType, size: WidgetSize, auto = true, step?: HeightStep): number {
  // A Large widget is twice as tall; a height chosen by hand stands as chosen.
  if (size === 'large') return 2;
  if (step) return STEP_FACTOR[step];
  if (!auto) return 1;
  if (size === 'small') return type === 'battery' ? 0.72 : type === 'weather' || type === 'calendar' ? 0.85 : 1;
  return type === 'music' ? 0.7 : 1;
}

/** The height share of a row: the tallest widget in it (widgets side by side match). */
export function rowFactor(row: Row, auto = true): number {
  return row.kind === 'pair'
    ? Math.max(...row.items.map((w) => heightFactor(w.type, w.size, auto, w.step)))
    : heightFactor(row.item.type, row.item.size, auto, row.item.step);
}

/**
 * A small saved setting that every screen sees at once (the widgets page and Settings both show it), kept on the
 * phone through LauncherKit.
 */
function sharedSetting<T>(key: string, parse: (raw: string | null | undefined) => T, write: (v: T) => string) {
  const listeners = new Set<() => void>();
  let value: T;
  try {
    value = parse(LauncherKit?.getSetting(key));
  } catch {
    value = parse(undefined);
  }
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  };
  const get = () => value;
  const set = (v: T) => {
    if (v === value) return;
    value = v;
    try {
      LauncherKit?.setSetting(key, write(v));
    } catch (e) {
      // not saved: it still applies until the app closes
      noted('Widgets')(e);
    }
    listeners.forEach((l) => l());
  };
  return function useShared() {
    const v = useSyncExternalStore(subscribe, get);
    return [v, set] as const;
  };
}

/** The "Auto height" switch of the widgets page (on unless turned off), saved on the phone. */
export const useAutoHeight = sharedSetting<boolean>(
  'widgetAutoHeight',
  (raw) => raw !== '0',
  (on) => (on ? '1' : '0'),
);

/** Height of the rows in "small widget" units, plus the gaps between rows. */
export function measure(rows: Row[], auto = true) {
  let units = 0;
  let innerGaps = 0;
  for (const r of rows) {
    const f = rowFactor(r, auto);
    units += f;
    // A row twice as tall as a square has the gap between its two squares inside it.
    if (f >= 2) innerGaps += 1;
  }
  return { units, gaps: Math.max(0, rows.length - 1) + innerGaps };
}

export const GAP = 12;
export const MIN_UNIT = 84;
export const MAX_UNIT = 240;

/** Height of a row that is one line: an icon, a few words and at most one button. */
export const LINE_HEIGHT = 60;

/**
 * Whether a row is drawn as one line across the page instead of a card: a widget that only asks for a permission,
 * or a battery alone in its row (half the width would stay empty). A battery height chosen by hand is kept.
 */
export function isLineRow(row: Row, asking: ReadonlySet<string>, auto = true): boolean {
  if (row.kind === 'full') return asking.has(row.item.id);
  const [only, second] = row.items;
  return auto && !second && only.type === 'battery' && !only.step;
}

/** Side of a small widget that fits `rows` into width × height, `lines` of them drawn as one line. */
export function unitFor(rows: Row[], width: number, height: number, auto = true, lines: Row[] = []) {
  const { units, gaps } = measure(rows.filter((r) => !lines.includes(r)), auto);
  // Each line takes its own height and one gap (the last gap is only there with other rows next to it).
  const taken = lines.length * (LINE_HEIGHT + GAP) - (units ? 0 : GAP);
  const byWidth = (width - GAP) / 2;
  const byHeight = units ? (height - gaps * GAP - taken) / units : MAX_UNIT;
  return Math.min(byWidth, byHeight, MAX_UNIT);
}

/** The corner radius every widget shares (hosted Android widgets too). */
export const widgetRadius = (height: number) => Math.min(26, height * 0.19);

export type WidgetsAlign = 'top' | 'middle' | 'bottom';

/** Where the widgets sit on their page: Top (as before), Middle or Bottom. Saved on the phone. */
export const useWidgetsAlign = sharedSetting<WidgetsAlign>(
  'widgetsAlign',
  (raw) => (raw === 'middle' || raw === 'bottom' ? raw : 'top'),
  (v) => v,
);
