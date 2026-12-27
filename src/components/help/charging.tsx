import { useEffect, useState } from 'react';
import { AppState, PermissionsAndroid, Platform } from 'react-native';

import { LauncherKit } from '../../../modules/launcher-kit';
import { noted } from '../../support/errorLog';

/** Read by the Android side as the charger goes in or out. */
const KEY = 'chargingAnimationOn';
const REMINDER = 'chargeReminder';

/**
 * The charging animation and the note to unplug at 80%. Both are shown by the lock screen's service, so that must be
 * allowed: while it is not, a switch that is on says `needs`, and a tap on it goes to Android's page.
 */
export function useCharging() {
  const [animation, setAnimation] = useState(() => LauncherKit?.getSetting(KEY) !== 'off');
  const [reminder, setReminder] = useState(() => LauncherKit?.getSetting(REMINDER) === 'on');
  const [allowed, setAllowed] = useState(() => !!LauncherKit?.isLockServiceOn());
  // Back from Android's Accessibility page: look again.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setAllowed(!!LauncherKit?.isLockServiceOn()));
    return () => sub.remove();
  }, []);
  const item = (on: boolean, set: (v: boolean) => void) => ({
    on,
    needs: on && !allowed,
    press: () => (on && !allowed ? LauncherKit?.openLockServiceSettings() : set(!on)),
  });
  return {
    animation: LauncherKit?.supportsChargingAnimation?.()
      ? item(animation, (v) => {
          LauncherKit?.setSetting(KEY, v ? 'on' : 'off');
          setAnimation(v);
        })
      : null,
    // Not among the declared functions until the Android side is built.
    reminder: (LauncherKit as { supportsChargeReminder?(): boolean } | null)?.supportsChargeReminder?.()
      ? item(reminder, (v) => {
          LauncherKit?.setSetting(REMINDER, v ? 'on' : 'off');
          setReminder(v);
          if (v && Platform.OS === 'android' && Number(Platform.Version) >= 33) {
            PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS').catch(noted('charge reminder'));
          }
        })
      : null,
  };
}
