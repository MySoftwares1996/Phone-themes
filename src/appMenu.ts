import { useSyncExternalStore } from 'react';

import { LauncherKit, type InstalledApp } from '../modules/launcher-kit';
import { SHOWN_AS } from './appGroups';
import type { Lifted } from './takeOff';

/** Which app's menu is open, and which apps were moved to another group by hand. */
const MOVES = 'groupMoves';
export type Moves = Readonly<Record<string, string>>;

/** The app whose menu is open; `pinnedIn` is the row of home screen icons it was held in, `held` the icon itself. */
let menuFor: { app: InstalledApp; pinnedIn?: string; held?: Lifted } | null = null;
let moves: Moves | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

function loadMoves(): Moves {
  try {
    const raw = LauncherKit?.getSetting(MOVES);
    const saved: unknown = raw ? JSON.parse(raw) : {};
    return saved && typeof saved === 'object' ? (saved as Moves) : {};
  } catch {
    return {};
  }
}
const getMoves = () => (moves ??= loadMoves());

/** Puts an app in `group`; null lets the launcher choose again. Saved on the phone. */
export function moveApp(packageName: string, group: string | null) {
  const next: Record<string, string> = { ...getMoves() };
  if (group) next[packageName] = group;
  else delete next[packageName];
  moves = next;
  LauncherKit?.setSetting(MOVES, JSON.stringify(next));
  changed();
}

/** Groups of one's own, and new names for any group. A group keeps its first name as its id. */
const GROUPS = 'groupConfig';
export type GroupConfig = Readonly<{ custom: readonly string[]; names: Readonly<Record<string, string>> }>;

let config: GroupConfig | null = null;
let renaming: string | null = null;

function loadConfig(): GroupConfig {
  try {
    const saved = JSON.parse(LauncherKit?.getSetting(GROUPS) || '{}') as Partial<GroupConfig>;
    return {
      custom: Array.isArray(saved.custom) ? saved.custom : [],
      names: saved.names && typeof saved.names === 'object' ? saved.names : {},
    };
  } catch {
    return { custom: [], names: {} };
  }
}
const getConfig = () => (config ??= loadConfig());
function saveConfig(next: GroupConfig) {
  config = next;
  LauncherKit?.setSetting(GROUPS, JSON.stringify(next));
  changed();
}

export const groupTitle = (id: string, c: GroupConfig = getConfig()) =>
  c.names[id] ?? Object.entries(c.names).find(([old]) => SHOWN_AS[old] === id && !c.custom.includes(old))?.[1] ?? id;

/** The group already called `title` (whatever the letters' case), among `builtIn` and one's own. */
export function groupCalled(title: string, builtIn: readonly string[]): string | undefined {
  const wanted = title.trim().toLowerCase();
  return [...builtIn, ...getConfig().custom].find((id) => groupTitle(id).toLowerCase() === wanted);
}

/** A new group of one's own (or the one already called that); returns its id. */
export function addGroup(title: string, builtIn: readonly string[]): string {
  const name = title.trim();
  const existing = groupCalled(name, builtIn);
  if (existing) return existing;
  const c = getConfig();
  let id = name;
  for (let n = 2; builtIn.includes(id) || c.custom.includes(id); n++) id = `${name} ${n}`;
  saveConfig({ custom: [...c.custom, id], names: id === name ? c.names : { ...c.names, [id]: name } });
  return id;
}

export function renameGroup(id: string, title: string) {
  const c = getConfig();
  const names = { ...c.names };
  if (title.trim() === id) delete names[id];
  else names[id] = title.trim();
  saveConfig({ ...c, names });
}

/** Removes a group of one's own; its apps go back to where the launcher puts them. */
export function removeGroup(id: string) {
  const c = getConfig();
  for (const [app, group] of Object.entries(getMoves())) if (group === id) moveApp(app, null);
  const names = { ...c.names };
  delete names[id];
  saveConfig({ custom: c.custom.filter((g) => g !== id), names });
}

export function showRename(id: string) {
  renaming = id;
  changed();
}
export function closeRename() {
  renaming = null;
  changed();
}

export const useGroupConfig = () => useSyncExternalStore(subscribe, getConfig);
export const useRenaming = () => useSyncExternalStore(subscribe, () => renaming);

export function showAppMenu(app: InstalledApp, pinnedIn?: string, held?: Lifted) {
  menuFor = { app, pinnedIn, held };
  changed();
}

export function closeAppMenu() {
  if (!menuFor && !renaming) return;
  menuFor = null;
  renaming = null;
  changed();
}

export const useAppMenu = () => useSyncExternalStore(subscribe, () => menuFor);
export const useGroupMoves = () => useSyncExternalStore(subscribe, getMoves);
