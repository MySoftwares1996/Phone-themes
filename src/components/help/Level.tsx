import { useEffect, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View, useWindowDimensions } from 'react-native';

import { slide } from '../../design/slide';
import { themed } from '../../pixel/md';
import { PAGE } from './ui';

/**
 * One page of Settings, over the one before it. It slides in from the right while that one moves aside and dims, as on
 * an iPhone; the one before stays as it was, so Back finds it where it was left. Without an `id` it is the first page,
 * which is simply there.
 */
export function Level({ id, top, covered, leaving, onGone, children }: {
  id?: string;
  /** The height of the status bar, left free. */
  top: number;
  /** Another page is over this one. */
  covered: boolean;
  leaving?: boolean;
  /** Runs once it has slid out. */
  onGone?: (id: string) => void;
  children: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const [at] = useState(() => new Animated.Value(id ? 0 : 1));
  const [aside] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!leaving) return slide(at, 1);
    const done = () => id && onGone?.(id);
    slide(at, 0, done);
    // In case the slide is cut short before it ends: the page must never be left on the screen.
    const late = setTimeout(done, 700);
    return () => clearTimeout(late);
  }, [at, leaving, id, onGone]);
  useEffect(() => slide(aside, covered ? 1 : 0), [aside, covered]);
  const shift = Animated.add(
    at.interpolate({ inputRange: [0, 1], outputRange: [width, 0] }),
    aside.interpolate({ inputRange: [0, 1], outputRange: [0, -width * 0.26] }),
  );
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, !!id && styles.edge, { transform: [{ translateX: shift }] }]}
      // A page under another one, or on its way out, is not there for a finger or a screen reader.
      pointerEvents={covered || leaving ? 'none' : 'auto'}
      importantForAccessibility={covered || leaving ? 'no-hide-descendants' : 'auto'}
    >
      <View style={[styles.page, { paddingTop: top }]}>{children}</View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.dim, { opacity: aside.interpolate({ inputRange: [0, 1], outputRange: [0, 0.12] }) }]} />
    </Animated.View>
  );
}

const styles = themed(() => ({
  page: { flex: 1, backgroundColor: PAGE },
  edge: { boxShadow: '-6px 0px 28px rgba(0,0,0,0.10)' },
  dim: { backgroundColor: '#000000' },
}));
