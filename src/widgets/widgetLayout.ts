import { useCallback, useState } from 'react';

import { LauncherKit } from '../../modules/launcher-kit';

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
export type PlacedWidget = {
  id: string;
  type: WidgetType;
  size: WidgetSize;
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
    description: 'The apps you used most recently.',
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
    return list.filter((w) => WIDGET_INFO[w.type]?.sizes.includes(w.size));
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
    resize: (id: string, size: WidgetSize) => save((prev) => prev.map((w) => (w.id === id ? { ...w, size } : w))),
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
export function heightFactor(type: WidgetType, size: WidgetSize, auto = true): number {
  if (!auto || size === 'large') return 1;
  if (size === 'small') return type === 'battery' ? 0.72 : type === 'weather' || type === 'calendar' ? 0.85 : 1;
  return type === 'music' ? 0.7 : 1;
}

/** The height share of a row: the tallest widget in it (widgets side by side match). */
export function rowFactor(row: Row, auto = true): number {
  return row.kind === 'pair'
    ? Math.max(...row.items.map((w) => heightFactor(w.type, w.size, auto)))
    : heightFactor(row.item.type, row.item.size, auto);
}

const AUTO_KEY = 'widgetAutoHeight';

/** The "Auto height" switch of the widgets page (on unless turned off), saved on the phone. */
export function useAutoHeight() {
  const [auto, setAuto] = useState(() => {
    try {
      return LauncherKit?.getSetting(AUTO_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const set = useCallback((on: boolean) => {
    setAuto(on);
    LauncherKit?.setSetting(AUTO_KEY, on ? '1' : '0');
  }, []);
  return [auto, set] as const;
}

/** Height of the rows in "small widget" units, plus the gaps between rows. */
export function measure(rows: Row[], auto = true) {
  let units = 0;
  let innerGaps = 0;
  for (const r of rows) {
    if (r.kind === 'full' && r.item.size === 'large') {
      units += 2;
      innerGaps += 1;
    } else {
      units += rowFactor(r, auto);
    }
  }
  return { units, gaps: Math.max(0, rows.length - 1) + innerGaps };
}

export const GAP = 12;
export const MIN_UNIT = 84;
export const MAX_UNIT = 240;

/** Side of a small widget that fits `rows` into width × height. */
export function unitFor(rows: Row[], width: number, height: number, auto = true) {
  const { units, gaps } = measure(rows, auto);
  const byWidth = (width - GAP) / 2;
  const byHeight = units ? (height - gaps * GAP) / units : MAX_UNIT;
  return Math.min(byWidth, byHeight, MAX_UNIT);
}

/** The corner radius every widget shares (hosted Android widgets too). */
export const widgetRadius = (height: number) => Math.min(26, height * 0.19);
