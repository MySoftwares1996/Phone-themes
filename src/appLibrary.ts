import { LauncherKit, type InstalledApp } from '../modules/launcher-kit';
import { type AppGroup, type GroupSection } from './appGroups';
import { noted } from './support/errorLog';

/** The two cards iOS puts first in its App Library. */
export const SUGGESTIONS: AppGroup = { id: 'suggestions', name: 'Suggestions', icon: 'sparkles', color: '#0A84FF' };
export const ADDED: AppGroup = { id: 'added', name: 'Recently added', icon: 'add-circle', color: '#34C759' };

/** A card holds at most this many big icons; more apps show three big ones and a cluster of small ones. */
export const CARD_BIG = 4;
const TOP_CARD_APPS = 4;
/** An app counts as "recently added" for this long. */
export const ADDED_DAYS = 14;

/**
 * Puts the library in order: Suggestions (the apps opened last) and Recently added first, then the groups, the
 * most used first (“Other” stays last), each group with its most used apps first, then by name.
 * `recent` is the apps opened from the launcher (newest first); `added` the recently added packages (newest first).
 */
export function arrangeLibrary(
  sections: GroupSection[],
  apps: InstalledApp[],
  recent: string[],
  added: string[],
): GroupSection[] {
  const rank = new Map(recent.map((p, i) => [p, i]));
  const byPkg = new Map(apps.map((a) => [a.packageName, a]));
  const used = (a: InstalledApp) => rank.get(a.packageName);

  const groups = sections.map((s, order) => {
    const sorted = [...s.apps].sort((a, b) => {
      const ra = used(a);
      const rb = used(b);
      if (ra !== undefined && rb !== undefined) return ra - rb;
      if (ra !== undefined) return -1;
      if (rb !== undefined) return 1;
      return a.label.localeCompare(b.label);
    });
    const score = sorted.reduce((sum, a) => {
      const r = used(a);
      return r === undefined ? sum : sum + (recent.length - r);
    }, 0);
    return { section: { group: s.group, apps: sorted }, score, order };
  });
  groups.sort((a, b) => {
    const aOther = a.section.group.id === 'other' ? 1 : 0;
    const bOther = b.section.group.id === 'other' ? 1 : 0;
    return aOther - bOther || b.score - a.score || a.order - b.order;
  });

  const pick = (pkgs: string[]) =>
    pkgs
      .map((p) => byPkg.get(p))
      .filter((a): a is InstalledApp => !!a)
      .slice(0, TOP_CARD_APPS);
  const top: GroupSection[] = [];
  const suggested = pick(recent);
  if (suggested.length) top.push({ group: SUGGESTIONS, apps: suggested });
  const fresh = pick(added);
  if (fresh.length) top.push({ group: ADDED, apps: fresh });
  return [...top, ...groups.map((g) => g.section)];
}

// ---- Recently added: the launcher remembers which apps it has seen ----------------------------------

const KNOWN_KEY = 'libraryKnown';
const ADDED_KEY = 'libraryAdded';

type Seen = { known: string[]; added: Record<string, number> };

/**
 * Compares the installed apps with the ones seen before. The very first look only remembers them (nothing is
 * new yet); after that an app that was not there before is “added now”, for ADDED_DAYS. Apps are never forgotten,
 * so a list that is briefly incomplete cannot make old apps look new.
 */
export function updateSeen(
  known: string[] | null,
  added: Record<string, number>,
  installed: string[],
  now: number,
): Seen {
  if (known === null) return { known: installed, added: {} };
  const knownSet = new Set(known);
  const nextKnown = [...known];
  const nextAdded: Record<string, number> = {};
  const maxAge = ADDED_DAYS * 24 * 3600 * 1000;
  const installedSet = new Set(installed);
  for (const [p, t] of Object.entries(added)) {
    if (installedSet.has(p) && now - t < maxAge) nextAdded[p] = t;
  }
  for (const p of installed) {
    if (!knownSet.has(p)) {
      nextKnown.push(p);
      nextAdded[p] = now;
    }
  }
  return { known: nextKnown, added: nextAdded };
}

function readJson<T>(key: string): T | null {
  try {
    const raw = LauncherKit?.getSetting(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** The recently added packages, newest first (saves what it learned). Does nothing until the app list is there. */
export function recentlyAdded(apps: InstalledApp[], now = Date.now()): string[] {
  if (!LauncherKit || apps.length === 0) return [];
  const known = readJson<string[]>(KNOWN_KEY);
  const added = readJson<Record<string, number>>(ADDED_KEY) ?? {};
  const next = updateSeen(Array.isArray(known) ? known : null, added, apps.map((a) => a.packageName), now);
  try {
    if (!Array.isArray(known) || next.known.length !== known.length) LauncherKit.setSetting(KNOWN_KEY, JSON.stringify(next.known));
    if (JSON.stringify(next.added) !== JSON.stringify(added)) LauncherKit.setSetting(ADDED_KEY, JSON.stringify(next.added));
  } catch (e) {
    // not saved: it shows for this run only
    noted('Library')(e);
  }
  return Object.entries(next.added)
    .sort((a, b) => b[1] - a[1])
    .map(([p]) => p);
}

// ---- A to Z list (search) ---------------------------------------------------------------------------

export type LetterRow = { letter: string };

/** The letter an app is listed under ("#" for names that start with something else). */
export function letterOf(label: string): string {
  const c = label.trim().charAt(0).toUpperCase();
  return c >= 'A' && c <= 'Z' ? c : '#';
}

/** Apps by name with a letter heading before each letter ("#" last). */
export function alphaRows(apps: InstalledApp[]): (InstalledApp | LetterRow)[] {
  const sorted = [...apps].sort((a, b) => {
    const la = letterOf(a.label);
    const lb = letterOf(b.label);
    if (la !== lb) return la === '#' ? 1 : lb === '#' ? -1 : la < lb ? -1 : 1;
    return a.label.localeCompare(b.label);
  });
  const rows: (InstalledApp | LetterRow)[] = [];
  let last = '';
  for (const a of sorted) {
    const l = letterOf(a.label);
    if (l !== last) {
      rows.push({ letter: l });
      last = l;
    }
    rows.push(a);
  }
  return rows;
}
