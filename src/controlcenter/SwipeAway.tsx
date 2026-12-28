import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Animated, PanResponder, useWindowDimensions } from 'react-native';

import { hapticLong } from '../haptics';
import { useLatest } from '../hooks/useLatest';

/** Whether the finger is on something with a sideways swipe of its own (a notification, the small shortcut pages). */
export const onCard = { now: false };

/** Slides with the finger and, pushed far or fast enough, off the side; then onClear is called. */
export function SwipeAway({ children, onClear }: { children: ReactNode; onClear: () => void }) {
  const { width } = useWindowDimensions();
  const [x] = useState(() => new Animated.Value(0));
  // Counts the times it was flung off, so that one the phone would not let go comes back into view.
  const [flung, setFlung] = useState(0);
  useEffect(
    () => () => {
      onCard.now = false;
    },
    [],
  );
  useEffect(() => {
    if (!flung) return;
    const id = setTimeout(() => Animated.spring(x, { toValue: 0, useNativeDriver: true }).start(), 1500);
    return () => clearTimeout(id);
  }, [flung, x]);
  // The lists redraw while a finger is down.
  const cleared = useLatest(onClear);
  const pan = useMemo(() => {
    const back = () => Animated.spring(x, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start();
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_e, g) => x.setValue(g.dx),
      onPanResponderRelease: (_e, g) => {
        if (Math.abs(g.dx) > width * 0.3 || (Math.abs(g.vx) > 0.9 && Math.abs(g.dx) > 40)) {
          hapticLong();
          Animated.timing(x, { toValue: (g.dx < 0 ? -1 : 1) * width, duration: 150, useNativeDriver: true }).start(() => {
            cleared();
            setFlung((n) => n + 1);
          });
        } else back();
      },
      onPanResponderTerminate: back,
    });
  }, [width, x, cleared]);
  const opacity = x.interpolate({ inputRange: [-width * 0.6, 0, width * 0.6], outputRange: [0.2, 1, 0.2], extrapolate: 'clamp' });
  const lifted = () => {
    onCard.now = false;
  };
  return (
    <Animated.View
      style={{ opacity, transform: [{ translateX: x }] }}
      onTouchStart={() => {
        onCard.now = true;
      }}
      onTouchEnd={lifted}
      onTouchCancel={lifted}
      {...pan.panHandlers}
    >
      {children}
    </Animated.View>
  );
}
