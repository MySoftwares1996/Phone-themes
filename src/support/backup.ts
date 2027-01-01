import { LauncherKit } from '../../modules/launcher-kit';
import { setKept } from '../settings/kept';
import { isPhoto, readTurns } from '../wallpaper/turns';
import { closeEmptyPages, DEFAULT_LAYOUT, holdsWriting, pageCount, pageOf, type PlacedWidget } from '../widgets/widgetLayout';

/**
 * "Save and restore": what a person typed, picked or set, as one text they keep. Caches, error records and anything
 * tied to this one install (widgets from other apps, chosen photos) stay out of it.
 */

type Shape = 'object' | 'list' | 'word' | 'mode';
/** Every setting that is saved, and what its text must hold. */
const KEYS: Record<string, Shape> = {
  homeWidgets: 'list',
  launcherSettings: 'object',
  lockStyle: 'object',
  lockSlots: 'object',
  lockScreenOn: 'word',
  chargingAnimationOn: 'word',
  statusBar: 'word',
  barLook: 'object',
  pillHidden: 'list',
  groupMoves: 'object',
  groupConfig: 'object',
  mutedApps: 'list',
  recentApps: 'list',
  openCounts: 'object',
  weightLog: 'list',
  worldCities: 'list',
  appRests: 'object',
  emergencyCard: 'object',
  themeMode: 'mode',
  ncLook: 'object',
  topSwipe: 'word',
  chargeReminder: 'word',
  recentsLocked: 'list',
  fastScreen: 'word',
  oneHandPull: 'word',
  stackRight: 'word',
  liveWeather: 'word',
  moneyHide: 'word',
};
const NOTE = /^note:[\w-]+$/;

/** `left`: parts that were damaged when saving. They are not in the file, and restoring leaves them as they are. */
export type Backup = { app: 'phone-themes'; version: 1; savedAt: string; data: Record<string, string>; left?: string[] };

/** What a person calls each part, for saying which one is damaged. */
const NAMES: Record<string, string> = {
  homeWidgets: 'widgets',
  launcherSettings: 'home screen settings',
  lockStyle: 'lock screen look',
  lockSlots: 'saved lock screens',
  lockScreenOn: 'lock screen switch',
  chargingAnimationOn: 'charging animation switch',
  statusBar: 'status bar switch',
  barLook: 'status bar look',
  pillHidden: 'apps in the pill',
  groupMoves: 'app groups',
  groupConfig: 'app groups',
  mutedApps: 'blocked notification apps',
  recentApps: 'recent apps',
  openCounts: 'recent apps',
  weightLog: 'weight log',
  worldCities: 'world clock cities',
  appRests: 'resting apps',
  emergencyCard: 'emergency card',
  themeMode: 'light or dark choice',
  ncLook: 'notification look',
  topSwipe: 'top swipe switch',
  chargeReminder: 'charge reminder switch',
  recentsLocked: 'recent apps',
  fastScreen: 'screen speed switch',
  oneHandPull: 'one-hand pull switch',
  stackRight: 'widget stack switch',
  liveWeather: 'live weather switch',
  moneyHide: 'money card switch',
};
export const partNames = (keys: string[]) => [...new Set(keys.map((k) => NAMES[k] ?? 'a note'))].join(', ');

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

/** Photos that take turns with other wallpapers are files of this phone as well. */
function withoutTurnPhotos<T extends object>(o: T): T {
  const { several } = o as { several?: unknown };
  if (several === undefined) return o;
  const turns = readTurns(several);
  return { ...o, several: { ...turns, ids: turns.ids.filter((id) => !isPhoto(id)) } };
}

/** The other saved lock screens with their photo's address replaced. */
function withPhoto(slots: string, photo: string): string {
  const saved = json<{ others?: object[] }>(slots, {});
  return JSON.stringify({ ...saved, others: (Array.isArray(saved.others) ? saved.others : []).map((o) => ({ ...withoutTurnPhotos(o), photo })) });
}

export function makeBackup(now: Date): Backup {
  const data: Record<string, string> = {};
  const left: string[] = [];
  // Only what can be read back goes in, so that a file that says "Saved" can always be restored.
  const keep = (key: string) => {
    const value = read(key);
    if (!value) return;
    if (sound(key, value)) data[key] = value;
    else left.push(key);
  };
  Object.keys(KEYS).forEach(keep);
  const layout = layoutOf(data.homeWidgets);
  for (const w of layout.flatMap((x) => [x, ...(x.stack ?? [])])) {
    const note = `note:${w.id}`;
    keep(note);
    if (w.type === 'photos' && data[note]) data[note] = JSON.stringify({ ...readTurns(json(data[note], {})), ids: [] });
  }
  // Another app's widget is known to Android by a number that only means something on this install.
  if (data.homeWidgets) data.homeWidgets = JSON.stringify(closeEmptyPages(layout.filter((w) => w.type !== 'android')));
  // A chosen photo is a file of the launcher's own: its address is no use anywhere else. That the lock screen
  // shows "my photo" is kept, for the phone that still has one.
  if (data.launcherSettings) data.launcherSettings = JSON.stringify({ ...withoutTurnPhotos(json<object>(data.launcherSettings, {})), photo: '' });
  if (data.lockStyle) data.lockStyle = JSON.stringify({ ...withoutTurnPhotos(json<object>(data.lockStyle, {})), photo: '' });
  if (data.lockSlots) data.lockSlots = withPhoto(data.lockSlots, '');
  return { app: 'phone-themes', version: 1, savedAt: now.toISOString(), data, ...(left.length ? { left } : {}) };
}

function holds(shape: Shape, text: string) {
  if (shape === 'word') return text === 'on' || text === 'off';
  if (shape === 'mode') return ['light', 'dark', 'auto'].includes(text);
  const value = json<unknown>(text, undefined);
  if (shape === 'list') return Array.isArray(value);
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

const isWidget = (w: PlacedWidget) => typeof w?.id === 'string' && typeof w?.type === 'string';

/** Whether a setting's text is as this app writes it. */
function sound(key: string, value: string) {
  if (NOTE.test(key)) {
    const note = json<unknown>(value, undefined);
    return typeof note === 'string' || (!!note && typeof note === 'object');
  }
  if (!Object.prototype.hasOwnProperty.call(KEYS, key) || !holds(KEYS[key], value)) return false;
  return key !== 'homeWidgets' || json<PlacedWidget[]>(value, []).every(isWidget);
}

/** The text of a saved file, checked from end to end; null when anything in it is not as this app writes it. */
export function readBackup(text: string): Backup | null {
  const file = json<Partial<Backup> | null>(text, null);
  if (!file || file.app !== 'phone-themes' || file.version !== 1 || typeof file.savedAt !== 'string') return null;
  const { data, left } = file;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  if (left !== undefined && !(Array.isArray(left) && left.every((k) => typeof k === 'string'))) return null;
  if (!Object.entries(data).every(([key, value]) => typeof value === 'string' && sound(key, value))) return null;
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
    ...(data.emergencyCard ? ['an emergency card'] : []),
  ].join(', ');
}

const otherApps = (list: PlacedWidget[]) => list.filter((w) => w.type === 'android');
export const hasOtherAppWidgets = () => otherApps(layoutOf(read('homeWidgets'))).length > 0;

/**
 * Puts a checked file's contents in place of what is on the phone. What the file does not hold stays as it is: a
 * file without an emergency card or a weight log says nothing about them. The app must be restarted afterwards.
 */
export function applyBackup({ data, left = [] }: Backup) {
  const skip = new Set(left);
  const now = layoutOf(read('homeWidgets'));
  const saved = data.homeWidgets ? layoutOf(data.homeWidgets) : DEFAULT_LAYOUT;
  const restored = new Set(saved.map((w) => w.id));
  // What only this phone has stays: other apps' widgets, widgets with writing the file never saw, and the chosen
  // photos.
  const mine = now.filter((w) => w.type === 'android' || (!restored.has(w.id) && holdsWriting(w.id)));
  // They go to home screens of their own, after the restored ones: added to a full one they would not fit.
  const after = pageCount(saved);
  const moved = closeEmptyPages(mine).map((w) => ({ ...w, page: after + pageOf(w) }));
  const layout = data.homeWidgets || mine.length ? JSON.stringify(closeEmptyPages([...saved, ...moved])) : '';
  for (const key of Object.keys(KEYS)) {
    if (skip.has(key)) continue;
    if (key === 'homeWidgets') write(key, layout);
    else if (!data[key]) continue;
    else if (key === 'lockSlots') write(key, withPhoto(data[key]!, json<{ photo?: string }>(read('lockStyle'), {}).photo ?? ''));
    else if (key === 'launcherSettings' || key === 'lockStyle') {
      const photo = json<{ photo?: string }>(read(key), {}).photo ?? '';
      // A lock screen saved without its background (an earlier save) showed a photo.
      const next: Record<string, unknown> = { ...(key === 'lockStyle' ? { wallpaper: 'photo' } : {}), ...json<object>(data[key], {}), photo };
      if (next.wallpaper === 'photo' && !photo) delete next.wallpaper;
      write(key, JSON.stringify(next));
    } else write(key, data[key]);
  }
  const photos = new Set(saved.flatMap((w) => [w, ...(w.stack ?? [])]).filter((w) => w.type === 'photos').map((w) => `note:${w.id}`));
  for (const key of Object.keys(data)) {
    if (!NOTE.test(key)) continue;
    // Those that this phone still has are shown again.
    write(key, photos.has(key) ? JSON.stringify({ ...json<object>(data[key], {}), ids: readTurns(json(read(key), {})).ids }) : data[key]);
  }
  // "Undo theme" remembers the look from before the restore: it no longer belongs to anything.
  write('beforeTheme', '');
}

const LAST = 'lastSaved';
export const lastSaved = () => read(LAST);
export const markSaved = (savedAt: string) => setKept(LAST, savedAt);
