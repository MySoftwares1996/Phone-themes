import * as Updates from 'expo-updates';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

/** A launcher is rarely restarted, so also check when it returns to the front, at most this often. */
const RESUME_CHECK_INTERVAL_MS = 30 * 60 * 1000;

/** True in release builds that are wired to EAS Update (not in dev or Expo Go). */
export const otaSupported = Updates.isEnabled && !__DEV__;

export type ManualCheckResult = 'idle' | 'checking' | 'up-to-date' | 'downloaded' | 'error';

/**
 * Over-the-air updates through EAS Update, fully automatic: checks on launch
 * and on resume, downloads in the background, and applies a downloaded update
 * without asking. To avoid restarting under the user's finger, it applies the
 * update when the launcher goes to the background (an app was opened), or,
 * if that didn't happen, as soon as the launcher comes back to the front.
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
    const background = () => checkAndFetch().catch(() => {}); // offline: try again later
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
    Updates.reloadAsync().catch(() => {});
  }, []);

  useEffect(() => {
    if (!otaSupported || !isUpdatePending) return;
    // Already in the background when the download finished: apply now.
    if (AppState.currentState !== 'active') apply();
    const sub = AppState.addEventListener('change', () => {
      apply(); // leaving the home screen, or back to it with an update still pending
    });
    return () => sub.remove();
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
