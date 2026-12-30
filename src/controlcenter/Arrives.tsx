import { createContext, use, useMemo, type ReactNode } from 'react';
import { Animated, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { reduceMotion } from '../design/motionPrefs';

/** How far a centre or the lock screen has come in, 0 to 1; none where there is no centre round it. */
export const Arrival = createContext<Animated.Value | null>(null);

/**
 * In a centre: whether each part of it is just now one picture for the phone, which is all that is moved. Grown from small
 * to large as they are, the soft shadows and lights on the glass had to be blurred anew for every single picture shown,
 * for each button by itself. Null where the parts are never made pictures of.
 */
export const AsPictures = createContext<boolean | null>(null);

/** Between which parts of the coming in each row unfolds: the lower ones later. The way ends softly, so all of these do. */
const ROWS = [[0, 0.82], [0.08, 0.87], [0.18, 0.91], [0.29, 0.94], [0.39, 0.96], [0.48, 0.975], [0.56, 0.985]] as const;

/** A picture ends at the edge of its part: this much more is taken in all round, for names and shadows that reach past it. */
const ROOM = 12;
/** What of a style says where the part lies among the others. The rest is how it is laid out inside. */
const PLACES = /^(flex|flexGrow|flexShrink|flexBasis|alignSelf|(min|max)?(width|height)|margin.*|position|top|left|right|bottom|zIndex)$/i;

const split = (style: StyleProp<ViewStyle>) => {
  const all = Object.entries(StyleSheet.flatten(style) ?? {});
  const of = (lies: boolean) => Object.fromEntries(all.filter(([name]) => PLACES.test(name) === lies)) as ViewStyle;
  return { lies: of(true), inside: { ...of(false), ...roomy.all } };
};

/**
 * A part of a centre that unfolds with the others as the centre comes: out of the top edge, grown to its size and a touch
 * past it, and spread out from the rows above. `order`: which row it is in, from the top; `side`: -1 comes from the left
 * edge, 1 from the right; `up`: it rises from below instead. What is put on the page later is simply there.
 */
export function Arrives({ order, side = 0, up = false, style, children }: { order: number; side?: number; up?: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const come = use(Arrival);
  const pictures = use(AsPictures);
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
  if (!look) return <View style={style}>{children}</View>;
  if (pictures === null) return <Animated.View style={[style, look]}>{children}</Animated.View>;
  const { lies, inside } = split(style);
  return (
    // The room round it lies over its neighbours, whose touches it must not take.
    <View pointerEvents="box-none" style={lies}>
      <Animated.View pointerEvents="box-none" renderToHardwareTextureAndroid={pictures} style={[inside, look]}>{children}</Animated.View>
    </View>
  );
}

const roomy = StyleSheet.create({ all: { flexGrow: 1, margin: -ROOM, padding: ROOM } });
