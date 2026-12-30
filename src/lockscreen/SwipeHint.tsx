import { useEffect, useState } from 'react';
import { Animated, AppState, Easing, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Text } from '../design/systemFont';

/** Whether the finger is past the point where letting go unlocks. Tells the hint when that changes. */
export class Crossing {
  private over = false;
  private told: ((over: boolean) => void) | null = null;
  /** True once each time the finger goes past it. */
  cross(over: boolean): boolean {
    if (over === this.over) return false;
    this.over = over;
    this.told?.(over);
    return over;
  }
  reset() {
    this.cross(false);
  }
  watch(told: (over: boolean) => void) {
    this.told = told;
    return () => {
      if (this.told === told) this.told = null;
    };
  }
}

const ROUND_MS = 2000;
/** The lower arrow leads by this part of a round, so that the light climbs. */
const LEAD = 0.11;
const STEPS = 24;
const ease = Easing.bezier(0.35, 0, 0.25, 1);
/** Up in a little under half of the round, and slowly back. */
const wave = (at: number) => (at < 0.45 ? ease(at / 0.45) : 1 - ease((at - 0.45) / 0.55));
const points = Array.from({ length: STEPS + 1 }, (_, i) => i / STEPS);
const waves = (behind: number) => points.map((p) => wave((p - behind + 1) % 1));

function Arrow({ turn, behind, still }: { turn: Animated.Value; behind: number; still: boolean }) {
  const [look] = useState(() => {
    const at = waves(behind);
    return {
      opacity: turn.interpolate({ inputRange: points, outputRange: at.map((v) => 0.3 + 0.7 * v) }),
      transform: [{ translateY: turn.interpolate({ inputRange: points, outputRange: at.map((v) => 3 - 6 * v) }) }],
    };
  });
  return (
    <Animated.View style={[styles.arrow, still ? styles.still : look]}>
      <Svg width={26} height={15} viewBox="-2 -2 26 15">
        {/* A little shade under it: it must be seen where the wallpaper is bright. */}
        <Path d="M3 9.3l8-6 8 6" stroke="rgba(0,0,0,0.28)" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <Path d="M3 8.5l8-6 8 6" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </Svg>
    </Animated.View>
  );
}

/**
 * "Swipe up to unlock" at the foot of the lock screen, every time: two arrows whose light climbs, and the words.
 * It goes up with the page under the finger. `still`: with Battery saver and "Remove animations".
 */
export function SwipeHint({ lift, crossing, still }: { lift: Animated.Value; crossing: Crossing; still: boolean }) {
  const [turn] = useState(() => new Animated.Value(0));
  const [past, setPast] = useState(false);
  const [shown, setShown] = useState(AppState.currentState !== 'background');
  useEffect(() => crossing.watch(setPast), [crossing]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setShown(s !== 'background'));
    return () => sub.remove();
  }, []);
  // Behind the home screen or a dark display nobody sees it: it rests then.
  useEffect(() => {
    if (still || !shown) return;
    // Android begins every round where the first one began: left in the middle, the arrows would jump each time.
    turn.setValue(0);
    const run = Animated.loop(Animated.timing(turn, { toValue: 1, duration: ROUND_MS, easing: Easing.linear, useNativeDriver: true }));
    run.start();
    return () => run.stop();
  }, [turn, still, shown]);
  const [page] = useState(() => ({
    opacity: lift.interpolate({ inputRange: [-390, -90], outputRange: [0, 1], extrapolate: 'clamp' }),
    transform: [{ translateY: lift }],
  }));
  return (
    <Animated.View pointerEvents="none" style={[styles.hint, page]}>
      <View style={styles.arrows}>
        <Arrow turn={turn} behind={LEAD} still={still} />
        <Arrow turn={turn} behind={0} still={still} />
      </View>
      <Text style={styles.words}>{past ? 'Let go to unlock' : 'Swipe up to unlock'}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  hint: { alignItems: 'center' },
  arrows: { alignItems: 'center', marginBottom: 2 },
  // One arrow to the next: 6 dp.
  arrow: { height: 15, marginBottom: -9 },
  still: { opacity: 0.9 },
  words: { marginTop: 9, color: '#fff', fontSize: 14, lineHeight: 18, fontWeight: '600', textShadowColor: 'rgba(0,0,0,0.45)', textShadowRadius: 4 },
});
