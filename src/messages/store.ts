import { useSyncExternalStore } from 'react';

import { noted } from '../support/errorLog';
import { front, hasMessages, learn, Native, onNative, type Chat } from './native';

/** Kept by this app itself; the phone's own store of messages has no place for them. */
type Kept = {
  /** Chats that stand large on top; null until chosen by hand: then it is the starred contacts. */
  pins: number[] | null;
  quiet: number[];
  hearts: Record<string, string>;
  drafts: Record<string, string>;
  /** -1: as the phone has it. */
  sim: number;
  apart: boolean;
  dropCodes: boolean;
  delivered: boolean;
};
export const USUAL: Kept = { pins: null, quiet: [], hearts: {}, drafts: {}, sim: -1, apart: true, dropCodes: false, delivered: true };

type State = Kept & {
  chats: Chat[] | null;
  ours: boolean;
  /** Whether it is the message app is known for certain: Android was asked. */
  looked: boolean;
  /** When the chats were last read: the times beside them are of then. */
  readAt: number;
};

const readKept = (): Kept => {
  const out = { ...USUAL } as Record<string, unknown>;
  for (const [key, usual] of Object.entries(USUAL)) {
    const saved = Native.saved<unknown>(key, null);
    if (saved !== null && (usual === null || (typeof saved === typeof usual && Array.isArray(saved) === Array.isArray(usual)))) out[key] = saved;
  }
  if (!Array.isArray(out.pins)) out.pins = null;
  return out as Kept;
};

let state: State = { ...USUAL, chats: null, ours: false, looked: false, readAt: 0 };
let begun = false;
const listeners = new Set<() => void>();
/** Chats that are open want to hear of a change themselves. */
const watchers = new Set<() => void>();

function put(part: Partial<State>) {
  state = { ...state, ...part };
  listeners.forEach((l) => l());
}

const alike = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** Read anew: each one that is just as before stays the very same, and the whole list too if nothing in it has changed. */
export function kept<T extends { id: number | string }>(was: T[] | null, list: T[]): T[] {
  if (!was) return list;
  const had = new Map(was.map((x) => [x.id, x]));
  const now = list.map((x) => {
    const old = had.get(x.id);
    return old && alike(old, x) ? old : x;
  });
  return now.length === was.length && now.every((x, i) => x === was[i]) ? was : now;
}

const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

let reading = false;
let again = false;
export async function loadChats() {
  if (!state.ours) return;
  // Asked meanwhile: once more when this reading is over.
  if (reading) return void (again = true);
  reading = true;
  try {
    const chats = kept(state.chats, await Native.chats());
    // The times beside them change with the day only.
    if (chats !== state.chats || !sameDay(state.readAt, Date.now())) put({ chats, readAt: Date.now() });
  } catch (e) {
    noted('Messages')(e);
    if (!state.chats) put({ chats: [] });
  } finally {
    reading = false;
    if (again) {
      again = false;
      void loadChats();
    }
  }
}

/** Looked at again on every way back: another app may have been chosen meanwhile. */
export async function look() {
  await learn();
  const ours = Native.isDefault();
  if (ours !== state.ours || !state.looked) put({ ours, looked: true, chats: ours ? state.chats : null });
  if (ours) void loadChats();
}

/** The first one to ask brings it all in, and from then on it is told of every change. */
export function begin() {
  if (begun || !hasMessages) return;
  begun = true;
  put({ ...readKept(), ours: Native.isDefault() });
  onNative('changed', () => {
    // Once read, they are kept as they are now: the next opening shows them at once, with nothing changing under the eyes.
    if (front() || state.chats) void look();
    watchers.forEach((l) => l());
  });
  onNative('front', (json) => json && void look());
  void look().then(() => {
    if (state.ours) Native.tidy().catch(() => {});
  });
}

export function watch(l: () => void) {
  watchers.add(l);
  return () => void watchers.delete(l);
}

export function keep(part: Partial<Kept>) {
  for (const [key, value] of Object.entries(part)) Native.save(key, value);
  put(part);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const now = () => state;
export function useMessages() {
  begin();
  return useSyncExternalStore(subscribe, now, now);
}

/** Those that stand large on top: the chosen ones, or up to three starred contacts. */
export const pinnedOf = (chats: Chat[], pins: number[] | null) =>
  pins ? pins.flatMap((id) => chats.find((c) => c.id === id) ?? []) : chats.filter((c) => c.who.length === 1 && c.who[0].star).slice(0, 3);

export function togglePin(id: number) {
  const pins = pinnedOf(state.chats ?? [], state.pins).map((c) => c.id);
  keep({ pins: pins.includes(id) ? pins.filter((p) => p !== id) : [...pins, id].slice(-9) });
}
export function toggleQuiet(id: number) {
  keep({ quiet: state.quiet.includes(id) ? state.quiet.filter((q) => q !== id) : [...state.quiet, id] });
}
/** So many are remembered; the oldest go. */
const HEARTS = 600;
export function setHeart(id: string, heart: string) {
  const { [id]: had, ...rest } = state.hearts;
  keep({ hearts: had === heart ? rest : Object.fromEntries([...Object.entries(rest), [id, heart]].slice(-HEARTS)) });
}
export function setDraft(thread: number, text: string) {
  const { [thread]: had = '', ...rest } = state.drafts;
  if (had !== text) keep({ drafts: text.trim() ? { ...rest, [thread]: text } : rest });
}

/** Gone from the list at once; the phone's store follows. */
export async function removeChats(ids: number[]) {
  put({ chats: state.chats?.filter((c) => !ids.includes(c.id)) ?? null });
  try {
    for (const id of ids) await Native.removeChat(id);
  } finally {
    await loadChats();
  }
}
export async function readChats(ids: number[]) {
  if (state.chats?.some((c) => c.unread && ids.includes(c.id))) put({ chats: state.chats.map((c) => (c.unread && ids.includes(c.id) ? { ...c, unread: 0 } : c)) });
  for (const id of ids) await Native.read(id).catch(() => {});
}
