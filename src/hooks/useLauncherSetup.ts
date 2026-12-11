import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import type { LauncherTheme } from '../theme/themes';

export type SetupStatus =
  | 'unsupported' // no native module (Expo Go, iOS, web)
  | 'not-default' // another app is the home screen
  | 'applying' // we are the home screen, setting the system theme
  | 'apply-failed'
  | 'ready'; // we are the home screen and the theme is applied

/**
 * Tracks whether this app is the phone's default home screen. As soon as it
 * is, applies the theme to the whole phone (wallpaper + Material You colors),
 * once per theme.
 */
export function useLauncherSetup(theme: LauncherTheme) {
  const [status, setStatus] = useState<SetupStatus>(LauncherKit ? 'not-default' : 'unsupported');
  const applying = useRef(false);

  const applyTheme = useCallback(async () => {
    if (!LauncherKit || applying.current) return;
    applying.current = true;
    setStatus('applying');
    try {
      await LauncherKit.applySystemThemeAsync(theme.id, theme.wallpaper);
      setStatus('ready');
    } catch {
      setStatus('apply-failed');
    } finally {
      applying.current = false;
    }
  }, [theme]);

  const refresh = useCallback(() => {
    if (!LauncherKit) return;
    if (!LauncherKit.isDefaultLauncher()) {
      setStatus('not-default');
    } else if (LauncherKit.getAppliedThemeId() !== theme.id) {
      void applyTheme();
    } else {
      setStatus('ready');
    }
  }, [theme, applyTheme]);

  const requestDefault = useCallback(async () => {
    if (!LauncherKit) return;
    try {
      await LauncherKit.requestDefaultLauncherAsync();
    } catch {
      LauncherKit.openHomeSettings();
    }
    refresh();
  }, [refresh]);

  useEffect(() => {
    // Deferred so the first check doesn't set state during the effect itself.
    const first = setTimeout(refresh, 0);
    // Coming back from the system dialog or Settings: check again.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearTimeout(first);
      sub.remove();
    };
  }, [refresh]);

  return { status, requestDefault, applyTheme };
}
