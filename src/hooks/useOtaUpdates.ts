import * as Updates from 'expo-updates';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { noted } from '../support/errorLog';

/** A launcher is rarely restarted, so also check when it returns to the front, at most this often (a check is one small request). */
const RESUME_CHECK_INTERVAL_MS = 60 * 1000;
/** On a bad network a request can hang for minutes: after this long it counts as failed, and can be tried again. */
export const CHECK_LIMIT_MS = 20 * 1000;
export const DOWNLOAD_LIMIT_MS = 90 * 1000;

const within = <T,>(ms: number, work: Promise<T>) =>
  new Promise<T>((done, fail) => {
    const late = setTimeout(() => fail(new Error('No answer in time')), ms);
    work.then(done, fail).finally(() => clearTimeout(late));
  });

/** True in release builds that are wired to EAS Update (not in dev or Expo Go). */
const otaSupported = Updates.isEnabled && !__DEV__;

type ManualCheckResult = 'idle' | 'checking' | 'downloading' | 'up-to-date' | 'downloaded' | 'error';

/**
 * Over-the-air updates through EAS Update: checks on launch and on resume and downloads in the background. The app
 * never restarts by itself; a card on the home screen says an update is ready, and it starts with Restart there (or
 * the next time Android starts the app afresh).
 */
export function useOtaUpdates() {
  const { currentlyRunning, downloadedUpdate, isUpdatePending, downloadProgress, lastCheckForUpdateTimeSinceRestart } = Updates.useUpdates();
  const [manual, setManual] = useState<ManualCheckResult>('idle');
  const lastCheck = useRef(0);

  const checkAndFetch = useCallback(async (found?: () => void): Promise<boolean> => {
    if (!otaSupported) return false;
    lastCheck.current = Date.now();
    const result = await within(CHECK_LIMIT_MS, Updates.checkForUpdateAsync());
    if (!result.isAvailable) return false;
    found?.();
    await within(DOWNLOAD_LIMIT_MS, Updates.fetchUpdateAsync());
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
      setManual((await checkAndFetch(() => setManual('downloading'))) ? 'downloaded' : 'up-to-date');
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
    // Only what was asked for by hand: a check in the background that hangs must not lock the row.
    busy: manual === 'checking' || manual === 'downloading',
    manual,
    /** How far a download is, 0 to 1; undefined where the phone does not say. */
    progress: downloadProgress,
    lastChecked: lastCheckForUpdateTimeSinceRestart ?? null,
    checkNow,
    apply,
  };
}
