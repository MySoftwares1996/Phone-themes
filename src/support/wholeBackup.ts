import { LauncherKit } from '../../modules/launcher-kit';
import { controlCenter } from '../controlcenter/native';
import { acceptable } from '../dialer/logic/backup';
import { hasDialer, Native as Dialer } from '../dialer/native';
import { setPref } from '../dialer/prefs';
import { Keyboard } from '../keyboard';
import { Native as Messages, hasMessages } from '../messages/native';
import { USUAL as MESSAGE_USUAL } from '../messages/store';
import { applyBackup, makeBackup, readBackup, type Backup } from './backup';

/**
 * Backup and Restore: the whole app in one file, in parts a person can bring back one by one. The settings of the
 * home screen (backup.ts) are the core; the Phone app, Messages, the keyboard, the Control Center and the photos of
 * the theme's own come beside them. What Android keeps for itself (messages, calls, contacts) is not in it.
 */

export type PartId = 'home' | 'look' | 'lock' | 'control' | 'notify' | 'bar' | 'groups' | 'phone' | 'messages' | 'keyboard' | 'health' | 'switches';

export type Part = { id: PartId; title: string; subtitle: string; tint: string; icon: string };
export const PARTS: Part[] = [
  { id: 'home', title: 'Home screen and widgets', subtitle: 'Pages, icons, widgets, dock', tint: '#5E5CE6', icon: 'apps' },
  { id: 'look', title: 'Theme and look', subtitle: 'Light or dark, glass, tint, wallpaper', tint: '#AF52DE', icon: 'color-palette' },
  { id: 'lock', title: 'Lock screen', subtitle: 'Clock style, saved lock screens', tint: '#FF3D77', icon: 'lock-closed' },
  { id: 'control', title: 'Control Center', subtitle: 'Buttons and their order', tint: '#0A84FF', icon: 'options' },
  { id: 'notify', title: 'Notification Center', subtitle: 'Look, muted apps', tint: '#F07A13', icon: 'notifications' },
  { id: 'bar', title: 'Status bar and pill', subtitle: 'Look, hidden apps in the pill', tint: '#1B9ED6', icon: 'remove' },
  { id: 'groups', title: 'App groups and resting apps', subtitle: 'Groups, names, resting times', tint: '#E8A200', icon: 'albums' },
  { id: 'phone', title: 'Phone', subtitle: 'Settings, favourites, blocked numbers', tint: '#30B352', icon: 'call' },
  { id: 'messages', title: 'Messages', subtitle: 'Settings and looks', tint: '#34C759', icon: 'chatbubble' },
  { id: 'keyboard', title: 'Keyboard', subtitle: 'Settings, your own words', tint: '#8E8E93', icon: 'keypad' },
  { id: 'health', title: 'Health and clocks', subtitle: 'Weight log, world clock, emergency card', tint: '#FF6482', icon: 'heart' },
  { id: 'switches', title: 'Other switches', subtitle: 'Top swipe, one hand, screen speed, Night', tint: '#8D7A5C', icon: 'settings' },
];

/** The settings of backup.ts, by part. Notes of widgets ("note:…") go with the home screen. */
const CORE: Record<string, PartId> = {
  homeWidgets: 'home',
  stackRight: 'home',
  launcherSettings: 'home', // split with 'look', below
  themeMode: 'look',
  liveWeather: 'look',
  lockStyle: 'lock',
  lockSlots: 'lock',
  lockScreenOn: 'lock',
  chargingAnimationOn: 'lock',
  chargeReminder: 'lock',
  ncLook: 'notify',
  mutedApps: 'notify',
  statusBar: 'bar',
  barLook: 'bar',
  pillHidden: 'bar',
  topSwipe: 'bar',
  groupMoves: 'groups',
  groupConfig: 'groups',
  appRests: 'groups',
  weightLog: 'health',
  worldCities: 'health',
  emergencyCard: 'health',
  recentApps: 'switches',
  openCounts: 'switches',
  recentsLocked: 'switches',
  fastScreen: 'switches',
  oneHandPull: 'switches',
  moneyHide: 'switches',
};
const partOfCore = (key: string): PartId => CORE[key] ?? 'home';

/** Settings that backup.ts does not know. Kept as the app wrote them; each is read again with care where it is used. */
const MORE: Record<string, PartId> = {
  standBy: 'lock',
  standByFace: 'lock',
  iconsView: 'control',
  appLimits: 'groups',
  backTap: 'switches',
  backTapForce: 'switches',
  openTimes: 'switches',
  night: 'switches',
  extraDimAuto: 'switches',
  moneyFirst: 'switches',
  moneyLimit: 'switches',
  focus: 'switches',
};

/** Fields of the home screen's settings that are its look: they come back with "Theme and look". */
export const LOOK_FIELDS = [
  'theme', 'wallpaper', 'several', 'phoneWallpaper', 'festivals', 'photo', 'iconShape', 'themedIcons',
  'widgetStyle', 'widgetShade', 'panelClear', 'panelBlur', 'font',
];

/** The Control Center's own saved things. What it asked once ("namesAsked" and so on) is of this install. */
const CC_KEYS = ['settings', 'rules', 'overrides', 'note', 'moreShortcuts', 'glass'] as const;

const MESSAGE_KEYS = [...Object.keys(MESSAGE_USUAL), 'look'];

/** Photos larger than this stay out; a file of hundreds of megabytes would be no use to anybody. */
const MOST_PER_FILE = 25 * 1024 * 1024;
const MOST_FILES = 80 * 1024 * 1024;
const FILE_MARK = '@file/';

export type WholeBackup = Backup & {
  version: 1;
  /** Since Backup and Restore: what else is in it. A file of "Save my things" has none of this. */
  whole?: {
    parts: PartId[];
    more: Record<string, string>;
    /** The home screen's and lock screen's settings as they were, photos and all; with `files` they come back whole. */
    photos?: Record<string, string>;
    files?: Record<string, string>;
    cc?: Record<string, string>;
    phone?: { prefs: Record<string, boolean | number | string>; blocked: string[] };
    messages?: Record<string, string>;
    keyboard?: Record<string, boolean | string>;
  };
};

/** Everything that reads and writes the phone: given by hand in the tests. */
export type Sources = {
  read: (key: string) => string;
  write: (key: string, value: string) => void;
  folder: string | null;
  readFile: (name: string) => { base64: string; size: number } | null;
  writeFile: (name: string, base64: string) => void | Promise<void>;
  cc: { read: (key: string) => string | null; write: (key: string, value: string) => void } | null;
  phone: {
    prefs: () => Promise<Record<string, unknown>>;
    blocked: () => Promise<string[]>;
    setPref: (key: string, value: boolean | number | string) => void;
    block: (number: string) => Promise<unknown>;
  } | null;
  messages: { saved: (key: string) => unknown; save: (key: string, value: unknown) => void } | null;
  keyboard: { options: () => string; setFlag: (key: string, on: boolean) => void; setWord: (key: string, value: string) => void } | null;
};

function json<T>(text: string | null | undefined, fallback: T): T {
  try {
    return text ? (JSON.parse(text) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** The theme's own files: those that lie in its folder and are named in its settings. */
function namesIn(text: string, folder: string): string[] {
  const escaped = folder.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  const found = text.match(new RegExp(`${escaped}[A-Za-z0-9_.-]+`, 'g')) ?? [];
  return [...new Set(found.map((f) => f.slice(folder.length)))];
}

/** The parts that this phone has: without the Phone app built in, it has no Phone part. */
export function partsHere(s: Sources): PartId[] {
  return PARTS.map((p) => p.id).filter((id) => {
    if (id === 'phone') return !!s.phone;
    if (id === 'messages') return !!s.messages;
    if (id === 'keyboard') return !!s.keyboard;
    return true;
  });
}

export async function makeWholeBackup(now: Date, s: Sources): Promise<WholeBackup> {
  const core = makeBackup(now);
  const more: Record<string, string> = {};
  for (const key of Object.keys(MORE)) {
    const value = s.read(key);
    if (value && value.length < 200_000) more[key] = value;
  }
  const whole: NonNullable<WholeBackup['whole']> = { parts: partsHere(s), more };

  // backup.ts leaves the photos out, as their addresses mean nothing elsewhere. Here they travel in the file.
  if (s.folder) {
    const photos: Record<string, string> = {};
    const files: Record<string, string> = {};
    let total = 0;
    for (const key of ['launcherSettings', 'lockStyle', 'lockSlots']) {
      let text = s.read(key);
      if (!text || !core.data[key]) continue;
      for (const name of namesIn(text, s.folder)) {
        if (!(name in files)) {
          const f = s.readFile(name);
          if (!f || f.size > MOST_PER_FILE || total + f.size > MOST_FILES) continue;
          files[name] = f.base64;
          total += f.size;
        }
        text = text.split(s.folder + name).join(FILE_MARK + name);
      }
      // Only when every photo it names is in the file: else backup.ts's version, without photos, is the better one.
      if (!text.includes(s.folder)) photos[key] = text;
    }
    if (Object.keys(photos).length) whole.photos = photos;
    if (Object.keys(files).length) whole.files = files;
  }

  if (s.cc) {
    const cc: Record<string, string> = {};
    for (const key of CC_KEYS) {
      const value = s.cc.read(key);
      if (value) cc[key] = value;
    }
    whole.cc = cc;
  }
  if (s.phone) {
    const prefs: Record<string, boolean | number | string> = {};
    for (const [k, v] of Object.entries(await s.phone.prefs().catch(() => ({})))) if (acceptable(k, v)) prefs[k] = v;
    whole.phone = { prefs, blocked: await s.phone.blocked().catch(() => []) };
  }
  if (s.messages) {
    const messages: Record<string, string> = {};
    for (const key of MESSAGE_KEYS) {
      const value = s.messages.saved(key);
      if (value !== null && value !== undefined) messages[key] = JSON.stringify(value);
    }
    whole.messages = messages;
  }
  if (s.keyboard) {
    const keyboard: Record<string, boolean | string> = {};
    for (const [k, v] of Object.entries(json<Record<string, unknown>>(s.keyboard.options(), {}))) {
      if (typeof v === 'boolean' || (typeof v === 'string' && v.length < 100_000)) keyboard[k] = v;
    }
    whole.keyboard = keyboard;
  }
  return { ...core, whole };
}

/** A file of Backup and Restore, or one of "Save my things" from before; null when it is not one of ours. */
export function readWholeBackup(text: string): WholeBackup | null {
  const core = readBackup(text);
  if (!core) return null;
  const whole = json<{ whole?: unknown }>(text, {}).whole;
  if (whole === undefined) return core as WholeBackup;
  if (!whole || typeof whole !== 'object') return null;
  const w = whole as NonNullable<WholeBackup['whole']>;
  const record = (o: unknown) => !!o && typeof o === 'object' && !Array.isArray(o);
  const strings = (o: unknown) => record(o) && Object.values(o as object).every((v) => typeof v === 'string');
  if (!Array.isArray(w.parts) || !strings(w.more)) return null;
  for (const k of ['photos', 'files', 'cc', 'messages'] as const) if (w[k] !== undefined && !strings(w[k])) return null;
  if (w.keyboard !== undefined && !(record(w.keyboard) && Object.values(w.keyboard).every((v) => typeof v === 'string' || typeof v === 'boolean'))) return null;
  if (w.phone !== undefined && !(record(w.phone) && record(w.phone.prefs) && Array.isArray(w.phone.blocked))) return null;
  return { ...(core as WholeBackup), whole: { ...w, parts: w.parts.filter((p): p is PartId => PARTS.some((x) => x.id === p)) } };
}

/** The parts a file can bring back. */
export function partsIn(file: WholeBackup): PartId[] {
  const found = new Set<PartId>();
  for (const key of Object.keys(file.data)) {
    found.add(partOfCore(key));
    if (key === 'launcherSettings') found.add('look');
  }
  const w = file.whole;
  if (w) {
    Object.keys(w.more).forEach((k) => MORE[k] && found.add(MORE[k]));
    if (w.cc && Object.keys(w.cc).length) found.add('control');
    if (w.phone) found.add('phone');
    if (w.messages && Object.keys(w.messages).length) found.add('messages');
    if (w.keyboard && Object.keys(w.keyboard).length) found.add('keyboard');
    if (w.photos?.lockStyle || w.photos?.lockSlots) found.add('lock');
  }
  return PARTS.map((p) => p.id).filter((id) => found.has(id));
}

const pick = (o: Record<string, unknown>, keys: string[], take: boolean) =>
  Object.fromEntries(Object.entries(o).filter(([k]) => keys.includes(k) === take));

/**
 * Brings back the chosen parts; every other part stays as it is on the phone. Says which parts came back.
 * The app must be started again afterwards.
 */
export async function applyWholeBackup(file: WholeBackup, chosen: PartId[], s: Sources): Promise<PartId[]> {
  const want = new Set(chosen);
  const can = new Set(partsIn(file));
  const done = new Set<PartId>();

  // The core, through backup.ts, with what was not chosen left out.
  const data: Record<string, string> = {};
  const left: string[] = [...(file.left ?? [])];
  for (const [key, value] of Object.entries(file.data)) {
    const part = partOfCore(key);
    if (key === 'launcherSettings') {
      const home = want.has('home'), look = want.has('look');
      if (!home && !look) { left.push(key); continue; }
      if (home && look) data[key] = value;
      else {
        // One of the two: the fields of the other one stay as they are on the phone.
        const saved = json<Record<string, unknown>>(value, {});
        const now = json<Record<string, unknown>>(s.read(key), {});
        data[key] = JSON.stringify({ ...pick(now, LOOK_FIELDS, home), ...pick(saved, LOOK_FIELDS, look) });
      }
    } else if (want.has(part)) data[key] = value;
    else left.push(key);
  }
  // Not chosen, the home screen's widgets are not touched at all (backup.ts would lay them out anew).
  if (!want.has('home')) left.push('homeWidgets');
  // Without the look, the lock screen's background photo is its own business: backup.ts keeps the one on the phone.
  applyBackup({ ...file, data, left });
  for (const id of want) if (can.has(id) && id !== 'phone' && id !== 'messages' && id !== 'keyboard' && id !== 'control') done.add(id);

  const w = file.whole;
  if (!w) return PARTS.map((p) => p.id).filter((id) => done.has(id));

  for (const [key, value] of Object.entries(w.more)) {
    const part = MORE[key];
    if (part && want.has(part)) { s.write(key, value); done.add(part); }
  }

  // The photos of the theme's own, back in its folder, and the settings that name them.
  if (s.folder && w.photos) {
    const wanted = (key: string) => (key === 'launcherSettings' ? want.has('look') : want.has('lock'));
    const keys = Object.keys(w.photos).filter(wanted);
    const names = new Set(keys.flatMap((k) => namesIn(w.photos![k]!.split(FILE_MARK).join(s.folder!), s.folder!)));
    for (const name of names) {
      const base64 = w.files?.[name];
      if (base64 && !s.readFile(name)) await s.writeFile(name, base64);
    }
    for (const key of keys) {
      let text = w.photos[key]!.split(FILE_MARK).join(s.folder);
      if (key === 'launcherSettings') {
        // Only its look: the rest is as the core part above left it.
        const now = json<Record<string, unknown>>(s.read(key), {});
        text = JSON.stringify({ ...now, ...pick(json<Record<string, unknown>>(text, {}), LOOK_FIELDS, true) });
      }
      s.write(key, text);
    }
  }

  if (want.has('control') && s.cc && w.cc) {
    for (const [key, value] of Object.entries(w.cc)) if ((CC_KEYS as readonly string[]).includes(key)) s.cc.write(key, value);
    done.add('control');
  }
  if (want.has('phone') && s.phone && w.phone) {
    for (const [k, v] of Object.entries(w.phone.prefs)) if (acceptable(k, v)) s.phone.setPref(k, v);
    const have = new Set(await s.phone.blocked().catch(() => []));
    for (const n of w.phone.blocked) if (typeof n === 'string' && n && !have.has(n)) await s.phone.block(n).catch(() => {});
    done.add('phone');
  }
  if (want.has('messages') && s.messages && w.messages) {
    for (const [k, v] of Object.entries(w.messages)) if (MESSAGE_KEYS.includes(k)) s.messages.save(k, json<unknown>(v, null));
    done.add('messages');
  }
  if (want.has('keyboard') && s.keyboard && w.keyboard) {
    for (const [k, v] of Object.entries(w.keyboard)) {
      if (typeof v === 'boolean') s.keyboard.setFlag(k, v);
      else s.keyboard.setWord(k, v);
    }
    done.add('keyboard');
  }
  return PARTS.map((p) => p.id).filter((id) => done.has(id));
}

/** The phone itself. */
export function phoneSources(folder: string | null, files: {
  read: (name: string) => { base64: string; size: number } | null;
  write: (name: string, base64: string) => void | Promise<void>;
}): Sources {
  return {
    read: (key) => LauncherKit?.getSetting(key) || '',
    write: (key, value) => LauncherKit?.setSetting(key, value),
    folder,
    readFile: files.read,
    writeFile: files.write,
    cc: controlCenter ? { read: (k) => controlCenter!.read(k), write: (k, v) => controlCenter!.write(k, v) } : null,
    phone: hasDialer
      ? {
          prefs: () => Dialer.prefs(),
          blocked: async () => (await Dialer.blocked()).map((b) => b.number),
          setPref: (k, v) => setPref(k, v),
          block: (n) => Dialer.block(n),
        }
      : null,
    messages: hasMessages ? { saved: (k) => Messages.saved<unknown>(k, null), save: (k, v) => Messages.save(k, v) } : null,
    keyboard: Keyboard ? { options: () => Keyboard!.options(), setFlag: (k, on) => Keyboard!.setFlag(k, on), setWord: (k, v) => Keyboard!.setWord(k, v) } : null,
  };
}
