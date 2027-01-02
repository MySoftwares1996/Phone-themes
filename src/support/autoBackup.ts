import { readKept, setKept } from '../settings/kept';
import { markSaved } from './backup';
import { keepNewest, NAME_START, writeBackup } from './backupFolder';
import { sources } from './backupSources';
import { noted } from './errorLog';
import { makeWholeBackup, type Sources } from './wholeBackup';

/**
 * Automatic backup into a folder the person picked once: a new file by itself, after every change, every day or every week;
 * only the newest are kept. It runs while the theme runs, which as the home app is nearly always. (No Google setup: the
 * owner did not want one, 2 Jan. Android's own Google backup carries the app's settings besides.)
 */

export type Every = 'change' | 'day' | 'week' | 'hand';
export const EVERY: readonly Every[] = ['change', 'day', 'week', 'hand'];
export const EVERY_NAMES: Record<Every, string> = { change: 'After every change', day: 'Every day', week: 'Every week', hand: 'Only by hand' };
export const KEEPS = [5, 10, 20, 30] as const;

/** `folder`: the address of the picked folder, `place` its name for the page. */
export type AutoBackup = { on: boolean; every: Every; keep: number; folder: string | null; place: string | null };
export const AUTO_KEY = 'autoBackup';
export const LAST_KEY = 'lastAutoBackup';
const USUAL: AutoBackup = { on: false, every: 'day', keep: 10, folder: null, place: null };

export function readAuto(text = readKept(AUTO_KEY)): AutoBackup {
  try {
    const o = JSON.parse(text || '{}') as Partial<AutoBackup>;
    return {
      on: o.on === true,
      every: EVERY.includes(o.every as Every) ? (o.every as Every) : USUAL.every,
      keep: (KEEPS as readonly number[]).includes(Number(o.keep)) ? Number(o.keep) : USUAL.keep,
      folder: typeof o.folder === 'string' && o.folder ? o.folder : null,
      place: typeof o.place === 'string' && o.place ? o.place : null,
    };
  } catch {
    return USUAL;
  }
}
export const saveAuto = (next: Partial<AutoBackup>) => setKept(AUTO_KEY, JSON.stringify({ ...readAuto(), ...next }));

export type Last = { at: string; name: string; size: number };
export function readLast(text = readKept(LAST_KEY)): Last | null {
  try {
    const o = JSON.parse(text || 'null') as Last | null;
    return o && typeof o.at === 'string' && typeof o.name === 'string' ? o : null;
  } catch {
    return null;
  }
}

const two = (n: number) => String(n).padStart(2, '0');
/** "Phone Themes backup 2027-01-02 1610.json": in the phone's own time, so that it sorts and reads well. */
export const fileName = (d: Date) =>
  `${NAME_START} ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}${two(d.getMinutes())}.json`;

const DAY = 24 * 60 * 60 * 1000;
/** Changes made within this time go into one file. */
export const SETTLE = 60 * 1000;

/** What changes all the time by itself (the recent apps, how often each was opened) is no change of a setting. */
const RESTLESS = new Set(['recentApps', 'openCounts', 'openTimes', 'recentsLocked']);
/** A short sign of everything a backup holds, the photos apart: when it changes, something was changed. */
export async function signOf(s: Sources): Promise<string> {
  const file = await makeWholeBackup(new Date(0), { ...s, folder: null });
  const data = Object.fromEntries(Object.entries(file.data).filter(([k]) => !RESTLESS.has(k)));
  const more = Object.fromEntries(Object.entries(file.whole?.more ?? {}).filter(([k]) => !RESTLESS.has(k)));
  const text = JSON.stringify({ ...file, savedAt: '', data, whole: { ...file.whole, more } });
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return `${text.length}:${h.toString(36)}`;
}

/** Whether a backup is due now. `changedAt`: when the sign last changed (null: not changed since the last backup). */
export function due(auto: AutoBackup, last: Last | null, now: number, changedAt: number | null): boolean {
  if (!auto.on || !auto.folder || auto.every === 'hand') return false;
  const since = last ? now - Date.parse(last.at) : Infinity;
  if (auto.every === 'day') return since >= DAY - 10 * 60 * 1000;
  if (auto.every === 'week') return since >= 7 * DAY - 10 * 60 * 1000;
  return changedAt !== null && now - changedAt >= SETTLE;
}

/** One backup into the folder now, and the oldest beyond "Keep last" taken away. Throws when it could not be made. */
export async function backUpToFolder(folder: string, now = new Date(), s: Sources = sources()): Promise<Last & { left?: string[] }> {
  const file = await makeWholeBackup(now, s);
  const text = JSON.stringify(file);
  const name = fileName(now);
  writeBackup(folder, name, text);
  const last = { at: now.toISOString(), name, size: text.length };
  setKept(LAST_KEY, JSON.stringify(last));
  markSaved(file.savedAt);
  try {
    keepNewest(folder, readAuto().keep);
  } catch (e) {
    noted('AutoBackup')(e);
  }
  return { ...last, left: file.left };
}

let sign: string | null = null;
let changedAt: number | null = null;
let running = false;

/** Looked at now and then by the home screen (useAutoBackup): makes a backup when one is due. */
export async function tick(now = Date.now()) {
  const auto = readAuto();
  if (running || !auto.on || !auto.folder) return;
  running = true;
  try {
    if (auto.every === 'change') {
      const next = await signOf(sources());
      if (sign === null) sign = readKept('autoBackupSign') || next;
      if (next !== sign) {
        sign = next;
        changedAt = now;
      }
    }
    if (!due(auto, readLast(), now, changedAt)) return;
    await backUpToFolder(auto.folder, new Date(now));
    changedAt = null;
    if (auto.every === 'change' && sign) setKept('autoBackupSign', sign);
  } catch (e) {
    noted('AutoBackup')(e);
  } finally {
    running = false;
  }
}

/** After a backup by hand: that is the state saved, no change is waiting. */
export async function savedNow() {
  try {
    sign = await signOf(sources());
    setKept('autoBackupSign', sign);
    changedAt = null;
  } catch (e) {
    noted('AutoBackup')(e);
  }
}
