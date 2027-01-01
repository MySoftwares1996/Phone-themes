import { useState } from 'react';
import { Animated, Dimensions, ToastAndroid } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { paced } from '../design/pace';
import { controlCenter, type PhoneState } from './native';
import { readPhone, setRings, usePhoneState } from './phoneState';
import { Sent } from './sent';
import { levelAt, VolumeStage } from './VolumeStage';

/** The slim bar beside the volume keys (VolumeKeys.kt), out of which the media bar grows. */
const slimBar = () => {
  const { width, height } = Dimensions.get('window');
  return { x: width - 60, y: Math.round(height * 0.294), width: 48, height: 170 };
};

/** All volumes over any screen, opened by the dots under the bar beside the volume keys. */
export function VolumePanel({ onClose }: { onClose: () => void }) {
  const state = usePhoneState();
  const [away] = useState(() => new Animated.Value(0));
  const [from] = useState(slimBar);
  const [sent] = useState(() => new Sent());
  if (!state?.volumes.length || !controlCenter) return null;
  const needsDnd = () => ToastAndroid.show('For silent, allow Do not disturb access first', ToastAndroid.LONG);
  const set = (v: PhoneState['volumes'][number], part: number) => {
    const level = levelAt(v, part);
    if (!sent.isNew(v.name, level, v.level)) return;
    if (controlCenter!.set(v.name, level) === 'needs_dnd') needsDnd();
  };
  const ring = (mode: number) => {
    if (mode === 2 && !state.canDnd) return needsDnd();
    setRings(mode);
    controlCenter!.set('ringer', mode);
    readPhone();
  };
  return (
    <VolumeStage
      device={state.bluetooth ? state.bluetoothName : null}
      ringer={state.ringer}
      onRinger={ring}
      volumes={state.volumes}
      from={from}
      away={away}
      onChange={set}
      onEnd={() => {
        sent.clear();
        readPhone();
      }}
      onLeave={() => {
        LauncherKit?.panelTint?.(0, paced(280));
        LauncherKit?.panelBlur?.(0, paced(280));
      }}
      onSettings={() => {
        controlCenter!.openPage('sound');
        onClose();
      }}
      onClose={onClose}
    />
  );
}
