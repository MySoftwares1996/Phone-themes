import { useEffect, useState } from 'react';
import { AppState, PermissionsAndroid, Platform, ToastAndroid } from 'react-native';

import { LauncherKit } from '../../../modules/launcher-kit';
import { noted } from '../../support/errorLog';

/** Read by the Android side as the charger goes in or out. */
const KEY = 'chargingAnimationOn';
const REMINDER = 'chargeReminder';

/**
 * The board's on and off switches: Bank mode, the swipe from the top, the charging animation and the note to unplug at 80%. The last three work through the lock screen's service, so that must be
 * allowed: while it is not, a switch that is on says `needs`, and a tap on it goes to Android's page.
 */
export function useSwitches() {
  const [swipe, setSwipe] = useState(() => LauncherKit?.getSetting('topSwipe') !== 'off');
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
    swipe: item(swipe, (v) => {
      LauncherKit?.setSetting('topSwipe', v ? 'on' : 'off');
      setSwipe(v);
    }),
    // On while the Accessibility switch is off, which is what banking apps ask for.
    bank: {
      on: !allowed,
      press: () => {
        if (!allowed) {
          // Android lets no app switch this on by itself: its own page is opened, one tap from done.
          LauncherKit?.openLockServiceSettings();
          ToastAndroid.show('Turn on “Phone Themes swipe and lock screen” to end Bank mode.', ToastAndroid.LONG);
        } else if (LauncherKit?.turnOffLockService?.()) {
          setAllowed(false);
          ToastAndroid.show('Bank mode on. Close your bank app fully and open it.', ToastAndroid.LONG);
        } else ToastAndroid.show('Turn the switch off under Accessibility.', ToastAndroid.LONG);
      },
    },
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
