import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { LauncherKit } from '../modules/launcher-kit';
import { getOpenedApps } from './openedApps';
import { shadeOf, type Backdrop } from './scenery';
import { noted } from './support/errorLog';
import { layersOf } from './wallpaper/phone';

/**
 * The launcher's own recent apps screen. Android shows a home app neither other apps' screens nor the phone's own
 * recents, so this is the list of apps opened from the launcher, newest first.
 */
/** The built-in Dialer's place in the list (the same name as on the Android side). */
export const DIALER_ID = 'launcherkit.dialer';
/** The built-in Messages app's. */
export const MESSAGES_ID = 'launcherkit.messages';
/** Parts of this app that are apps of their own to the person: they are in no list of installed apps. */
export const OWN_APPS = [
  { packageName: DIALER_ID, label: 'Phone' },
  { packageName: MESSAGES_ID, label: 'Messages' },
];
export const isOwnApp = (id: string) => id === DIALER_ID || id === MESSAGES_ID;
const CLOSED = 'recentsClosed';
const LOCKED = 'recentsLocked';
const HIDDEN = 'recentsHidden';
const CLOSED_AT = 'recentsClosedAt';

function closedAt(): Record<string, number> {
  try {
    const saved: unknown = JSON.parse(LauncherKit?.getSetting(CLOSED_AT) || '{}');
    return saved && typeof saved === 'object' ? (saved as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function read(key: string): string[] {
  try {
    const saved: unknown = JSON.parse(LauncherKit?.getSetting(key) || '[]');
    return Array.isArray(saved) ? saved.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}
const write = (key: string, list: string[]) => LauncherKit?.setSetting(key, JSON.stringify(list));

type Used = { packageName: string; at: number };
/** What Android said of the last day, asked for while the finger rested, just before the list opens: its answer takes a moment. */
let ahead: { used: Used[]; at: number } | null = null;
const FRESH_MS = 2000;
// With Usage access: everything used lately, wherever it was opened from.
const askPhone = (): Used[] => (LauncherKit?.hasUsageAccess?.() ? (LauncherKit.getUsedApps?.() ?? []) : []);
export function readAhead() {
  ahead = { used: askPhone(), at: Date.now() };
}

/** What the screen lists. Closed ones stay out until opened again; the app suggestions still count them. */
export function recentPackages(): string[] {
  const used = ahead && Date.now() - ahead.at < FRESH_MS ? ahead.used : askPhone();
  if (used.length) {
    const at = closedAt();
    return used.filter((u) => u.at > (at[u.packageName] ?? 0)).map((u) => u.packageName);
  }
  const closed = read(CLOSED);
  return getOpenedApps().filter((p) => !closed.includes(p));
}

export const lockedRecents = () => read(LOCKED);
/** Apps whose card shows no picture of them. */
export const hiddenRecents = () => read(HIDDEN);

/** Android's list goes back one day: an app closed before that needs no remembering. */
const FORGET_MS = 2 * 24 * 3600_000;

export function closeRecent(packageName: string) {
  write(CLOSED, [...read(CLOSED).filter((p) => p !== packageName), packageName]);
  const now = Date.now();
  const lately = Object.entries(closedAt()).filter(([, at]) => now - at < FORGET_MS);
  LauncherKit?.setSetting(CLOSED_AT, JSON.stringify({ ...Object.fromEntries(lately), [packageName]: now }));
}

/** Everything but the locked ones. */
export function closeAllRecents() {
  const locked = read(LOCKED);
  recentPackages()
    .filter((p) => !locked.includes(p))
    .forEach(closeRecent);
}

function toggle(key: string, packageName: string) {
  const list = read(key);
  write(key, list.includes(packageName) ? list.filter((p) => p !== packageName) : [...list, packageName]);
}
export const toggleLocked = (packageName: string) => toggle(LOCKED, packageName);
export const toggleHiddenRecent = (packageName: string) => toggle(HIDDEN, packageName);

/** The one whose picture is put aside just now: should the launcher end meanwhile, it is not taken for the person's choice. */
const ASIDE = 'recentsAside';

/**
 * For a moment the app has no picture: the card that grows out of its icon as it opens shows the icon. For the launcher's own
 * phone app, whose kept picture can be an empty white one.
 */
export function pictureAside(packageName: string) {
  if (read(HIDDEN).includes(packageName) && LauncherKit?.getSetting(ASIDE) !== packageName) return;
  LauncherKit?.setSetting(ASIDE, packageName);
  write(HIDDEN, [...read(HIDDEN).filter((p) => p !== packageName), packageName]);
  setTimeout(() => {
    write(HIDDEN, read(HIDDEN).filter((p) => p !== packageName));
    LauncherKit?.setSetting(ASIDE, '');
  }, 1000);
}

/** An app opened again is back on the list. */
export function reopenRecent(packageName: string) {
  const closed = read(CLOSED);
  if (closed.includes(packageName)) write(CLOSED, closed.filter((p) => p !== packageName));
}

/** Leaving: an app was tapped and is on its way over it. Closing: it goes softly, back to the home screen. */
type Phase = 'closed' | 'open' | 'leaving' | 'closing';
let phase: Phase = 'closed';
let stopWaiting = () => {};
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
function turn(next: Phase) {
  stopWaiting();
  stopWaiting = () => {};
  if (phase === next) return;
  phase = next;
  tell();
}
/** The Android side's own list where it can be shown, over everything; else the page drawn here. */
export const showRecents = () => {
  if (!LauncherKit?.openRecents?.()) turn('open');
};
export function hideRecents() {
  if (phase !== 'closed') turn('closing');
}
/** It is out of sight. */
export function recentsGone() {
  if (phase === 'closing') turn('closed');
}

/** An app that never comes to the front does not keep the list up for longer than this. */
const COVERED_MS = 900;
/** An app was opened from the list, which stays in sight until that app lies over it: the home screen would show for a moment. */
export function leaveForApp() {
  if (phase !== 'open') return;
  turn('leaving');
  const sub = AppState.addEventListener('change', (s) => s !== 'active' && turn('closed'));
  const timer = setTimeout(hideRecents, COVERED_MS);
  stopWaiting = () => {
    sub.remove();
    clearTimeout(timer);
  };
}

/** Behind a photo whose colours are not read yet. */
const PHOTO_GROUND = ['#1c2030', '#141824', '#101420'];

/** How much the list darkens the home screen's background, which it lies on. */
export const RECENTS_DARK = 0.3;

/**
 * Tells the phone's side what hangs behind the home screen: for the moment until the list is drawn it covers the phone's
 * own recents with the same picture, so that nothing flashes.
 */
export function tellRecentsGround(ground: Backdrop, { width, height }: { width: number; height: number }, stripes?: readonly string[] | null) {
  // A photo of one's own: its colours, not those of the picture hung before (a dark grey until they are read).
  LauncherKit?.setRecentsColors?.([...(ground.photo ? (stripes ?? PHOTO_GROUND) : ground.picture.colors)]);
  LauncherKit?.setRecentsPicture?.(layersOf(ground, width, height), 1 - (1 - shadeOf(ground)) * (1 - RECENTS_DARK));
}

let askedByPhone = 0;
let asked = 0;
/** The phone's own recents screen was opened: ours goes in its place. */
export function showRecentsForPhone() {
  askedByPhone = Date.now();
  // Kept in the problem report: without it there is no telling whether the phone's screen was noticed.
  noted('Recents')(new Error('asked to show in place of the phone screen'));
  asked += 1;
  ahead = null;
  // Already open (an app was opened from a notification meanwhile): shown afresh, with the list as it is now.
  if (phase === 'open') tell();
  else turn('open');
  // Two frames on, ours is on screen.
  requestAnimationFrame(() => requestAnimationFrame(() => LauncherKit?.recentsShown?.()));
}
/** Whether the phone asked just now: its own screen is being covered, so that ours has to be there at once. */
export const askedByPhoneNow = () => Date.now() - askedByPhone < 400;
/** Home pressed. Closing the phone's screen sends one of its own just after: that one must not close ours. */
export function hideRecentsForHome() {
  if (Date.now() - askedByPhone < 1500) return noted('Recents')(new Error('kept open through a Home press'));
  hideRecents();
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useRecentsPhase = () => useSyncExternalStore(subscribe, () => phase);
export const useRecentsOpen = () => useSyncExternalStore(subscribe, () => phase === 'open' || phase === 'leaving');
/** How many times the phone asked for the screen: a new number, a new list. */
export const useRecentsAsked = () => useSyncExternalStore(subscribe, () => asked);
