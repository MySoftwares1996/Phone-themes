import { PermissionsAndroid, Platform } from 'react-native';

import { LauncherKit } from '../../../modules/launcher-kit';
import { useKept } from '../../settings/kept';
import { noted } from '../../support/errorLog';
import { KeptSwitch, OneMoreStep, useService } from './service';
import { Card, TINTS } from './ui';

const ANIMATION = 'chargingAnimationOn';
const REMINDER = 'chargeReminder';

export const hasAnimation = () => !!LauncherKit?.supportsChargingAnimation?.();
const hasReminder = () => !!(LauncherKit as { supportsChargeReminder?(): boolean } | null)?.supportsChargeReminder?.();

/** Settings → Charging. */
export function ChargingSettings() {
  const [allowed] = useService();
  const animation = useKept(ANIMATION) !== 'off' && hasAnimation();
  const reminder = useKept(REMINDER) === 'on' && hasReminder();
  return (
    <Card icons>
      {hasAnimation() && <KeptSwitch name={ANIMATION} service title="Charging animation" subtitle="When you plug the phone in" icon="flash" tint={TINTS.green} />}
      {hasReminder() && (
        <KeptSwitch
          name={REMINDER}
          off
          service
          title="Remind me at 80%"
          subtitle="Good for the battery"
          icon="battery-half"
          tint={TINTS.orange}
          onTurned={(on) => {
            if (on && Platform.OS === 'android' && Number(Platform.Version) >= 33) {
              PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS').catch(noted('charge reminder'));
            }
          }}
        />
      )}
      {(animation || reminder) && !allowed && <OneMoreStep />}
    </Card>
  );
}
