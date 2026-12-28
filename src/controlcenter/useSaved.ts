import { useSyncExternalStore } from 'react';

/** One saved list or record, shown on several pages at once: a change made on one is there on the others. */
const known = new Map<string, unknown>();
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
    // With no page left that shows it, it is read afresh the next time.
    if (!listeners.size) known.clear();
  };
};

export function useSaved<T>(name: string, read: () => T, write: (value: T) => void): [T, (value: T) => void] {
  const get = () => {
    if (!known.has(name)) known.set(name, read());
    return known.get(name) as T;
  };
  const value = useSyncExternalStore(subscribe, get);
  return [
    value,
    (next) => {
      write(next);
      known.set(name, next);
      listeners.forEach((l) => l());
    },
  ];
}
