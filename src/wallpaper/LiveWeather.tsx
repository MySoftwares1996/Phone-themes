import { memo, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, StyleSheet, useWindowDimensions, View, type ImageSourcePropType } from 'react-native';

import { reduceMotion } from '../design/motionPrefs';
import { usePowerSave } from '../hooks/powerSave';
import { useSheetMoves, type SheetController } from '../hooks/useHomeSheets';
import { useKept } from '../settings/kept';
import { useWeather } from '../widgets/useWidgetData';

export type Sky = 'sun' | 'stars' | 'few' | 'clouds' | 'fog' | 'drizzle' | 'rain' | 'snow';
/** What the sky shows, by the weather's WMO code. */
export function skyOf(code: number, day = true): Sky {
  if (code <= 1) return day ? 'sun' : 'stars';
  if (code === 2) return 'few';
  if (code === 3) return 'clouds';
  if (code <= 48) return 'fog';
  if (code <= 57) return 'drizzle';
  if (code <= 67) return 'rain';
  if (code <= 77) return 'snow';
  if (code <= 82) return 'rain';
  return code <= 86 ? 'snow' : 'rain';
}

const ART = {
  rain: require('../../assets/weather/rain.webp') as ImageSourcePropType,
  snow: require('../../assets/weather/snow.webp') as ImageSourcePropType,
  cloud: require('../../assets/weather/cloud.webp') as ImageSourcePropType,
  glow: require('../../assets/weather/glow.webp') as ImageSourcePropType,
  stars: require('../../assets/weather/stars.webp') as ImageSourcePropType,
};

/** It moves for so long after each return to the home screen, then it stands still: the battery's sake. */
const MOVES_MS = 30_000;
/** A reading older than this says nothing about the sky now. */
const OLD_MS = 3 * 3600_000;

/** From 0 to 1 again and again (or there and back), and from where it stood when it goes on. */
function useTurn(moving: boolean, ms: number, back = false) {
  const [turn] = useState(() => new Animated.Value(0));
  const at = useRef(0);
  useEffect(() => {
    if (!moving) return;
    let gone = false;
    const to = (toValue: number, duration: number) => Animated.timing(turn, { toValue, duration, easing: back ? Easing.inOut(Easing.sin) : Easing.linear, useNativeDriver: true, isInteraction: false });
    to(1, Math.max(200, ms * (1 - at.current))).start(({ finished }) => {
      if (!finished || gone) return;
      if (back) Animated.loop(Animated.sequence([to(0, ms), to(1, ms)])).start();
      else {
        turn.setValue(0);
        Animated.loop(to(1, ms)).start();
      }
    });
    return () => {
      gone = true;
      turn.stopAnimation((v) => (at.current = Math.max(0, Math.min(0.98, v))));
    };
  }, [moving, ms, back, turn]);
  return turn;
}

/** Rain or snow: one picture twice, one above the other, that goes down by its own height. */
function Falls({ art, tall, wide, ms, opacity, tilt = '0deg', moving }: { art: ImageSourcePropType; tall: number; wide: number; ms: number; opacity: number; tilt?: string; moving: boolean }) {
  const turn = useTurn(moving, ms);
  const one = { width: wide, height: tall };
  return (
    <View style={[styles.at, { left: -wide * 0.15, top: -tall * 0.1, opacity, transform: [{ rotate: tilt }] }]}>
      <Animated.View renderToHardwareTextureAndroid style={{ transform: [{ translateY: turn.interpolate({ inputRange: [0, 1], outputRange: [-tall, 0] }) }] }}>
        <Animated.Image source={art} resizeMode="stretch" fadeDuration={0} style={one} />
        <Animated.Image source={art} resizeMode="stretch" fadeDuration={0} style={one} />
      </Animated.View>
    </View>
  );
}

/** A cloud, the sun's light or the stars: slowly to one side and back, or stronger and weaker. */
function Floats({ art, box, ms, by = 0, from, to, tint, moving }: { art: ImageSourcePropType; box: { left: number; top: number; width: number; height: number }; ms: number; by?: number; from: number; to: number; tint?: string; moving: boolean }) {
  const turn = useTurn(moving, ms, true);
  return (
    <Animated.Image
      source={art}
      resizeMode="stretch"
      fadeDuration={0}
      style={[styles.at, box, !!tint && { tintColor: tint }, { opacity: turn.interpolate({ inputRange: [0, 1], outputRange: [from, to] }), transform: [{ translateX: turn.interpolate({ inputRange: [0, 1], outputRange: [-by, by] }) }] }]}
    />
  );
}

export const WeatherArt = memo(function WeatherArt({ sky, moving }: { sky: Sky; moving: boolean }) {
  const { width: w, height: h } = useWindowDimensions();
  const cloud = (left: number, top: number, size: number, ms: number, from: number, to: number) => (
    <Floats key={`${left}${top}`} art={ART.cloud} box={{ left: w * left, top: h * top, width: w * size, height: w * size * 0.5 }} ms={ms} by={w * 0.09} from={from} to={to} moving={moving} />
  );
  const fall = { moving, wide: w * 1.3, tall: h * 1.2 };
  switch (sky) {
    case 'sun':
      return <Floats art={ART.glow} box={{ left: w * 0.3, top: -w * 0.5, width: w * 1.2, height: w * 1.2 }} ms={6000} by={6} from={0.7} to={1} tint="#FFEBC2" moving={moving} />;
    case 'stars':
      return (
        <>
          <Floats art={ART.stars} box={{ left: 0, top: 0, width: w, height: w * 0.93 }} ms={3200} from={0.35} to={0.9} moving={moving} />
          <Floats art={ART.stars} box={{ left: -w * 0.2, top: w * 0.15, width: w * 1.3, height: w * 1.2 }} ms={4700} from={0.6} to={0.2} moving={moving} />
        </>
      );
    case 'few':
      return <>{[cloud(-0.2, 0.06, 0.8, 16000, 0.45, 0.6), cloud(0.55, 0.2, 0.6, 21000, 0.35, 0.5)]}</>;
    case 'clouds':
      return <>{[cloud(-0.3, 0.02, 1.05, 18000, 0.5, 0.62), cloud(0.4, 0.1, 0.9, 23000, 0.42, 0.55), cloud(-0.1, 0.24, 0.8, 27000, 0.28, 0.4)]}</>;
    case 'fog':
      return <>{[cloud(-0.5, 0.18, 1.9, 22000, 0.3, 0.45), cloud(-0.3, 0.45, 1.8, 27000, 0.25, 0.4), cloud(-0.6, 0.66, 2, 31000, 0.22, 0.34)]}</>;
    case 'drizzle':
    case 'rain':
      return (
        <>
          <View style={[StyleSheet.absoluteFill, styles.dim]} />
          {cloud(-0.35, -0.05, 1.3, 21000, 0.25, 0.35)}
          <Falls art={ART.rain} {...fall} ms={1500} opacity={0.35} tilt="7deg" />
          {sky === 'rain' && <Falls art={ART.rain} moving={moving} wide={w * 1.8} tall={h * 1.7} ms={1350} opacity={0.42} tilt="7deg" />}
        </>
      );
    case 'snow':
      return (
        <>
          <Falls art={ART.snow} {...fall} wide={w * 1.1} ms={21000} opacity={0.55} />
          <Falls art={ART.snow} {...fall} wide={w * 1.9} tall={h * 1.9} ms={22000} opacity={0.75} tilt="3deg" />
        </>
      );
  }
});

/** The weather outside, softly over the home screen's wallpaper. `seen`: nothing lies over the home screen. */
export const LiveWeather = memo(function LiveWeather({ seen, sheet }: { seen: boolean; sheet: SheetController }) {
  const on = useKept('liveWeather') !== 'off';
  return on ? <Sees seen={seen} sheet={sheet} /> : null;
});

function Sees({ seen, sheet }: { seen: boolean; sheet: SheetController }) {
  const { state } = useWeather(seen);
  const saving = usePowerSave();
  const swiped = useSheetMoves(sheet);
  const [front, setFront] = useState(AppState.currentState !== 'background');
  const [rested, setRested] = useState(false);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setFront(s === 'active'));
    return () => sub.remove();
  }, []);
  const live = seen && front && !saving && !reduceMotion();
  useEffect(() => {
    if (!live) return;
    const t = setTimeout(() => setRested(true), MOVES_MS);
    return () => {
      clearTimeout(t);
      setRested(false);
    };
  }, [live]);
  const weather = state.kind === 'ready' ? state.weather : null;
  // Looked at again with each reading and each return to the home screen; no clock of its own.
  // eslint-disable-next-line react-hooks/purity
  if (!weather || Date.now() - weather.at > OLD_MS) return null;
  return (
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, styles.clip]}>
      <WeatherArt sky={skyOf(weather.code, weather.day)} moving={live && !rested && !swiped} />
    </View>
  );
}

const styles = StyleSheet.create({
  at: { position: 'absolute' },
  clip: { overflow: 'hidden' },
  dim: { backgroundColor: 'rgba(16,24,40,0.14)' },
});
