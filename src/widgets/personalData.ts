import { useCallback, useEffect, useRef, useState } from 'react';

import { LauncherKit } from '../../modules/launcher-kit';

const listeners = new Set<() => void>();

function read<T>(key: string, fallback: T): T {
  try {
    const raw = LauncherKit?.getSetting(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** A value saved on the phone under `key`. Every widget showing the same key stays in step. */
export function useStored<T>(key: string, fallback: T) {
  const fallbackRef = useRef(fallback);
  const [value, setValue] = useState(() => read(key, fallback));
  useEffect(() => {
    const sync = () => setValue(read(key, fallbackRef.current));
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, [key]);
  const save = useCallback(
    (next: T) => {
      LauncherKit?.setSetting(key, JSON.stringify(next));
      listeners.forEach((l) => l());
    },
    [key],
  );
  return [value, save] as const;
}

/** A widget's note is stored under its own id. */
export const noteKey = (widgetId: string) => `note:${widgetId}`;

export type WeightEntry = { day: string; kg: number };
export const WEIGHT_KEY = 'weightLog';
const MAX_ENTRIES = 400;

const POUND_REGIONS = new Set(['US', 'LR', 'MM']);
export function usesPounds() {
  try {
    const region = new Intl.Locale(Intl.DateTimeFormat().resolvedOptions().locale).maximize().region;
    return !!region && POUND_REGIONS.has(region);
  } catch {
    return false;
  }
}

export const toDisplay = (kg: number, pounds: boolean) => (pounds ? kg * 2.20462 : kg);
export const fromDisplay = (value: number, pounds: boolean) => (pounds ? value / 2.20462 : value);
export const formatWeight = (kg: number, pounds: boolean) => toDisplay(kg, pounds).toFixed(1);

export function dayKey(date = new Date()) {
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

/** Log a weight for today (replacing today's earlier entry), oldest first, capped. */
export function withEntry(log: WeightEntry[], kg: number): WeightEntry[] {
  const today = dayKey();
  const rest = log.filter((e) => e.day !== today);
  return [...rest, { day: today, kg }].sort((a, b) => a.day.localeCompare(b.day)).slice(-MAX_ENTRIES);
}
