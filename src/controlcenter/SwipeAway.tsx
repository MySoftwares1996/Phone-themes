import { useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Animated, PanResponder, useWindowDimensions } from 'react-native';

import { feel } from '../design/feel';
import { reduceMotion } from '../design/motionPrefs';
import { firm } from '../design/pace';
import { RESTS, soft } from '../design/soft';
import { TextInput } from '../design/systemFont';
import { useLatest } from '../hooks/useLatest';
import { columnOf } from './lying';
import { isAcross } from './row';
import { RowLeaves } from './SoftList';

/**
 * Whether the finger came down on a notification. The panel says no as every touch begins and the notification, asked
 * after it, says yes: on the first page a swipe to the right leads nowhere, so there it is the notification's own. `goes`: it
 * moves with the finger, and keeps it whichever way that goes on.
 */
export const onCard = { now: false, goes: false };

/** Let go beyond this part of its width it is cleared, or sooner when flicked (in dp a millisecond). */
const FAR = 0.24;
const FLICK = 0.4;
/** A finger that lay still this long (ms) before it was lifted has thrown nothing. */
const RESTED = 60;
/** How firmly it is drawn off the side, and back to its place. */
const GOES = 9;
const RETURNS = 12;

/** Back to its place from `at`, with the speed the finger had, but no more than it can lose on the way: it never swings past. */
const back = (x: Animated.Value, at = 0, speed = 0) => {
  if (reduceMotion()) return x.setValue(0);
  const velocity = speed * at < 0 ? Math.sign(speed) * Math.min(Math.abs(speed), firm(RETURNS) * Math.abs(at)) : speed;
  Animated.spring(x, { ...soft(RETURNS), ...RESTS, toValue: 0, velocity }).start();
};

/** The gesture itself: moves `x` with the finger, and calls `off` as it is let go to go off the side. */
function swiping(x: Animated.Value, width: number, off: () => void, toRight: boolean) {
  let down = { x: 0, at: 0 };
  let side = 1;
  let movedAt = 0;
  let native = false;
  // Far enough to be cleared: felt in the hand, and again when it is taken back.
  let past = false;
  const goes = (far: boolean) => {
    if (far !== past) feel(far ? 'past' : 'back');
    past = far;
  };
  return PanResponder.create({
    onStartShouldSetPanResponderCapture: ({ nativeEvent }) => {
      onCard.now = true;
      down = { x: nativeEvent.pageX, at: nativeEvent.timestamp };
      return false;
    },
    // Not while an answer is being typed: a finger that moves the cursor must not clear what was written.
    onMoveShouldSetPanResponder: (_, g) => {
      if (!isAcross(g.dx, g.dy) || (toRight && g.dx < 0) || TextInput.State.currentlyFocusedInput()) return false;
      side = Math.sign(g.dx);
      return true;
    },
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      onCard.goes = true;
      movedAt = Date.now();
      past = false;
      if (reduceMotion()) return;
      x.stopAnimation();
      // From here on the phone itself moves it, under the finger too: nothing is drawn again for that.
      if (!native) Animated.timing(x, { toValue: 0, duration: 0, useNativeDriver: true }).start();
      native = true;
      // Caught on its way back, it goes on from where it is.
      x.extractOffset();
    },
    onPanResponderMove: (_, g) => {
      movedAt = Date.now();
      // Only to the side it began to.
      x.setValue(side * Math.max(0, side * g.dx));
      goes(side * g.dx > width * FAR);
    },
    onPanResponderRelease: ({ nativeEvent }, g) => {
      onCard.goes = false;
      const far = side * (nativeEvent.pageX - down.x);
      x.flattenOffset();
      // A busy phone tells of a quick flick in a single step, spent on taking it: how fast it was is then only known here.
      const speed = Date.now() - movedAt > RESTED ? 0 : g.dx === 0 ? far / Math.max(1, nativeEvent.timestamp - down.at) : side * g.vx;
      if (speed < -FLICK || !(far > width * FAR || (speed > FLICK && far > 24))) return back(x, side * Math.max(0, side * g.dx), side * speed * 1000);
      if (reduceMotion()) x.setValue(side * width);
      // On with the finger's own speed, and softly away. The gap closes meanwhile.
      else Animated.spring(x, { ...soft(GOES), restDisplacementThreshold: 8, restSpeedThreshold: 40, toValue: side * width * 1.08, velocity: side * Math.max(0, speed) * 1000 }).start();
      goes(true);
      off();
    },
    onPanResponderTerminate: () => {
      onCard.goes = false;
      x.flattenOffset();
      back(x);
    },
  });
}

/** Slides with the finger and, pushed far or fast enough, off the side: `onClear` is called as it is let go. `toRight`: not to the left. */
export function SwipeAway({ children, onClear, toRight = false }: { children: ReactNode; onClear: () => void; toRight?: boolean }) {
  const width = columnOf(useWindowDimensions().width);
  const [x] = useState(() => new Animated.Value(0));
  // Counts the times it was thrown off, so that one the phone would not let go comes back into view: one that is still in
  // the list then, never one that is only waiting to be left out (a busy phone takes its time for that).
  const [thrown, setThrown] = useState(0);
  const leaves = useContext(RowLeaves);
  useEffect(() => {
    if (!thrown || leaves) return;
    const id = setTimeout(() => back(x), 1500);
    return () => clearTimeout(id);
  }, [thrown, leaves, x]);
  // The list is drawn again while a finger is down.
  const off = useLatest(() => {
    onClear();
    setThrown((n) => n + 1);
  });
  const pan = useMemo(() => swiping(x, width, off, toRight), [x, width, off, toRight]);
  const look = useMemo(
    () => ({ opacity: x.interpolate({ inputRange: [-width * 0.9, -width * 0.12, width * 0.12, width * 0.9], outputRange: [0, 1, 1, 0], extrapolate: 'clamp' }), transform: [{ translateX: x }] }),
    [x, width],
  );
  return (
    <Animated.View style={look} {...pan.panHandlers}>
      {children}
    </Animated.View>
  );
}
