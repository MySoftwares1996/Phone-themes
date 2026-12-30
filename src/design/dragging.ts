import { PanResponder, type GestureResponderEvent, type PanResponderCallbacks, type PanResponderGestureState } from 'react-native';

/** The way (dp) a finger may have gone before its gesture is taken; what is beyond that was a quick swipe on a busy phone. */
const USUAL = 32;
/** A finger that lay still this long (ms) before it was lifted has thrown nothing. */
const RESTED = 80;

type Spot = { x: number; y: number; at: number };
const spotOf = ({ nativeEvent: n }: GestureResponderEvent): Spot | null =>
  n && Number.isFinite(n.pageX) && Number.isFinite(n.pageY) ? { x: n.pageX, y: n.pageY, at: Number(n.timestamp) || 0 } : null;

/**
 * `PanResponder.create` for whatever is swiped or thrown. React Native counts from where the gesture was taken, not from
 * where the finger came down. A busy phone, as one that has just been woken, tells of a quick swipe in one or two steps:
 * the first is spent on taking it, and the swipe then seemed not to have been made. Here all of its way counts, its speed is
 * known, and a finger that came to rest before it was lifted throws nothing.
 *
 * And React Native gives a gesture to whoever asks before it asks the one that has it: where that one keeps it, what was
 * begun with it is ended here as if it had been taken away (`onPanResponderTerminate`). It stayed begun for good before.
 */
export function dragging(config: PanResponderCallbacks) {
  let down: Spot | null = null;
  let last: Spot | null = null;
  let lost = { x: 0, y: 0 };
  let moved = false;
  const whole = (g: PanResponderGestureState): PanResponderGestureState => (lost.x || lost.y ? { ...g, dx: g.dx + lost.x, dy: g.dy + lost.y } : g);
  return PanResponder.create({
    ...config,
    onStartShouldSetPanResponderCapture: (e, g) => {
      down = spotOf(e);
      return config.onStartShouldSetPanResponderCapture?.(e, g) ?? false;
    },
    onPanResponderGrant: (e, g) => {
      last = spotOf(e);
      const way = down && last ? { x: last.x - down.x, y: last.y - down.y } : { x: 0, y: 0 };
      lost = Math.hypot(way.x, way.y) > USUAL ? way : { x: 0, y: 0 };
      moved = false;
      config.onPanResponderGrant?.(e, g);
    },
    onPanResponderMove: (e, g) => {
      moved = true;
      last = spotOf(e);
      config.onPanResponderMove?.(e, whole(g));
    },
    onPanResponderRelease: (e, g) => {
      const up = spotOf(e);
      let end = whole(g);
      if (!moved && end !== g && up && down) {
        // Told of in a single step: what comes with the way is still to be done, and how fast it was is known only from here.
        const took = Math.max(1, up.at - down.at);
        end = { ...end, vx: end.dx / took, vy: end.dy / took };
        config.onPanResponderMove?.(e, end);
      } else if (up && last && up.at - last.at > RESTED) end = { ...end, vx: 0, vy: 0 };
      config.onPanResponderRelease?.(e, end);
    },
    onPanResponderTerminate: (e, g) => config.onPanResponderTerminate?.(e, whole(g)),
    onPanResponderReject: (e, g) => (config.onPanResponderReject ?? config.onPanResponderTerminate)?.(e, whole(g)),
  });
}
