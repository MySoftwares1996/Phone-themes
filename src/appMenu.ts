import { useSyncExternalStore } from 'react';

import { LauncherKit, type InstalledApp } from '../modules/launcher-kit';

/** Which app's menu is open, and which apps were moved to another group by hand. */
const MOVES = 'groupMoves';
export type Moves = Readonly<Record<string, string>>;

let menuFor: InstalledApp | null = null;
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
    return raw ? (JSON.parse(raw) as Moves) : {};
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

export function showAppMenu(app: InstalledApp) {
  menuFor = app;
  changed();
}

export function closeAppMenu() {
  if (!menuFor) return;
  menuFor = null;
  changed();
}

export const useAppMenu = () => useSyncExternalStore(subscribe, () => menuFor);
export const useGroupMoves = () => useSyncExternalStore(subscribe, getMoves);
