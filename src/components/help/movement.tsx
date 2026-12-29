import { useState } from 'react';

import { LauncherKit } from '../../../modules/launcher-kit';
import { setVibration } from '../../design/feel';
import { reduceMotion } from '../../design/motionPrefs';
import { setPace } from '../../design/pace';
import { APP_OPENINGS, MOVEMENTS, VIBRATIONS, type HomeOptions } from '../../settings/homeOptions';
import { setKept, useKept } from '../../settings/kept';
import { useLauncherSettings } from '../../settings/LauncherSettings';
import { Choice } from './choice';
import { Card, Footer, SwitchRow, TINTS } from './ui';

export const MOVES: Record<HomeOptions['movement'], string> = { softest: 'Softest', soft: 'Soft', quick: 'Quick' };
const OPENINGS: Record<HomeOptions['appsOpen'], string> = { icon: 'Out of the icon', reveal: 'In a circle', phone: 'As the phone does' };
const FELT: Record<HomeOptions['vibration'], string> = { off: 'Off', soft: 'Soft', strong: 'Strong' };

/** Settings → Movement and touch: how fast everything moves, how an app comes, and what the fingers feel. */
export function MovementSettings() {
  const { settings, update } = useLauncherSettings();
  const fast = useKept('fastScreen') !== 'off';
  const [speed] = useState(() => Math.round(LauncherKit?.screenSpeed?.() ?? 0));
  return (
    <>
      <Card icons>
        <Choice
          title="Movement"
          note="Pages, menus, both centres and the app drawer."
          icon="sparkles"
          tint={TINTS.pink}
          options={MOVEMENTS}
          value={settings.movement}
          name={(m) => MOVES[m]}
          onChange={(movement) => {
            // The sheet it is chosen on goes away like that already.
            setPace(movement);
            update({ movement });
          }}
        />
        {!!LauncherKit?.openAppFrom && (
          <Choice title="Apps open" icon="expand" tint={TINTS.blue} options={APP_OPENINGS} value={settings.appsOpen} name={(way) => OPENINGS[way]} onChange={(appsOpen) => update({ appsOpen })} />
        )}
      </Card>
      {reduceMotion() && <Footer>“Remove animations” is on in your phone’s settings, so nothing moves.</Footer>}
      <Card icons>
        <Choice
          title="Vibration"
          note="A small tick under the finger."
          icon="radio"
          tint={TINTS.orange}
          // An app built before there were two strengths has one.
          options={LauncherKit?.feel ? VIBRATIONS : VIBRATIONS.slice(0, 2)}
          value={settings.vibration}
          name={(v) => (v === 'soft' && !LauncherKit?.feel ? 'On' : FELT[v])}
          onChange={(vibration) => {
            // Felt at once, as it was chosen.
            setVibration(vibration);
            update({ vibration });
          }}
        />
        {!!LauncherKit?.applyScreenSpeed && (
          <SwitchRow
            title="Highest screen speed"
            subtitle={speed > 60 ? `Up to ${speed} pictures a second` : undefined}
            icon="speedometer"
            tint={TINTS.green}
            value={fast}
            onValueChange={(on) => {
              setKept('fastScreen', on ? 'on' : 'off');
              LauncherKit?.applyScreenSpeed?.();
            }}
          />
        )}
      </Card>
      {!!LauncherKit?.applyScreenSpeed && <Footer>Smoother while something moves. Off saves a little battery.</Footer>}
    </>
  );
}
