import { useMemo, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, useWindowDimensions } from 'react-native';
import { dragging } from '../design/dragging';

import { feel } from '../design/feel';
import { reduceMotion } from '../design/motionPrefs';
import { RESTS, soft } from '../design/soft';
import { useLatest } from '../hooks/useLatest';

/** Let go this far up (a part of its height) or flicked, it is closed; pulled down this far (dp), it is locked or unlocked. */
const FAR = 0.17;
const FLICK = 0.45;
const DOWN = 52;

/** The gesture itself: moves `y` with the finger. A locked card can be pulled up only a little; down, every one gives less and less. */
function pulling(y: Animated.Value, height: number, screen: number, locked: boolean, close: () => void, lock: () => void) {
  let past = false;
  const back = () => {
    if (reduceMotion()) return y.setValue(0);
    Animated.spring(y, { ...soft(13), ...RESTS, toValue: 0 }).start();
  };
  const place = (dy: number) => (dy > 0 ? 96 * (1 - 1 / ((dy * 0.9) / 96 + 1)) : locked ? dy / 5 : dy);
  const far = (dy: number, vy: number) => 
    // Flicked back at the end, it was thought better of.
    dy > 0 ? place(dy) >= DOWN && vy > -FLICK : !locked && ((dy < -height * FAR && vy < FLICK) || (vy < -FLICK && dy < -24));
  return dragging({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx) * 1.3,
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_, g) => {
      y.setValue(place(g.dy));
      const now = far(g.dy, 0);
      if (now !== past) feel(now ? 'past' : 'back');
      past = now;
    },
    onPanResponderRelease: (_, g) => {
      past = false;
      if (!far(g.dy, g.vy)) return back();
      if (g.dy > 0) {
        lock();
        return back();
      }
      if (reduceMotion()) return close();
      Animated.spring(y, { ...soft(10), restDisplacementThreshold: 40, restSpeedThreshold: 400, toValue: -screen, velocity: g.vy * 1000 }).start(() => close());
    },
    onPanResponderTerminate: back,
  });
}

/** A card of the recent apps: thrown up it is closed, pulled down it is locked. Sideways the row moves. */
export function RecentCard({ children, height, locked, onClose, onLock }: { children: ReactNode; height: number; locked: boolean; onClose: () => void; onLock: () => void }) {
  const { height: screen } = useWindowDimensions();
  const [y] = useState(() => new Animated.Value(0));
  const close = useLatest(onClose);
  const lock = useLatest(onLock);
  const pan = useMemo(() => pulling(y, height, screen, locked, close, lock), [y, height, screen, locked, close, lock]);
  return (
    <Animated.View
      {...pan.panHandlers}
      style={[styles.card, { transform: [{ translateY: y }], opacity: y.interpolate({ inputRange: [-height, 0], outputRange: [0.2, 1], extrapolate: 'clamp' }) }]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({ card: { flexGrow: 0 } });
