import { LinearGradient } from 'expo-linear-gradient';
import { memo, useEffect, useState } from 'react';
import { Animated, AppState, Easing, Image, StyleSheet, View, useWindowDimensions } from 'react-native';

/**
 * Horizontal scroll of the home pages, in dp. The home pages write it while
 * swiping; the live wallpaper slides a little with it, for depth.
 */
export const homeScroll = new Animated.Value(0);

type Colors = [string, string, ...string[]];

function withAlpha(color: string, alpha: number) {
  if (color.startsWith('#') && color.length === 7) {
    const n = parseInt(color.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
  }
  return color;
}

/** A soft glow: stacked circles, so there is no hard edge. */
function Glow({ size, color, alpha }: { size: number; color: string; alpha: number }) {
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {Array.from({ length: 9 }, (_, i) => 1 - i * 0.1).map((f) => (
        <View
          key={f}
          style={{
            position: 'absolute',
            width: size * f,
            height: size * f,
            borderRadius: (size * f) / 2,
            backgroundColor: withAlpha(color, alpha / 3),
          }}
        />
      ))}
    </View>
  );
}

type BlobSpec = { left: number; top: number; size: number; dx: number; dy: number; scale: number; ms: number; color: string; alpha: number };

function Blob({ spec, running }: { spec: BlobSpec; running: boolean }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!running) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: spec.ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration: spec.ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [running, t, spec.ms]);

  return (
    <Animated.View
      pointerEvents="none"
      // Drawn once as a texture, then only moved: the glow is cheap to animate.
      renderToHardwareTextureAndroid
      style={{
        position: 'absolute',
        left: spec.left - spec.size / 2,
        top: spec.top - spec.size / 2,
        transform: [
          { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [-spec.dx, spec.dx] }) },
          { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [spec.dy, -spec.dy] }) },
          { scale: t.interpolate({ inputRange: [0, 1], outputRange: [1, spec.scale] }) },
        ],
      }}
    >
      <Glow size={spec.size} color={spec.color} alpha={spec.alpha} />
    </Animated.View>
  );
}

/**
 * The home wallpaper. A gradient (or the chosen photo) that cross-fades when
 * the wallpaper or theme changes, with slow drifting light on top when `live`.
 */
export const LiveWallpaper = memo(function LiveWallpaper({
  colors,
  photo,
  accent,
  live,
  paused,
}: {
  colors: Colors;
  photo: string | null;
  accent: string;
  live: boolean;
  /** True while a sheet covers the home screen: nothing to see, save the battery. */
  paused: boolean;
}) {
  const { width, height } = useWindowDimensions();
  const key = colors.join('|');
  const [shown, setShown] = useState({ key, colors });
  const [prev, setPrev] = useState<Colors | null>(null);
  const [fade] = useState(() => new Animated.Value(1));

  // New colors: keep the old gradient underneath, and fade the new one in over it.
  if (key !== shown.key) {
    setPrev(shown.colors);
    setShown({ key, colors });
  }
  useEffect(() => {
    if (!prev) return;
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(
      ({ finished }) => {
        if (finished) setPrev(null);
      },
    );
  }, [shown.key, prev, fade]);

  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    return () => sub.remove();
  }, []);

  const running = live && active && !paused && !photo;
  const c = shown.colors;
  const glowA = c[c.length - 1];
  const glowB = c[Math.min(1, c.length - 1)];
  const w = width;
  const blobs: BlobSpec[] = [
    { left: w * 0.15, top: height * 0.18, size: w * 1.2, dx: w * 0.18, dy: height * 0.05, scale: 1.18, ms: 9000, color: accent, alpha: 0.075 },
    { left: w * 0.9, top: height * 0.55, size: w * 1.35, dx: w * 0.2, dy: height * 0.06, scale: 1.15, ms: 12000, color: glowA, alpha: 0.12 },
    { left: w * 0.3, top: height * 0.92, size: w * 1.1, dx: w * 0.16, dy: height * 0.04, scale: 1.22, ms: 10500, color: glowB, alpha: 0.14 },
  ];

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      {prev && <LinearGradient colors={prev} style={StyleSheet.absoluteFill} />}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
        <LinearGradient colors={shown.colors} style={StyleSheet.absoluteFill} />
      </Animated.View>
      {photo ? (
        <Image source={{ uri: photo }} resizeMode="cover" style={StyleSheet.absoluteFill} />
      ) : live ? (
        <Animated.View
          style={[StyleSheet.absoluteFill, { transform: [{ translateX: Animated.multiply(homeScroll, -0.07) }] }]}
        >
          {blobs.map((b, i) => (
            <Blob key={i} spec={b} running={running} />
          ))}
        </Animated.View>
      ) : null}
    </View>
  );
});
