import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { useLauncherSettings } from '../settings/LauncherSettings';

/** True while the phone's "Remove animations" accessibility setting is on. */
function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => alive && setReduce(v))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

/**
 * What may move: the user's switches, unless the phone asks for no animation
 * (then everything stays still, whatever the switches say).
 */
export function useMotion() {
  const { settings } = useLauncherSettings();
  const reduce = useReduceMotion();
  return { animations: settings.animations && !reduce, live: settings.liveWallpaper && !reduce };
}
