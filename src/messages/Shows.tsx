import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Text } from '../design/systemFont';
import { reduceMotion } from '../design/motionPrefs';

export type Show = 'slam' | 'loud' | 'gentle' | 'balloons' | 'confetti';
export const SHOWS: { key: Show; label: string }[] = [
  { key: 'slam', label: 'Slam' },
  { key: 'loud', label: 'Loud' },
  { key: 'gentle', label: 'Gentle' },
  { key: 'balloons', label: 'Balloons' },
  { key: 'confetti', label: 'Confetti' },
];
export const isLarge = (s: Show | null) => s === 'balloons' || s === 'confetti';

const COLORS = ['#FF3B30', '#FF9500', '#FFCC00', '#34C759', '#0A7CFF', '#AF52DE', '#FF2D8A'];
const LASTS_MS = { balloons: 4200, confetti: 3000 };
const COUNT = { balloons: 11, confetti: 64 };

/** Over the whole chat, once, and never in the way of a finger. One clock moves all the pieces. */
export function LargeShow({ show, onEnd }: { show: 'balloons' | 'confetti'; onEnd: () => void }) {
  const { width, height } = useWindowDimensions();
  const [v] = useState(() => new Animated.Value(0));
  const pieces = useMemo(() => Array.from({ length: COUNT[show] }, (_, i) => ({ i, r: Array.from({ length: 7 }, Math.random) })), [show]);
  useEffect(() => {
    if (reduceMotion()) return onEnd();
    const move = Animated.timing(v, { toValue: 1, duration: LASTS_MS[show], easing: Easing.linear, useNativeDriver: true });
    move.start(({ finished }) => finished && onEnd());
    return () => move.stop();
    // Once for each show.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 80 }]}>
      {pieces.map(({ i, r }) => {
        if (show === 'balloons') {
          const size = 54 + r[0] * 34;
          const late = r[1] * 0.35;
          return (
            <Animated.View key={i} style={{ position: 'absolute', left: r[2] * (width - size), top: height, transform: [
              { translateY: v.interpolate({ inputRange: [late, late + 0.65], outputRange: [0, -height - size * 2.4], extrapolate: 'clamp' }) },
              { translateX: v.interpolate({ inputRange: [late, late + 0.2, late + 0.45, late + 0.65], outputRange: [0, 16 * (r[3] - 0.5), -26 * (r[3] - 0.5), 20 * (r[4] - 0.5)], extrapolate: 'clamp' }) },
            ] }}>
              <View style={{ width: size, height: size * 1.2, borderRadius: size / 2, backgroundColor: COLORS[i % COLORS.length], opacity: 0.92 }}>
                <View style={{ position: 'absolute', left: size * 0.2, top: size * 0.16, width: size * 0.2, height: size * 0.32, borderRadius: size * 0.1, backgroundColor: 'rgba(255,255,255,0.5)', transform: [{ rotate: '24deg' }] }} />
              </View>
              <View style={{ alignSelf: 'center', width: 1.2, height: size * 0.9, backgroundColor: 'rgba(120,120,128,0.6)' }} />
            </Animated.View>
          );
        }
        const x = (r[0] - 0.5) * width * 1.25;
        const up = -height * (0.28 + r[1] * 0.36);
        return (
          <Animated.View key={i} style={{ position: 'absolute', left: width / 2, top: height * 0.6, width: 6 + r[2] * 5, height: 9 + r[3] * 6, borderRadius: 2, backgroundColor: COLORS[i % COLORS.length], transform: [
            { translateX: v.interpolate({ inputRange: [0, 0.12, 0.3, 1], outputRange: [0, x * 0.55, x * 0.85, x] }) },
            { translateY: v.interpolate({ inputRange: [0, 0.1, 0.25, 0.4, 0.7, 1], outputRange: [0, up * 0.72, up, up * 0.86, height * 0.1, height * 0.62] }) },
            { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${(r[4] - 0.5) * 2600}deg`] }) },
            { rotateX: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${r[5] * 1800}deg`] }) },
          ] }} />
        );
      })}
    </View>
  );
}

/** How a bubble with a show of its own arrives. */
export function useArrival(show: Show | null, fresh: boolean) {
  const [v] = useState(() => new Animated.Value(fresh && !reduceMotion() ? 0 : 1));
  useEffect(() => {
    if (!fresh || reduceMotion()) return;
    const move =
      show === 'slam' ? Animated.timing(v, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true })
      : show === 'loud' ? Animated.timing(v, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true })
      : show === 'gentle' ? Animated.timing(v, { toValue: 1, duration: 1500, easing: Easing.inOut(Easing.quad), useNativeDriver: true })
      : Animated.spring(v, { toValue: 1, tension: 70, friction: 9, useNativeDriver: true });
    move.start();
    // Once, as it comes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const between = (inputRange: number[], outputRange: number[]) => v.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
  if (show === 'slam') return { opacity: between([0, 0.4, 1], [0, 1, 1]), transform: [{ scale: between([0, 0.55, 0.75, 1], [2.4, 0.92, 1.04, 1]) }] };
  if (show === 'loud') return { opacity: between([0, 0.1, 1], [0, 1, 1]), transform: [{ scale: between([0, 0.25, 0.7, 1], [0.6, 1.5, 1.5, 1]) }, { rotate: v.interpolate({ inputRange: [0, 0.25, 0.35, 0.45, 0.55, 0.65, 1], outputRange: ['0deg', '0deg', '-4deg', '4deg', '-4deg', '0deg', '0deg'] }) }] };
  if (show === 'gentle') return { opacity: between([0, 0.35, 1], [0, 0.75, 1]), transform: [{ scale: between([0, 0.45, 1], [0.42, 0.5, 1]) }] };
  // Blooms out of its own lower corner; the little past the end is part of it.
  return { opacity: between([0, 0.5, 1], [0, 1, 1]), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [34, 0] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1] }) }] };
}

export const Large = ({ text, color }: { text: string; color: string }) => <Text style={{ fontSize: 46, lineHeight: 58, color }}>{text}</Text>;
