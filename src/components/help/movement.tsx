import { useState } from 'react';

import { LauncherKit } from '../../../modules/launcher-kit';
import { setVibration } from '../../design/feel';
import { reduceMotion } from '../../design/motionPrefs';
import { setPace } from '../../design/pace';
import { APP_OPENINGS, MOVEMENTS, VIBRATIONS, type HomeOptions } from '../../settings/homeOptions';
import { setKept, useKept } from '../../settings/kept';
import { useLauncherSettings } from '../../settings/LauncherSettings';
import { Choice } from './choice';
import { OneMoreStep, useService } from './service';
import { Card, Footer, SwitchRow, TINTS } from './ui';

export const MOVES: Record<HomeOptions['movement'], string> = { softest: 'Softest', soft: 'Soft', quick: 'Quick' };
const OPENINGS: Record<HomeOptions['appsOpen'], string> = { icon: 'Out of the icon', reveal: 'In a circle', phone: 'Phone’s own way' };
const FELT: Record<HomeOptions['vibration'], string> = { off: 'Off', soft: 'Soft', strong: 'Strong' };

const TAPS = ['off', 'screenshot', 'torch', 'camera', 'controls', 'notifications', 'lock'] as const;
const TAP_NAMES = { off: 'Off', screenshot: 'Screenshot', torch: 'Torch', camera: 'Camera', controls: 'Control Center', notifications: 'Notification Center', lock: 'Lock the phone' };
const FORCES = ['soft', 'normal', 'hard'] as const;
const FORCE_NAMES = { soft: 'Light', normal: 'Normal', hard: 'Firm' };

/** Two taps on the back of the phone. */
function BackTaps() {
  const [service] = useService();
  const tap = (useKept('backTap') || 'off') as (typeof TAPS)[number];
  const force = (useKept('backTapForce') || 'normal') as (typeof FORCES)[number];
  const keep = (name: string, value: string) => {
    setKept(name, value);
    LauncherKit?.extrasChanged?.();
  };
  return (
    <>
      <Card icons>
        <Choice title="Tap the back twice" note="Two short taps on the back of the phone." icon="phone-portrait" tint={TINTS.teal} options={TAPS} value={tap} name={(t) => TAP_NAMES[t]} onChange={(t) => keep('backTap', t)} />
        {tap !== 'off' && <Choice title="How firm" note="Light if it is missed, Firm if it comes by itself." icon="hand-left" tint={TINTS.orange} options={FORCES} value={force} name={(f) => FORCE_NAMES[f]} onChange={(f) => keep('backTapForce', f)} />}
        {tap !== 'off' && !service && <OneMoreStep />}
      </Card>
      <Footer>Only while the screen is on. A thick cover may swallow the taps.</Footer>
    </>
  );
}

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
      {!!LauncherKit?.extrasChanged && <BackTaps />}
    </>
  );
}
