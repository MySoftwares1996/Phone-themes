import * as Updates from 'expo-updates';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { noted } from '../support/errorLog';

/** A launcher is rarely restarted, so also check when it returns to the front, at most this often (a check is one small request). */
const RESUME_CHECK_INTERVAL_MS = 60 * 1000;

/** True in release builds that are wired to EAS Update (not in dev or Expo Go). */
const otaSupported = Updates.isEnabled && !__DEV__;

type ManualCheckResult = 'idle' | 'checking' | 'up-to-date' | 'downloaded' | 'error';

/**
 * Over-the-air updates through EAS Update: checks on launch and on resume and downloads in the background. The app
 * never restarts by itself; a card on the home screen says an update is ready, and it starts with Restart there (or
 * the next time Android starts the app afresh).
 */
export function useOtaUpdates() {
  const { currentlyRunning, downloadedUpdate, isUpdatePending, isChecking, isDownloading } = Updates.useUpdates();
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

  return {
    supported: otaSupported,
    channel: Updates.channel,
    runtimeVersion: Updates.runtimeVersion,
    /** When the running update was published; null when running the code built into the APK. */
    runningUpdateDate: currentlyRunning.isEmbeddedLaunch ? null : (currentlyRunning.createdAt ?? null),
    isUpdatePending,
    /** When the waiting update was published, or null. */
    readyDate: downloadedUpdate?.createdAt ?? null,
    busy: isChecking || isDownloading || manual === 'checking',
    manual,
    checkNow,
    apply,
  };
}
