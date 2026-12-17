import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { LauncherKit, type InstantSwitchState, type TileKind } from '../../modules/launcher-kit';

/** Switches Shizuku flips in place. Hotspot stays on Android's panel: its command would overwrite its name and password. */
export const INSTANT_KINDS: readonly TileKind[] = [
  'wifi',
  'bluetooth',
  'mobiledata',
  'airplane',
  'location',
  'nfc',
  'powersave',
  'darktheme',
];

/** The state of instant switches, or null on builds of the app that don't have them. */
export function readInstantSwitches(): InstantSwitchState | null {
  try {
    return LauncherKit?.getInstantSwitches?.() ?? null;
  } catch {
    return null;
  }
}

/**
 * Flips [kind] in place through Shizuku when it is ready. False when it can't (not set up, not running, or
 * the command failed), so the caller falls back to the quick-settings tile or Android's panel.
 */
export async function setSwitchInstantly(kind: TileKind, on: boolean): Promise<boolean> {
  const set = LauncherKit?.setSwitchAsync;
  if (!set || !INSTANT_KINDS.includes(kind)) return false;
  let state = readInstantSwitches();
  if (state === 'denied') {
    // Shizuku runs but this app isn't allowed yet: its own one-tap prompt, then the switch.
    state = (await LauncherKit?.requestInstantSwitchesAsync?.().catch(() => null)) ?? null;
  }
  if (state !== 'ready') return false;
  try {
    return await set.call(LauncherKit, kind, on);
  } catch {
    return false;
  }
}

/** The state, read again whenever the app comes back to the front (after starting Shizuku, say). */
export function useInstantSwitches(): [InstantSwitchState | null, () => void] {
  const [state, setState] = useState<InstantSwitchState | null>(readInstantSwitches);
  useEffect(() => {
    // Shizuku hands its connection over a moment after the app starts: read again shortly.
    const first = setTimeout(() => setState(readInstantSwitches()), 800);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        setState(readInstantSwitches());
        setTimeout(() => setState(readInstantSwitches()), 800);
      }
    });
    return () => {
      clearTimeout(first);
      sub.remove();
    };
  }, []);
  return [state, () => setState(readInstantSwitches())];
}
