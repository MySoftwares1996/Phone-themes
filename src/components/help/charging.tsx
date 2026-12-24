import { useEffect, useState } from 'react';
import { AppState, Switch } from 'react-native';

import { LauncherKit } from '../../../modules/launcher-kit';
import { Row, SWITCH_TRACK, TINTS } from './ui';

/** Read by the Android side as the charger goes in or out. */
const KEY = 'chargingAnimationOn';

/** Settings → Charging animation: on or off. It is shown by the accessibility service, so that must be allowed. */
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
    <Row
      title="Charging animation"
      subtitle={needs ? 'Tap here, then turn on “Phone Themes charging animation” under Accessibility' : undefined}
      icon="battery-charging"
      tint={TINTS.green}
      onPress={needs ? () => LauncherKit?.openLockServiceSettings() : undefined}
      right={
        <Switch
          accessibilityLabel="Charging animation"
          value={on}
          onValueChange={(v) => {
            LauncherKit?.setSetting(KEY, v ? 'on' : 'off');
            setOn(v);
          }}
          trackColor={SWITCH_TRACK}
          thumbColor="#FFFFFF"
        />
      }
    />
  );
}
