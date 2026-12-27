import { useEffect, useState } from 'react';
import { Animated, AppState, Easing, StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { wavePalette, type WavePalette } from './config';

/** The time the waves take to slide one period. */
const PASS_MS = 18000;

/** How far apart two crests are, in screen widths: the waves slide this far and start again. */
const PERIOD = 1.4;

/**
 * One wave line: a crest at 7% of the width, a trough at 85%, and the next crest a period on. Drawn wide enough to
 * slide one period without a seam, and closed along the foot of the screen.
 */
export function wavePath(w: number, h: number, crest: number, trough: number): string {
  const n = (v: number) => Math.round(v * 10) / 10;
  const top = n(h * crest);
  const low = n(h * trough);
  const start = n((0.07 - PERIOD) * w);
  let d = `M${start} ${top}`;
  for (let k = -1; k < 2; k++) {
    const x = (f: number) => n((k * PERIOD + f) * w);
    d += ` C${x(0.37)} ${top} ${x(0.55)} ${low} ${x(0.85)} ${low} C${x(1.13)} ${low} ${x(1.19)} ${top} ${x(1.47)} ${top}`;
  }
  return `${d} V${n(h)} H${start} Z`;
}

/** The light band and the dark water under it. */
function WaveArt({ width, height, palette }: { width: number; height: number; palette: WavePalette }) {
  return (
    <Svg width={width * (1 + PERIOD)} height={height} viewBox={`0 0 ${width * (1 + PERIOD)} ${height}`}>
      <Defs>
        <LinearGradient id="band" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0.35" stopColor={palette.band[0]} />
          <Stop offset="0.7" stopColor={palette.band[1]} />
        </LinearGradient>
        <LinearGradient id="deep" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0.6" stopColor={palette.deep[0]} />
          <Stop offset="1" stopColor={palette.deep[1]} />
        </LinearGradient>
      </Defs>
      <Path d={wavePath(width, height, 0.37, 0.555)} fill="url(#band)" />
      <Path d={wavePath(width, height, 0.62, 0.71)} fill="url(#deep)" />
    </Svg>
  );
}

/** The waves of a wallpaper, still or sliding slowly. */
export function Waves({ wallpaper, width, height, moving }: { wallpaper: { id: string; colors: readonly string[] }; width: number; height: number; moving: boolean }) {
  const [slide] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!moving) return;
    const loop = Animated.loop(Animated.timing(slide, { toValue: 1, duration: PASS_MS, easing: Easing.linear, useNativeDriver: true }));
    const run = (state: string) => (state === 'background' ? loop.stop() : loop.start());
    run(AppState.currentState ?? 'active');
    const sub = AppState.addEventListener('change', run);
    return () => {
      sub.remove();
      loop.stop();
    };
  }, [moving, slide]);
  return (
    <Animated.View pointerEvents="none" style={[styles.layer, { width: width * (1 + PERIOD), height, transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [0, -width * PERIOD] }) }] }]}>
      <WaveArt width={width} height={height} palette={wavePalette(wallpaper.id, wallpaper.colors)} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({ layer: { position: 'absolute', left: 0, top: 0 } });
