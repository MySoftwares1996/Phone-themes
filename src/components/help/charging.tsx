import { PermissionsAndroid, Platform } from 'react-native';

import { LauncherKit } from '../../../modules/launcher-kit';
import { setKept, useKept } from '../../settings/kept';
import { noted } from '../../support/errorLog';
import { Choice } from './choice';
import { KeptSwitch, OneMoreStep, useService } from './service';
import { Card, Footer, TINTS } from './ui';

const ANIMATION = 'chargingAnimationOn';
const REMINDER = 'chargeReminder';
const FACES = ['day', 'big', 'hands'] as const;
const FACE_NAMES = { day: 'Day and weather', big: 'Colourful', hands: 'With hands' };

export const hasAnimation = () => !!LauncherKit?.supportsChargingAnimation?.();
const hasReminder = () => !!(LauncherKit as { supportsChargeReminder?(): boolean } | null)?.supportsChargeReminder?.();

/** Settings → Charging. */
export function ChargingSettings() {
  const [allowed] = useService();
  const animation = useKept(ANIMATION) !== 'off' && hasAnimation();
  const reminder = useKept(REMINDER) === 'on' && hasReminder();
  const clock = useKept('standBy') !== 'off';
  const face = useKept('standByFace') as (typeof FACES)[number];
  return (
    <>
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
    {!!LauncherKit?.extrasChanged && (
      <>
        <Card icons>
          <KeptSwitch name="standBy" service title="Charging clock" subtitle="Locked, charging and lying on its side" icon="time" tint={TINTS.dark} onTurned={() => LauncherKit?.extrasChanged?.()} />
          {clock && <Choice title="Look" icon="color-palette" tint={TINTS.purple} options={FACES} value={FACES.includes(face) ? face : 'day'} name={(f) => FACE_NAMES[f]} onChange={(f) => setKept('standByFace', f)} />}
        </Card>
        <Footer>Stand the locked phone on its side at the charger: a large clock comes. Swipe for another look, tap to put it away. In a dark room it turns dim and red.</Footer>
      </>
    )}
    </>
  );
}
