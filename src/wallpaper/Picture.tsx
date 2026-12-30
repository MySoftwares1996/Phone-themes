import { LinearGradient } from 'expo-linear-gradient';
import { memo, useEffect, useState } from 'react';
import { Animated, AppState, Easing, Image, StyleSheet, View, type ImageStyle, type StyleProp } from 'react-native';

import { useReady } from './Swap';
import { EDGE_BELOW, PICTURE_TALL, type Wallpaper } from './wallpapers';

/** Where a picture lies: see `placeOf`. */
export type Place = { width: number; height: number; left: number; top: number };

/**
 * One layer of a wallpaper, filling a box `width` wide. The front one is a picture with a clear background: what is
 * under it shows round it; `edge` is its top alone, for over the clock. `dim` darkens its shape alone, not what is under it.
 */
export const Layer = memo(function Layer({ of, layer, width, dim = 0 }: { of: Wallpaper; layer: 'back' | 'front' | 'edge'; width: number; dim?: number }) {
  const from = layer === 'back' ? 0 : of.cut;
  const to = layer === 'edge' ? of.crest + EDGE_BELOW : PICTURE_TALL;
  const at: StyleProp<ImageStyle> = { position: 'absolute', left: 0, top: from * width, width, height: (to - from) * width };
  const source = of[layer];
  const ready = useReady();
  return (
    <>
      <Image source={source} onLoad={ready} fadeDuration={0} resizeMode="stretch" style={at} />
      {dim > 0 && <Image source={source} fadeDuration={0} resizeMode="stretch" style={[at, { tintColor: '#000000', opacity: dim }]} />}
    </>
  );
});

/** A whole wallpaper, still, at its place on the page it fills. */
export const Picture = memo(function Picture({ of, place }: { of: Wallpaper; place: Place }) {
  return (
    <View style={[StyleSheet.absoluteFill, styles.clip]} pointerEvents="none">
      <LinearGradient colors={of.colors} style={StyleSheet.absoluteFill} />
      <View style={[styles.at, place]}>
        <Layer of={of} layer="back" width={place.width} />
        <Layer of={of} layer="front" width={place.width} />
      </View>
    </View>
  );
});

/** Small, for lists: the picture as it hangs on a phone of this shape. */
export const Small = memo(function Small({ of, width, height }: { of: Wallpaper; width: number; height: number }) {
  const wide = Math.max(width, height / PICTURE_TALL);
  const tall = wide * PICTURE_TALL;
  return (
    <View style={{ width, height, overflow: 'hidden', backgroundColor: of.colors[1] }}>
      <Image source={of.small} fadeDuration={0} style={{ position: 'absolute', left: (width - wide) / 2, top: (height - tall) / 2, width: wide, height: tall }} />
    </View>
  );
});

/** How far the back layer drifts, in dp; the front one goes a little further, the other way. */
const DRIFT = 5;
const DRIFT_MS = 9000;

/**
 * The slow movement of a wallpaper: there and back again, for as long as the page is in front. Both layers follow the
 * one value, so they never fall out of step.
 */
export function useDrift(moving: boolean) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!moving) return;
    const leg = (toValue: number, duration: number) => Animated.timing(t, { toValue, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true });
    let loop: Animated.CompositeAnimation | null = null;
    const run = (state: string) => {
      if (state === 'background') {
        loop?.stop();
        loop = null;
      } else if (!loop) {
        // Sideways from the middle once, and from there to and fro.
        loop = Animated.sequence([leg(1, DRIFT_MS / 2), Animated.loop(Animated.sequence([leg(-1, DRIFT_MS), leg(1, DRIFT_MS)]), { iterations: -1, resetBeforeIteration: false })]);
        loop.start();
      }
    };
    run(AppState.currentState ?? 'active');
    const sub = AppState.addEventListener('change', run);
    return () => {
      sub.remove();
      loop?.stop();
    };
  }, [moving, t]);
  const [parts] = useState(() => {
    const by = (far: number) => t.interpolate({ inputRange: [-1, 1], outputRange: [-far, far] });
    return {
      back: [{ translateX: by(-DRIFT) }, { translateY: by(DRIFT * 0.4) }],
      front: [{ translateX: by(DRIFT * 1.4) }, { translateY: by(-DRIFT * 0.6) }],
    };
  });
  return parts;
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  at: { position: 'absolute' },
});
