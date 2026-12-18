import { LinearGradient } from 'expo-linear-gradient';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Glass } from '../components/Glass';
import { md, useLightScheme, ink, themed } from '../pixel/md';
import { avatarColors, initials } from './useCalls';

const TintContext = createContext<(color: string | null) => void>(() => {});

/** Washes the top of the backdrop with a person's colour while the calling screen is shown. */
export function useBackdropTint(color: string | null) {
  const set = useContext(TintContext);
  useEffect(() => {
    set(color);
    return () => set(null);
  }, [set, color]);
}

/** The Phone app's backdrop: a plain surface in the wallpaper's colours. `tint` (a contact's colour) washes the top of it during a call and on a contact's card. */
export function DialerBackdrop({ children }: { children: ReactNode }) {
  const [tint, setTint] = useState<string | null>(null);
  useLightScheme(); // redraw when the light or dark scheme changes
  return (
    <TintContext.Provider value={setTint}>
      <View style={styles.fill}>
        <View style={StyleSheet.absoluteFill}>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: md.surface }]} />
          {tint ? (
            <LinearGradient
              colors={[`${tint}99`, `${tint}26`, 'rgba(20,26,46,0)']}
              locations={[0, 0.32, 0.6]}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
        </View>
        {children}
      </View>
    </TintContext.Provider>
  );
}

/** A flat panel on the backdrop. */
export function GlassPane({
  radius,
  style,
  children,
}: {
  radius: number;
  intensity?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  useLightScheme(); // redraw when the light or dark scheme changes
  return <View style={[{ borderRadius: radius, overflow: 'hidden', backgroundColor: md.surfaceContainer }, style]}>{children}</View>;
}

/** A flat card for lists. */
export function GlassCard({ radius = 26, style, children }: { radius?: number; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  useLightScheme(); // redraw when the light or dark scheme changes
  return <View style={[styles.card, { borderRadius: radius }, { backgroundColor: md.surfaceContainer, borderWidth: 0 }, style]}>{children}</View>;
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
    <Glass themed radius={size / 2} tint={tint} intensity={pressed ? 2.4 : 1.1} style={{ width: size, height: size }}>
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

const styles = themed(() => ({
  fill: { flex: 1, backgroundColor: '#06070C' },
  card: {
    backgroundColor: ink.a(0.07),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: ink.a(0.16),
    borderTopColor: ink.a(0.28),
    overflow: 'hidden',
  },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: ink.a(0.45),
  },
  avatarText: { color: ink.text, fontWeight: '600' },
}));
