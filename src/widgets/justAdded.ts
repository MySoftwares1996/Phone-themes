import { useEffect, useState } from 'react';
import { Animated } from 'react-native';

import { reduceMotion } from '../design/motionPrefs';

/** The app whose icon was put on a home screen a moment ago. */
let added = { packageName: '', at: 0 };
/** The App Library is out of the way by then. */
const WAIT_MS = 240;

export function noteAdded(packageName: string) {
  added = { packageName, at: Date.now() };
}

/** How far an icon has come in: one put there just now grows into its place as the home screen comes into sight. */
export function useLanding(packageName: string) {
  const [at] = useState(() => new Animated.Value(added.packageName === packageName && Date.now() - added.at < 1000 && !reduceMotion() ? 0 : 1));
  useEffect(() => {
    if (added.packageName !== packageName) return;
    added = { packageName: '', at: 0 };
    Animated.spring(at, { toValue: 1, delay: WAIT_MS, stiffness: 150, damping: 19, mass: 1, useNativeDriver: true }).start();
  }, [at, packageName]);
  return at;
}
