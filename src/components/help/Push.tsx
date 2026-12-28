import { useEffect, useState, type ReactNode } from 'react';
import { Animated, useWindowDimensions } from 'react-native';

import { slide } from '../../design/slide';

/** A page inside Settings slides in from the side, as on an iPhone. Still, with "Remove animations". */
export function Push({ children }: { children: ReactNode }) {
  const { width } = useWindowDimensions();
  const [at] = useState(() => new Animated.Value(0));
  useEffect(() => slide(at, 1), [at]);
  return (
    <Animated.View style={{ flex: 1, opacity: at, transform: [{ translateX: at.interpolate({ inputRange: [0, 1], outputRange: [width * 0.35, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}
