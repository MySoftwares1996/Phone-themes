import { createContext, use, useMemo, type ReactNode } from 'react';
import { Animated, View, type StyleProp, type ViewStyle } from 'react-native';

import { reduceMotion } from '../design/motionPrefs';

/** How far a centre or the lock screen has come in, 0 to 1; none where there is no centre round it. */
export const Arrival = createContext<Animated.Value | null>(null);

/** Between which parts of the coming in each row unfolds: the lower ones later. The way ends softly, so all of these do. */
const ROWS = [[0, 0.82], [0.08, 0.87], [0.18, 0.91], [0.29, 0.94], [0.39, 0.96], [0.48, 0.975], [0.56, 0.985]] as const;

/**
 * A part of a centre that unfolds with the others as the centre comes: out of the top edge, grown to its size and a touch
 * past it, and spread out from the rows above. `order`: which row it is in, from the top; `side`: -1 comes from the left
 * edge, 1 from the right; `up`: it rises from below instead. What is put on the page later is simply there.
 */
export function Arrives({ order, side = 0, up = false, style, children }: { order: number; side?: number; up?: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const come = use(Arrival);
  const row = Math.min(order, ROWS.length - 1);
  const look = useMemo(() => {
    if (!come || reduceMotion()) return undefined;
    const [from, till] = ROWS[row];
    const past = from + (till - from) * 0.86;
    const to = (range: number[], values: number[]) => come.interpolate({ inputRange: range, outputRange: values, extrapolate: 'clamp' });
    return {
      opacity: to([from, from + (till - from) * 0.55], [0, 1]),
      transform: [
        { translateY: to([from, till], [(up ? 1 : -1) * (40 + row * 11), 0]) },
        { translateX: to([from, till], [side * 26, 0]) },
        { scale: to([from, past, till], [0.8, 1.02, 1]) },
      ],
    };
  }, [come, row, side, up]);
  return look ? <Animated.View style={[style, look]}>{children}</Animated.View> : <View style={style}>{children}</View>;
}
