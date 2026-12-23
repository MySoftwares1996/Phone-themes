import * as Updates from 'expo-updates';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { noted } from '../support/errorLog';
import { isReloadHeld } from './updateHold';

/** A launcher is rarely restarted, so also check when it returns to the front, at most this often (a check is one small request). */
const RESUME_CHECK_INTERVAL_MS = 60 * 1000;

/** True in release builds that are wired to EAS Update (not in dev or Expo Go). */
const otaSupported = Updates.isEnabled && !__DEV__;

type ManualCheckResult = 'idle' | 'checking' | 'up-to-date' | 'downloaded' | 'error';

/**
 * Over-the-air updates through EAS Update, fully automatic: checks on launch
 * and on resume, downloads in the background, and applies a downloaded update
 * without asking. To never restart under the user's finger, it applies the
 * update only while the launcher is in the background (an app was opened);
 * coming back to the home screen never triggers a reload.
 */
export function useOtaUpdates() {
  const { currentlyRunning, isUpdatePending, isChecking, isDownloading } = Updates.useUpdates();
  const [manual, setManual] = useState<ManualCheckResult>('idle');
  const lastCheck = useRef(0);

  const checkAndFetch = useCallback(async (): Promise<boolean> => {
    if (!otaSupported) return false;
    lastCheck.current = Date.now();
    const result = await Updates.checkForUpdateAsync();
    if (!result.isAvailable) return false;
    await Updates.fetchUpdateAsync();
    return true;
  }, []);

  useEffect(() => {
    if (!otaSupported) return;
    const background = () => checkAndFetch().catch(noted('useOtaUpdates')); // offline: try again later
    const first = setTimeout(background, 0);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Date.now() - lastCheck.current > RESUME_CHECK_INTERVAL_MS) background();
    });
    return () => {
      clearTimeout(first);
      sub.remove();
    };
  }, [checkAndFetch]);

  const checkNow = useCallback(async () => {
    setManual('checking');
    try {
      setManual((await checkAndFetch()) ? 'downloaded' : 'up-to-date');
    } catch {
      setManual('error');
    }
  }, [checkAndFetch]);

  const apply = useCallback(() => {
    Updates.reloadAsync().catch(noted('useOtaUpdates'));
  }, []);

  useEffect(() => {
    if (!otaSupported || !isUpdatePending) return;
    // Restarting is only ever done while the launcher is out of sight (an app is
    // open on top of it), so the home screen never reloads in front of the user.
    // If that never happens, the update simply starts with the next launch.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      // Not under the lock screen or an open editor: the next time in the background, or the next start, will do.
      timer = setTimeout(() => !isReloadHeld() && apply(), 2500);
    };
    if (AppState.currentState === 'background') schedule();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') schedule();
      else clearTimeout(timer); // back on the home screen: leave it alone
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [isUpdatePending, apply]);

  return {
    supported: otaSupported,
    channel: Updates.channel,
    runtimeVersion: Updates.runtimeVersion,
    /** When the running update was published; null when running the code built into the APK. */
    runningUpdateDate: currentlyRunning.isEmbeddedLaunch ? null : (currentlyRunning.createdAt ?? null),
    isUpdatePending,
    busy: isChecking || isDownloading || manual === 'checking',
    manual,
    checkNow,
    apply,
  };
}
