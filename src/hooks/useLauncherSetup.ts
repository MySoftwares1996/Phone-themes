import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';

export type SetupStatus =
  | 'unsupported' // no native module (Expo Go, iOS, web)
  | 'not-default' // another app is the home screen
  | 'ready'; // we are the home screen

/** Re-checks while the app is in front, so a change made elsewhere shows up by itself. */
const WATCH_MS = 4000;
/** A "not the default" answer must repeat after these delays before the app believes it. */
const CONFIRM_MS = [500, 1500];

function readStatus(): SetupStatus {
  if (!LauncherKit) return 'unsupported';
  try {
    return LauncherKit.isDefaultLauncher() ? 'ready' : 'not-default';
  } catch {
    return 'not-default';
  }
}

/**
 * Tracks whether this app is the phone's default home screen.
 *
 * The answer is read straight away (no flash of the "Use this as your home app" card on start), and one odd "not the
 * default" reading right after coming back from another app or the lock screen is double-checked before it is believed.
 */
export function useLauncherSetup(askByItself = true) {
  const [status, setStatus] = useState<SetupStatus>(readStatus);
  const statusRef = useRef(status);
  const checkId = useRef(0);
  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  const check = useCallback((confirmed: boolean) => {
    const id = ++checkId.current;
    const now = readStatus();
    if (now !== 'not-default' || statusRef.current !== 'ready' || confirmed) {
      setStatus(now);
      return;
    }
    // Was the home screen a moment ago: look twice more before giving up.
    CONFIRM_MS.forEach((ms, i) => {
      setTimeout(() => {
        if (id !== checkId.current) return; // a newer check took over
        const again = readStatus();
        if (again === 'ready' || i === CONFIRM_MS.length - 1) setStatus(again);
      }, ms);
    });
  }, []);

  const refresh = useCallback(() => check(false), [check]);

  const requestDefault = useCallback(async () => {
    if (!LauncherKit) return;
    try {
      await LauncherKit.requestDefaultLauncherAsync();
    } catch {
      LauncherKit.openHomeSettings();
    }
    check(true);
  }, [check]);

  useEffect(() => {
    // Deferred so the check doesn't set state during the effect itself.
    const first = setTimeout(refresh, 0);
    // Coming back from the system dialog, Settings or another app: check again.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    const watch = setInterval(() => {
      if (AppState.currentState === 'active') refresh();
    }, WATCH_MS);
    return () => {
      clearTimeout(first);
      clearInterval(watch);
      sub.remove();
    };
  }, [refresh]);

  // Not the default home app: Android keeps showing its "Open with" chooser on every Home press. Ask once per
  // start (the one-tap system dialog) so the chooser goes away; if it is declined, the card stays as a reminder.
  // "Not allowed" on the card ends the asking (askByItself false).
  const asked = useRef(false);
  useEffect(() => {
    if (!askByItself || status !== 'not-default' || asked.current) return;
    const t = setTimeout(() => {
      if (AppState.currentState !== 'active' || statusRef.current !== 'not-default') return;
      asked.current = true;
      void requestDefault();
    }, 1500);
    return () => clearTimeout(t);
  }, [askByItself, status, requestDefault]);

  return { status, requestDefault };
}
