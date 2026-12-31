import { useState } from 'react';

import { controlCenter } from '../../controlcenter/native';
import { usePhoneState } from '../../controlcenter/phoneState';
import { BEDTIMES, clockOf, readNight, saveNight, WAKING, type Night } from '../../night';
import { Choice } from './choice';
import { OneMoreStep, SERVICE, useService } from './service';
import { Card, Footer, Heading, SwitchRow, TINTS } from './ui';

/** Settings → Home screen → Night routine. */
export function NightSettings() {
  const [night, setNight] = useState(readNight);
  const phone = usePhoneState();
  const [service] = useService();
  const change = (part: Partial<Night>) => {
    const next = { ...night, ...part };
    setNight(next);
    saveNight(next);
  };
  return (
    <>
      <Card icons>
        <SwitchRow title="Night routine" subtitle="Goes on and off by itself" icon="moon" tint={TINTS.violet} value={night.on} onValueChange={(on) => change({ on })} />
        {night.on && night.dnd && phone?.canDnd === false && (
          <OneMoreStep subtitle="Tap, then allow Do not disturb for Phone Themes" onPress={() => controlCenter?.openAccess('dnd')} />
        )}
        {night.on && night.dim && !service && <OneMoreStep subtitle={`For Extra dim: tap, then turn on ${SERVICE}`} />}
      </Card>
      {night.on && (
        <>
          <Card>
            <Choice title="Bedtime" options={BEDTIMES} value={night.from} name={clockOf} onChange={(from) => change({ from })} />
            <Choice title="Wake up" options={WAKING} value={night.to} name={clockOf} onChange={(to) => change({ to })} />
          </Card>
          <Heading>Turns on at bedtime</Heading>
          <Card icons>
            <SwitchRow title="Do not disturb" subtitle="Your favourites can still call" icon="notifications-off" tint={TINTS.violet} value={night.dnd} onValueChange={(dnd) => change({ dnd })} />
            <SwitchRow title="Extra dim" subtitle="Darker than the lowest brightness" icon="moon-outline" tint={TINTS.blue} value={night.dim} onValueChange={(dim) => change({ dim })} />
            <SwitchRow title="Dark pages" subtitle="Settings and lists of this theme" icon="contrast" tint={TINTS.dark} value={night.dark} onValueChange={(dark) => change({ dark })} />
          </Card>
        </>
      )}
      <Footer>In the morning everything goes back as it was. Alarms always ring.</Footer>
    </>
  );
}
