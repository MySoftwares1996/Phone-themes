import { BlurTargetView, BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { createContext, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Glass } from '../components/Glass';
import { md, usePixel } from '../pixel/md';
import { avatarColors, initials } from './useCalls';

const BlurContext = createContext<RefObject<ComponentRef<typeof View> | null> | null>(null);
const TintContext = createContext<(color: string | null) => void>(() => {});

/** Washes the top of the backdrop with a person's colour while the calling screen is shown. */
export function useBackdropTint(color: string | null) {
  const set = useContext(TintContext);
  useEffect(() => {
    set(color);
    return () => set(null);
  }, [set, color]);
}

/**
 * The Phone app's backdrop: deep navy, lit from the top left, with soft coloured lights low down so the frosted
 * glass on top has something to catch. `tint` (a contact's colour) washes the top of it during a call and on a
 * contact's card. It is the blur target of every GlassPane.
 */
export function DialerBackdrop({ children }: { children: ReactNode }) {
  const target = useRef<ComponentRef<typeof View>>(null);
  const [tint, setTint] = useState<string | null>(null);
  const pixel = usePixel();
  return (
    <TintContext.Provider value={setTint}>
    <BlurContext.Provider value={target}>
      <View style={styles.fill}>
        <BlurTargetView ref={target} style={StyleSheet.absoluteFill}>
          {pixel ? (
            // Pixel: a plain surface in the wallpaper's colours.
            <View style={[StyleSheet.absoluteFill, { backgroundColor: md.surface }]} />
          ) : (
            <>
              <LinearGradient
                colors={['#1D2A4A', '#0B0F1C', '#06070C']}
                locations={[0, 0.55, 1]}
                start={{ x: 0.2, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <View pointerEvents="none" style={[styles.light, styles.lightA]} />
              <View pointerEvents="none" style={[styles.light, styles.lightB]} />
            </>
          )}
          {tint ? (
            <LinearGradient
              colors={[`${tint}99`, `${tint}26`, 'rgba(20,26,46,0)']}
              locations={[0, 0.32, 0.6]}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
        </BlurTargetView>
        {children}
      </View>
    </BlurContext.Provider>
    </TintContext.Provider>
  );
}

/** A frosted glass panel: the backdrop blurred behind it, a clear sheen, a bright rim and a specular top edge. */
export function GlassPane({
  radius,
  intensity = 1,
  style,
  children,
}: {
  radius: number;
  intensity?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const target = useContext(BlurContext);
  const pixel = usePixel();
  if (pixel) return <View style={[{ borderRadius: radius, overflow: 'hidden', backgroundColor: md.surfaceContainer }, style]}>{children}</View>;
  return (
    <View style={[{ borderRadius: radius, overflow: 'hidden' }, style]}>
      {target ? (
        <BlurView
          blurTarget={target}
          blurMethod="dimezisBlurViewSdk31Plus"
          intensity={55}
          tint="dark"
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.fallback]} />
      )}
      <Glass radius={radius} intensity={intensity} style={StyleSheet.absoluteFill} />
      {children}
    </View>
  );
}

/**
 * A light glass card for lists (no blur, so long lists stay smooth): a faint white body, a thin rim and a
 * highlight along the top edge.
 */
export function GlassCard({ radius = 26, style, children }: { radius?: number; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const pixel = usePixel();
  return (
    <View style={[styles.card, { borderRadius: radius }, pixel && { backgroundColor: md.surfaceContainer, borderWidth: 0 }, style]}>{children}</View>
  );
}

/** A round glass key or button. `tint` gives coloured glass (call, end call). */
export function GlassCircle({
  size,
  tint,
  pressed,
  children,
}: {
  size: number;
  tint?: string;
  pressed?: boolean;
  children?: ReactNode;
}) {
  return (
    <Glass radius={size / 2} tint={tint} intensity={pressed ? 2.4 : 1.1} style={{ width: size, height: size }}>
      <View style={styles.center}>{children}</View>
    </Glass>
  );
}

/** The green call or red end-call button: a glossy gradient circle with a soft glow. */
export function CallButton({ size, kind, children }: { size: number; kind: 'call' | 'end'; children: ReactNode }) {
  const colors: [string, string] = kind === 'call' ? ['#4BE07A', '#20B455'] : ['#FF6259', '#E5322D'];
  const glow = kind === 'call' ? 'rgba(48,209,88,0.35)' : 'rgba(255,69,58,0.4)';
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        boxShadow: [{ offsetX: 0, offsetY: 10, blurRadius: 30, color: glow }],
      }}
    >
      <LinearGradient
        colors={colors}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={[styles.center, { borderRadius: size / 2 }]}
      >
        {children}
      </LinearGradient>
    </View>
  );
}

/** A person's round picture: their initials on two-tone colour ("#" for a number nobody saved). */
export function Avatar({ name, size, unknown }: { name: string; size: number; unknown?: boolean }) {
  const [top, bottom] = avatarColors(name);
  return (
    <LinearGradient
      colors={[top, bottom]}
      start={{ x: 0.3, y: 0 }}
      end={{ x: 0.7, y: 1 }}
      style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}
    >
      <Text style={[styles.avatarText, { fontSize: size * (unknown ? 0.42 : 0.4) }]} numberOfLines={1}>
        {unknown ? '#' : initials(name)}
      </Text>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#06070C' },
  fallback: { backgroundColor: 'rgba(30,36,56,0.6)' },
  // Soft coloured lights: a radial gradient that fades out to nothing (a tiny view with a huge shadow, used
  // before, showed as a small square on the phone).
  light: { position: 'absolute', width: 560, height: 560 },
  lightA: {
    top: 90 - 280,
    left: 20 - 280,
    backgroundImage: 'radial-gradient(circle closest-side, rgba(70,110,220,0.32), rgba(70,110,220,0.12) 45%, rgba(70,110,220,0) 100%)',
  },
  lightB: {
    bottom: 160 - 260,
    right: 30 - 260,
    width: 520,
    height: 520,
    backgroundImage: 'radial-gradient(circle closest-side, rgba(120,80,220,0.22), rgba(120,80,220,0.08) 45%, rgba(120,80,220,0) 100%)',
  },
  card: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.16)',
    borderTopColor: 'rgba(255,255,255,0.28)',
    overflow: 'hidden',
  },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.45)',
  },
  avatarText: { color: '#FFFFFF', fontWeight: '600' },
});
