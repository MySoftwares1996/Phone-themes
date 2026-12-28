import { useEffect, useState, type ReactNode } from 'react';
import { Animated, useWindowDimensions } from 'react-native';

import { slide } from '../../design/slide';

/**
 * A page inside Settings slides in from the side, as on an iPhone, and out again when `leaving` is set (then `onGone`
 * runs once it has left). Still, with "Remove animations".
 */
export function Push({ children, leaving, onGone }: { children: ReactNode; leaving?: boolean; onGone?: () => void }) {
  const { width } = useWindowDimensions();
  const [at] = useState(() => new Animated.Value(0));
  useEffect(() => slide(at, 1), [at]);
  useEffect(() => {
    if (!leaving) return;
    // A fallback, in case the slide is cut short before it ends: the page must never be left stuck on the screen.
    const fallback = setTimeout(() => onGone?.(), 450);
    slide(at, 0, () => {
      clearTimeout(fallback);
      onGone?.();
    });
    return () => clearTimeout(fallback);
  }, [leaving, at, onGone]);
  return (
    <Animated.View style={{ flex: 1, opacity: at, transform: [{ translateX: at.interpolate({ inputRange: [0, 1], outputRange: [width * 0.35, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}
