import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import type { ResolvedWallpapers } from '../theme/wallpapers';

export type SetupStatus =
  | 'unsupported' // no native module (Expo Go, iOS, web)
  | 'not-default' // another app is the home screen
  | 'applying' // we are the home screen, setting the system theme
  | 'apply-failed'
  | 'ready'; // we are the home screen and the theme is applied

/** Re-checks while the app is in front, so a change made elsewhere shows up by itself. */
const WATCH_MS = 4000;
/** A "not the default" answer must repeat after these delays before the app believes it. */
const CONFIRM_MS = [500, 1500];

/** Remembers which wallpapers the phone has been given (so they are set once per choice). */
const APPLIED_KEY = 'appliedWallpaper';
const appliedKey = () => LauncherKit?.getSetting(APPLIED_KEY) ?? null;

function startStatus(theme: ResolvedWallpapers): SetupStatus {
  if (!LauncherKit) return 'unsupported';
  try {
    if (!LauncherKit.isDefaultLauncher()) return 'not-default';
    return appliedKey() === theme.key ? 'ready' : 'applying';
  } catch {
    return 'not-default';
  }
}

/**
 * Tracks whether this app is the phone's default home screen. As soon as it
 * is, applies the chosen wallpapers to the phone (home and lock screen; the
 * system derives its Material You colors from them), once per choice.
 *
 * The answer is read straight away (no flash of the "Set as default" card on
 * start), and one odd "not the default" reading right after coming back from
 * another app or the lock screen is double-checked before it is believed.
 */
export function useLauncherSetup(theme: ResolvedWallpapers) {
  const [status, setStatus] = useState<SetupStatus>(() => startStatus(theme));
  const applying = useRef(false);
  const statusRef = useRef(status);
  const checkId = useRef(0);
  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  const applyTheme = useCallback(async () => {
    if (!LauncherKit || applying.current) return;
    applying.current = true;
    // Already the home screen with a theme on: re-apply quietly, no spinner card.
    if (statusRef.current !== 'ready') setStatus('applying');
    try {
      if (typeof LauncherKit.setWallpaperAsync === 'function') {
        // This build can set the home and lock screens separately.
        // A chosen photo was already set on the phone when it was picked.
        if (!theme.homePhoto) await LauncherKit.setWallpaperAsync('', theme.home, 'home');
        if (!theme.lockPhoto) await LauncherKit.setWallpaperAsync('', theme.lock, 'lock');
      } else {
        await LauncherKit.applySystemThemeAsync(theme.key, theme.home);
      }
      LauncherKit.setSetting(APPLIED_KEY, theme.key);
      setStatus('ready');
    } catch {
      setStatus('apply-failed');
    } finally {
      applying.current = false;
    }
  }, [theme]);

  /** We are the home screen: apply the theme if it isn't on yet, else we're ready. */
  const settle = useCallback(() => {
    if (!LauncherKit) return;
    if (appliedKey() !== theme.key) void applyTheme();
    else if (!applying.current) setStatus('ready');
  }, [theme, applyTheme]);

  const check = useCallback(
    (confirmed: boolean) => {
      if (!LauncherKit) return;
      const id = ++checkId.current;
      let isDefault = false;
      try {
        isDefault = LauncherKit.isDefaultLauncher();
      } catch {
        isDefault = false;
      }
      if (isDefault) {
        settle();
        return;
      }
      const wasHome = statusRef.current === 'ready' || statusRef.current === 'applying';
      if (!wasHome || confirmed) {
        setStatus('not-default');
        return;
      }
      // Was the home screen a moment ago: look twice more before giving up.
      CONFIRM_MS.forEach((ms, i) => {
        setTimeout(() => {
          if (id !== checkId.current) return; // a newer check took over
          if (!LauncherKit) return;
          if (LauncherKit.isDefaultLauncher()) {
            settle();
          } else if (i === CONFIRM_MS.length - 1) {
            setStatus('not-default');
          }
        }, ms);
      });
    },
    [settle],
  );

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

  // A failed wallpaper change is tried once more on its own.
  useEffect(() => {
    if (status !== 'apply-failed') return;
    const t = setTimeout(() => void applyTheme(), 3000);
    return () => clearTimeout(t);
  }, [status, applyTheme]);

  // Not the default home app: Android keeps showing its "Open with" chooser on every Home press. Ask once per
  // start (the one-tap system dialog) so the chooser goes away; if it is declined, the card stays as a reminder.
  const asked = useRef(false);
  useEffect(() => {
    if (status !== 'not-default' || asked.current) return;
    const t = setTimeout(() => {
      if (AppState.currentState !== 'active' || statusRef.current !== 'not-default') return;
      asked.current = true;
      void requestDefault();
    }, 1500);
    return () => clearTimeout(t);
  }, [status, requestDefault]);

  return { status, requestDefault, applyTheme };
}
