import {useSyncExternalStore} from 'react';
import {Native, quiet} from './native';

import {PREF_DEFAULTS} from './prefSchema';
export {PREF_DEFAULTS};
export type PrefKey = keyof typeof PREF_DEFAULTS;

type Raw = Record<string, unknown>;
let raw: Raw = {};
let snapshot: Raw = {};
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  snapshot = {...raw};
  listeners.forEach(l => l());
}

export async function loadPrefs(): Promise<void> {
  try {
    raw = await Native.prefs();
  } catch {
    raw = {};
  }
  loaded = true;
  emit();
}

export function getPref<K extends PrefKey>(key: K): (typeof PREF_DEFAULTS)[K];
export function getPref(key: string): unknown;
export function getPref(key: string): unknown {
  const v = raw[key];
  if (v === undefined || v === null) return (PREF_DEFAULTS as Record<string, unknown>)[key] ?? null;
  return v;
}

export function setPref(key: string, value: boolean | number | string | null): void {
  if (value === null) {
    delete raw[key];
    Native.setString(key, null).catch(quiet);
  } else {
    raw[key] = value;
    if (typeof value === 'boolean') Native.setBool(key, value).catch(quiet);
    else if (typeof value === 'number') Native.setInt(key, value).catch(quiet);
    else Native.setString(key, value).catch(quiet);
  }
  emit();
}

/** Re-render when any preference changes; returns a stable reader. */
export function usePrefs() {
  useSyncExternalStore(
    cb => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => snapshot,
  );
  return {loaded, get: getPref, set: setPref};
}
