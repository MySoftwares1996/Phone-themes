import { useSyncExternalStore } from 'react';

/** The one "are you sure?" question on screen, asked before something the person typed or set is thrown away. */
export type Question = { title: string; body: string; action: string; onYes: () => void };

let question: Question | null = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

function set(next: Question | null) {
  if (next === question) return;
  question = next;
  listeners.forEach((l) => l());
}

export const askToConfirm = (next: Question) => set(next);
export const closeConfirm = () => set(null);
export const useQuestion = () => useSyncExternalStore(subscribe, () => question);
