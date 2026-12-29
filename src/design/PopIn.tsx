import { useEffect, useState, type ReactNode } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';

import { fingerAway } from './lastTouch';
import { reduceMotion } from './motionPrefs';
import { RESTS_PART, soft } from './soft';

/** The box of a pop-up: it grows into place out of what was touched. `there`: it has a place of its own, and grows on the spot. */
export function PopIn({ style, there, children }: { style?: StyleProp<ViewStyle>; there?: boolean; children: ReactNode }) {
  const [at] = useState(() => new Animated.Value(reduceMotion() ? 1 : 0));
  const [away] = useState(() => (there ? { x: 0, y: 0 } : fingerAway()));
  useEffect(() => {
    if (!reduceMotion()) Animated.spring(at, { ...soft(15), ...RESTS_PART, toValue: 1 }).start();
  }, [at]);
  const to = (parts: number[], values: number[]) => at.interpolate({ inputRange: parts, outputRange: values, extrapolate: 'clamp' });
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: to([0, 0.4], [0, 1]),
          transform: [{ translateX: to([0, 1], [away.x * 0.6, 0]) }, { translateY: to([0, 1], [away.y * 0.6, 0]) }, { scale: to([0, 0.88, 1], [away.x || away.y ? 0.45 : 0.8, 1.015, 1]) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}
