import { useEffect, useState } from 'react';
import { AppState, ToastAndroid } from 'react-native';

import { LauncherKit } from '../../../modules/launcher-kit';
import { readKept, setKept, useKept } from '../../settings/kept';
import { Row, SwitchRow, TINTS } from './ui';

/** The launcher's own line in Android's list under Accessibility. */
export const SERVICE = '“Phone Themes swipe and lock screen”';
/** 'on' while it was switched off here, for bank apps: nothing is wrong then. */
const BANK = 'bankMode';

export const openService = () => LauncherKit?.openLockServiceSettings();

function serviceOn() {
  const on = !!LauncherKit?.isLockServiceOn();
  if (on && readKept(BANK) === 'on') setKept(BANK, 'off');
  return on;
}

/** Whether Android lets the launcher's service run; looked at again on the way back from its settings. */
export function useService() {
  const [on, setOn] = useState(serviceOn);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setOn(serviceOn()));
    return () => sub.remove();
  }, []);
  return [on, setOn] as const;
}

/** What is still to be done before something switched on works. */
export function OneMoreStep({ title = 'One more step', subtitle = `Tap, then turn on ${SERVICE}`, onPress = openService }: { title?: string; subtitle?: string; onPress?: () => void }) {
  return <Row title={title} subtitle={subtitle} icon="alert" tint={TINTS.orange} onPress={onPress} chevron />;
}

/**
 * A choice the Android side reads by itself. `service`: it works through the launcher's service, so Android's page is
 * opened when that is still off.
 */
export function KeptSwitch({ name, off, service, onTurned, ...row }: {
  name: string;
  /** Off until switched on. */
  off?: boolean;
  service?: boolean;
  onTurned?: (on: boolean) => void;
} & Omit<Parameters<typeof SwitchRow>[0], 'value' | 'onValueChange'>) {
  const kept = useKept(name);
  return (
    <SwitchRow
      {...row}
      value={off ? kept === 'on' : kept !== 'off'}
      onValueChange={(on) => {
        setKept(name, on ? 'on' : 'off');
        onTurned?.(on);
        if (on && service && !serviceOn()) openService();
      }}
    />
  );
}

/** Bank apps refuse to open while an Accessibility service runs. This switches ours off until they are done with. */
export function BankSwitch() {
  const [allowed, setAllowed] = useService();
  return (
    <SwitchRow
      title="Bank mode"
      subtitle={allowed ? 'For bank apps that will not open' : 'On. Turn it off after using your bank'}
      icon="business"
      tint={TINTS.teal}
      value={!allowed}
      onValueChange={(on) => {
        if (!on) {
          // Android lets no app switch this on by itself: its own page is opened, one tap from done.
          openService();
          ToastAndroid.show(`Turn on ${SERVICE} to end Bank mode.`, ToastAndroid.LONG);
        } else if (LauncherKit?.turnOffLockService?.()) {
          setKept(BANK, 'on');
          setAllowed(false);
          ToastAndroid.show('Bank mode on. Close your bank app fully and open it.', ToastAndroid.LONG);
        } else ToastAndroid.show('Turn the switch off under Accessibility.', ToastAndroid.LONG);
      }}
    />
  );
}

/** The iPhone's bar with the time and battery over every screen, in place of Android's. */
export const StatusBarSwitch = () => (
  <KeptSwitch name="statusBar" service title="iPhone status bar" subtitle="On top of every screen" icon="battery-half" tint={TINTS.dark} />
);
