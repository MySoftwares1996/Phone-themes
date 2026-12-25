import { useEffect, useState, type ReactNode } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';

import { slide } from './slide';

/** The box of a pop-up: grows gently into place as it appears. */
export function PopIn({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const [at] = useState(() => new Animated.Value(0));
  useEffect(() => slide(at, 1), [at]);
  const scale = at.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] });
  return <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>;
}
