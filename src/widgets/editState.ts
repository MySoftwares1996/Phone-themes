import { useSyncExternalStore } from 'react';

/**
 * Whether the widgets page is in edit mode. While it is, the home screen's
 * swipe gestures and page scrolling stand aside so widgets can be dragged.
 */
let editing = false;
const listeners = new Set<() => void>();

export function setWidgetEditing(value: boolean) {
  if (editing === value) return;
  editing = value;
  listeners.forEach((l) => l());
}

export function isWidgetEditing() {
  return editing;
}

export function useWidgetEditing() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => editing,
  );
}
