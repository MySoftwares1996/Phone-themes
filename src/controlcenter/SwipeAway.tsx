import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Animated, PanResponder, useWindowDimensions } from 'react-native';

import { reduceMotion } from '../design/motionPrefs';
import { TextInput } from '../design/systemFont';
import { hapticLong } from '../haptics';
import { useLatest } from '../hooks/useLatest';
import { isAcross } from './row';

/**
 * Whether the finger came down on a notification. The panel says no as every touch begins and the notification, asked
 * after it, says yes: on the first page a swipe to the right leads nowhere, so there it is the notification's own.
 */
export const onCard = { now: false };

/** Let go beyond this part of the screen's width it is cleared, or sooner when flicked (in dp a millisecond). */
const FAR = 0.3;
const FLICK = 0.5;
/** A finger that lay still this long (ms) before it was lifted has thrown nothing. */
const RESTED = 60;

/** The gesture itself: moves `x` with the finger, and calls `off` once it has gone off the side. */
function swiping(x: Animated.Value, width: number, off: () => void) {
  let down = { x: 0, at: 0 };
  let side = 1;
  let movedAt = 0;
  const back = () => Animated.spring(x, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
  return PanResponder.create({
    onStartShouldSetPanResponderCapture: ({ nativeEvent }) => {
      onCard.now = true;
      down = { x: nativeEvent.pageX, at: nativeEvent.timestamp };
      return false;
    },
    // Not while an answer is being typed: a finger that moves the cursor must not clear what was written.
    onMoveShouldSetPanResponder: (_, g) => {
      if (!isAcross(g.dx, g.dy) || TextInput.State.currentlyFocusedInput()) return false;
      side = Math.sign(g.dx);
      return true;
    },
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      movedAt = Date.now();
    },
    onPanResponderMove: (_, g) => {
      movedAt = Date.now();
      // Only to the side it began to.
      x.setValue(side * Math.max(0, side * g.dx));
    },
    onPanResponderRelease: ({ nativeEvent }, g) => {
      const far = side * (nativeEvent.pageX - down.x);
      // A busy phone tells of a quick flick in a single step, spent on taking it: how fast it was is then only known here.
      const speed = Date.now() - movedAt > RESTED ? 0 : g.dx === 0 ? far / Math.max(1, nativeEvent.timestamp - down.at) : side * g.vx;
      if (speed < -FLICK || !(far > width * FAR || (speed > FLICK && far > 30))) return back();
      hapticLong();
      if (reduceMotion()) return off();
      Animated.timing(x, { toValue: side * width, duration: 150, useNativeDriver: true }).start(off);
    },
    onPanResponderTerminate: back,
  });
}

/** Slides with the finger and, pushed far or fast enough, off the side; then `onClear` is called. */
export function SwipeAway({ children, onClear }: { children: ReactNode; onClear: () => void }) {
  const { width } = useWindowDimensions();
  const [x] = useState(() => new Animated.Value(0));
  // Counts the times it was flung off, so that one the phone would not let go comes back into view.
  const [flung, setFlung] = useState(0);
  useEffect(() => {
    if (!flung) return;
    const id = setTimeout(() => Animated.spring(x, { toValue: 0, useNativeDriver: true }).start(), 1500);
    return () => clearTimeout(id);
  }, [flung, x]);
  // The list is drawn again while a finger is down.
  const off = useLatest(() => {
    onClear();
    setFlung((n) => n + 1);
  });
  const pan = useMemo(() => swiping(x, width, off), [x, width, off]);
  const opacity = x.interpolate({ inputRange: [-width * 0.7, 0, width * 0.7], outputRange: [0.15, 1, 0.15], extrapolate: 'clamp' });
  return (
    <Animated.View style={{ opacity, transform: [{ translateX: x }] }} {...pan.panHandlers}>
      {children}
    </Animated.View>
  );
}
