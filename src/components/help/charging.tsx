import { useEffect, useState } from 'react';
import { AppState, PermissionsAndroid, Platform } from 'react-native';

import { LauncherKit } from '../../../modules/launcher-kit';
import { noted } from '../../support/errorLog';
import { Toggle } from '../Toggle';
import { Row, TINTS } from './ui';

/** Read by the Android side as the charger goes in or out. */
const KEY = 'chargingAnimationOn';
const REMINDER = 'chargeReminder';

/** Settings → Charging animation: on or off. It is shown by the lock screen's service, so that must be allowed. */
export function ChargingRow() {
  const [on, setOn] = useState(() => LauncherKit?.getSetting(KEY) !== 'off');
  const [allowed, setAllowed] = useState(() => !!LauncherKit?.isLockServiceOn());
  // Back from Android's Accessibility page: look again.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setAllowed(!!LauncherKit?.isLockServiceOn()));
    return () => sub.remove();
  }, []);
  const needs = on && !allowed;
  return (
    <>
    <Row
      title="Charging animation"
      subtitle={needs ? 'Tap here, then turn on “Phone Themes swipe and lock screen” under Accessibility' : undefined}
      icon="battery-charging"
      tint={TINTS.green}
      onPress={needs ? () => LauncherKit?.openLockServiceSettings() : undefined}
      right={
        <Toggle
          label="Charging animation"
          value={on}
          onValueChange={(v) => {
            LauncherKit?.setSetting(KEY, v ? 'on' : 'off');
            setOn(v);
          }}
        />
      }
    />
    <ReminderRow allowed={allowed} />
    </>
  );
}

/** A note to unplug at 80%. Missing in an app built before it: the row then does not show. */
function ReminderRow({ allowed }: { allowed: boolean }) {
  const [on, setOn] = useState(() => LauncherKit?.getSetting(REMINDER) === 'on');
  // Not among the declared functions until the Android side is built.
  if (!(LauncherKit as { supportsChargeReminder?(): boolean } | null)?.supportsChargeReminder?.()) return null;
  const needs = on && !allowed;
  return (
    <Row
      title="Remind me at 80%"
      subtitle={needs ? 'Tap here, then turn on “Phone Themes swipe and lock screen” under Accessibility' : 'A note to unplug, easier on the battery'}
      icon="battery-half"
      tint={TINTS.green}
      onPress={needs ? () => LauncherKit?.openLockServiceSettings() : undefined}
      right={
        <Toggle
          label="Remind me at 80%"
          value={on}
          onValueChange={(v) => {
            LauncherKit?.setSetting(REMINDER, v ? 'on' : 'off');
            setOn(v);
            if (v && Platform.OS === 'android' && Number(Platform.Version) >= 33) {
              PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS').catch(noted('charge reminder'));
            }
          }}
        />
      }
    />
  );
}
