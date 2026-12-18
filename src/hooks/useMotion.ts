import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { useLauncherSettings } from '../settings/LauncherSettings';
import { usePowerSave } from './powerSave';
import { noted } from '../support/errorLog';

/** True while the phone's "Remove animations" accessibility setting is on. */
function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => alive && setReduce(v))
      .catch(noted('useMotion'));
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

/**
 * What may move: the user's switches, unless the phone asks for no animation or Battery saver is on (then
 * everything stays still, whatever the switches say, as on an iPhone in Low Power Mode).
 */
export function useMotion() {
  const { settings } = useLauncherSettings();
  const reduce = useReduceMotion();
  const saving = usePowerSave();
  const still = reduce || saving;
  return { animations: settings.animations && !still, live: settings.liveWallpaper && !still };
}
