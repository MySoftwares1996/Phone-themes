import { useEffect, useState, type ReactNode } from 'react';
import { Animated } from 'react-native';

import { slide } from '../design/slide';

/** How far up each card starts, so that it comes out from under the one above it. */
const STEP = 64;

/** One card of an opened stack: fans down as the stack opens and back up as it closes. */
export function Fan({ index, shown, onHidden, children }: { index: number; shown: boolean; onHidden?: () => void; children: ReactNode }) {
  const [at] = useState(() => new Animated.Value(0));
  useEffect(() => slide(at, shown ? 1 : 0, shown ? undefined : onHidden), [at, shown, onHidden]);
  const translateY = at.interpolate({ inputRange: [0, 1], outputRange: [-index * STEP, 0] });
  // The first stays in sight: it is the card that was on top of the stack.
  const opacity = index === 0 ? 1 : at.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  return <Animated.View style={{ zIndex: 100 - index, opacity, transform: [{ translateY }] }}>{children}</Animated.View>;
}
