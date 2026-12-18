import { useSyncExternalStore } from 'react';

import { LauncherKit } from '../../modules/launcher-kit';
import { noted } from '../support/errorLog';

/**
 * How the widgets are drawn on the wallpaper: Soft (a dark tint behind white text, readable on any wallpaper),
 * Light (the same inverted: milky glass with dark text, for bright wallpapers) or Clear (nearly see-through, as it
 * used to be).
 */
export type WidgetLook = 'soft' | 'light' | 'clear';

const KEY = 'widgetLook';
const listeners = new Set<() => void>();

function read(): WidgetLook {
  try {
    const v = LauncherKit?.getSetting(KEY);
    return v === 'light' || v === 'clear' ? v : 'soft';
  } catch {
    return 'soft';
  }
}

let current: WidgetLook = read();

export function setWidgetLook(look: WidgetLook) {
  if (look === current) return;
  current = look;
  try {
    LauncherKit?.setSetting(KEY, look);
  } catch (e) {
    // not saved: it still applies until the app closes
    noted('WidgetLook')(e);
  }
  listeners.forEach((l) => l());
}

export function useWidgetLook(): WidgetLook {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}
