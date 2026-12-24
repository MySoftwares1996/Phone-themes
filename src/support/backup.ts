import { LauncherKit } from '../../modules/launcher-kit';
import { closeEmptyPages, DEFAULT_LAYOUT, type PlacedWidget } from '../widgets/widgetLayout';

/**
 * "Save and restore": what a person typed, picked or set, as one text they keep. Caches, error records and anything
 * tied to this one install (widgets from other apps, chosen photos) stay out of it.
 */

type Shape = 'object' | 'list' | 'word';
/** Every setting that is saved, and what its text must hold. */
const KEYS: Record<string, Shape> = {
  homeWidgets: 'list',
  launcherSettings: 'object',
  lockStyle: 'object',
  lockScreenOn: 'word',
  chargingAnimationOn: 'word',
  groupMoves: 'object',
  groupConfig: 'object',
  recentApps: 'list',
  openCounts: 'object',
  weightLog: 'list',
  worldCities: 'list',
  appRests: 'object',
  emergencyCard: 'object',
};
const NOTE = /^note:[\w-]+$/;

export type Backup = { app: 'phone-themes'; version: 1; savedAt: string; data: Record<string, string> };

const read = (key: string) => LauncherKit?.getSetting(key) || '';
const write = (key: string, value: string) => LauncherKit?.setSetting(key, value);

function json<T>(text: string | undefined, fallback: T): T {
  try {
    return text ? (JSON.parse(text) as T) : fallback;
  } catch {
    return fallback;
  }
}

const layoutOf = (text: string | undefined) => json<PlacedWidget[]>(text, DEFAULT_LAYOUT);

export function makeBackup(now: Date): Backup {
  const data: Record<string, string> = {};
  for (const key of Object.keys(KEYS)) {
    const value = read(key);
    if (value) data[key] = value;
  }
  const layout = layoutOf(read('homeWidgets'));
  for (const w of layout) {
    const note = read(`note:${w.id}`);
    if (note) data[`note:${w.id}`] = note;
  }
  // Another app's widget is known to Android by a number that only means something on this install.
  if (data.homeWidgets) data.homeWidgets = JSON.stringify(closeEmptyPages(layout.filter((w) => w.type !== 'android')));
  // A chosen photo is a file of the launcher's own: its address is no use anywhere else.
  if (data.launcherSettings) data.launcherSettings = JSON.stringify({ ...json<object>(data.launcherSettings, {}), photo: '' });
  if (data.lockStyle) {
    const lock = json<{ photo?: string; wallpaper?: string }>(data.lockStyle, {});
    if (lock.wallpaper === 'photo') delete lock.wallpaper;
    data.lockStyle = JSON.stringify({ ...lock, photo: '' });
  }
  return { app: 'phone-themes', version: 1, savedAt: now.toISOString(), data };
}

function holds(shape: Shape, text: string) {
  if (shape === 'word') return text === 'on' || text === 'off';
  const value = json<unknown>(text, undefined);
  if (shape === 'list') return Array.isArray(value);
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** The text of a saved file, checked from end to end; null when anything in it is not as this app writes it. */
export function readBackup(text: string): Backup | null {
  const file = json<Partial<Backup> | null>(text, null);
  if (!file || file.app !== 'phone-themes' || file.version !== 1 || typeof file.savedAt !== 'string') return null;
  const data = file.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  for (const [key, value] of Object.entries(data)) {
    if (typeof value !== 'string') return null;
    if (NOTE.test(key)) {
      if (json<unknown>(value, undefined) === undefined) return null;
    } else if (!Object.prototype.hasOwnProperty.call(KEYS, key) || !holds(KEYS[key], value)) return null;
  }
  if (data.homeWidgets && !json<PlacedWidget[]>(data.homeWidgets, []).every((w) => typeof w?.id === 'string' && typeof w?.type === 'string')) return null;
  return file as Backup;
}

/** "3 notes, 12 weights, 8 widgets", for the question asked before restoring. */
export function summaryOf({ data }: Backup): string {
  const written = Object.keys(data)
    .filter((k) => NOTE.test(k))
    .map((k) => json<string | { title?: string; date?: string }>(data[k], ''));
  const notes = written.filter((v) => typeof v === 'string' && v.trim()).length;
  const countdowns = written.filter((v) => typeof v === 'object' && !!(v.title || v.date)).length;
  const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  return [
    count(notes, 'note'),
    ...(countdowns ? [count(countdowns, 'countdown')] : []),
    count(json<unknown[]>(data.weightLog, []).length, 'weight'),
    count(layoutOf(data.homeWidgets).length, 'widget'),
  ].join(', ');
}

/** Puts a checked file's contents in place of what is on the phone. The app must be restarted afterwards. */
export function applyBackup({ data }: Backup) {
  const now = layoutOf(read('homeWidgets'));
  // What only this phone has stays: other apps' widgets, and the chosen photos.
  const hosted = now.filter((w) => w.type === 'android');
  const saved = data.homeWidgets ? layoutOf(data.homeWidgets) : DEFAULT_LAYOUT;
  const layout = data.homeWidgets || hosted.length ? JSON.stringify(closeEmptyPages([...saved, ...hosted])) : '';
  for (const w of now) if (!data[`note:${w.id}`]) write(`note:${w.id}`, '');
  for (const key of Object.keys(KEYS)) {
    if (key === 'homeWidgets') write(key, layout);
    else if (key === 'launcherSettings' || key === 'lockStyle') {
      // A file without them says nothing about them: they stay as they are.
      if (!data[key]) continue;
      const photo = json<{ photo?: string }>(read(key), {}).photo ?? '';
      write(key, JSON.stringify({ ...json<object>(data[key], {}), photo }));
    } else write(key, data[key] ?? '');
  }
  for (const key of Object.keys(data)) if (NOTE.test(key)) write(key, data[key]);
}

const LAST = 'lastSaved';
export const lastSaved = () => read(LAST);
export const markSaved = (savedAt: string) => write(LAST, savedAt);
