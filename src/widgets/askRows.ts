import { useLayoutEffect, useSyncExternalStore } from 'react';

/**
 * Full-wide widgets that have nothing to show until the user allows something (Music without notification access,
 * Weather without location). The widget knows it; the page gives it one slim line instead of a whole card.
 */
let asking: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

function setAsking(id: string, on: boolean) {
  if (asking.has(id) === on) return;
  const next = new Set(asking);
  if (on) next.add(id);
  else next.delete(id);
  asking = next;
  listeners.forEach((l) => l());
}

/** Called by the widget: `on` while all it could show is a request. */
export function useAskRow(id: string, on: boolean) {
  useLayoutEffect(() => {
    setAsking(id, on);
    return () => setAsking(id, false);
  }, [id, on]);
}

/** The ids of the widgets that only ask for something right now. */
export function useAskingWidgets(): ReadonlySet<string> {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => asking,
  );
}
