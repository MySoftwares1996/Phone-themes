import { useEffect, useState } from 'react';
import { Animated, AppState } from 'react-native';

import { reduceMotion } from '../design/motionPrefs';

/**
 * "Soft wake-up": 0 to 1 for the clock, then for the cards, each time the lock screen comes into view. Off in the
 * editor, and with Android's "Remove animations".
 */
export function useWake(live: boolean) {
  const [[clock, cards]] = useState(() => [new Animated.Value(1), new Animated.Value(1)]);
  useEffect(() => {
    if (!live) return;
    let run: Animated.CompositeAnimation | undefined;
    const fade = () => {
      run?.stop();
      if (reduceMotion()) {
        clock.setValue(1);
        cards.setValue(1);
        return;
      }
      clock.setValue(0);
      cards.setValue(0);
      run = Animated.stagger(160, [clock, cards].map((v) => Animated.timing(v, { toValue: 1, duration: 420, useNativeDriver: true })));
      run.start();
    };
    fade();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && fade());
    return () => {
      run?.stop();
      sub.remove();
    };
  }, [live, clock, cards]);
  return { clock: { opacity: clock }, cards: { opacity: cards, transform: [{ translateY: cards.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] } };
}
