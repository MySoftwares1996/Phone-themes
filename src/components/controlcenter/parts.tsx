import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, Text } from 'react-native';
import { md, usePixel } from '../../pixel/md';
import { Frost } from '../Frost';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/** Room under each shortcut for its name. */
export const LABEL_H = 17;

/** Colors of the dark frosted control centre. */
export const CC = {
  blue: '#1B6CFF',
  green: '#34C759',
  red: '#E5322D',
  white: '#F5F8FD',
  text: '#FFFFFF',
  textMuted: 'rgba(255,255,255,0.62)',
  textDim: 'rgba(255,255,255,0.34)',
  iconDim: 'rgba(255,255,255,0.45)',
  sliderTrack: 'rgba(255,255,255,0.11)',
  sliderFill: '#F5F8FD',
  darkIcon: '#222831',
};

/** Each shortcut's own colour: the glow behind its icon, and the icon itself when it is on. */
const ACCENT: Partial<Record<string, string>> = {
  flashlight: '#FFC21A', calculator: '#FF9F0A', camera: '#8E9AAF', alarm: '#FF9F0A', location: '#0A84FF',
  'battery-half': '#30D158', 'battery-charging': '#30D158', 'sunny-outline': '#FFB020', 'volume-high': '#0A84FF',
  contrast: '#BF5AF2', images: '#FF6482', globe: '#0A84FF', map: '#30D158', chatbubble: '#30D158',
  mail: '#0A84FF', calendar: '#FF453A', 'musical-notes': '#FF375F', link: '#30D158', card: '#64D2FF',
  'moon-outline': '#7D7AFF', tv: '#0A84FF', 'stats-chart': '#40C8E0', 'shield-checkmark': '#0A84FF',
  videocam: '#FF453A', call: '#30D158', people: '#FF9F0A', settings: '#98989F', sync: '#0A84FF', moon: '#7D7AFF',
};

/** A colour mixed toward white (`by` 0..1). */
function lighten(hex: string, by: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * by));
  return `rgb(${c.join(',')})`;
}

/** A colour mixed toward black (`by` 0..1). */
function darken(hex: string, by: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * (1 - by)));
  return `rgb(${c.join(',')})`;
}

/** "#RRGGBB" + alpha → rgba(). */
export function tint(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/**
 * A square icon tile: smoky glass with a soft coloured glow behind the icon when off, a lit white tile with
 * a coloured icon and glow when on. It sinks under the finger and springs back.
 */
export function Tile({
  icon,
  label,
  size,
  on,
  dim,
  onColor,
  onPress,
  onLongPress,
  caption,
}: {
  icon: IconName;
  label: string;
  size: number;
  on?: boolean;
  dim?: boolean;
  onColor?: string;
  onPress: () => void;
  /** Touch and hold: the switch's full settings (Wi-Fi networks, Bluetooth devices). */
  onLongPress?: () => void;
  /** The short name shown under the tile (the shortcut grid); none for the big switches. */
  caption?: string;
}) {
  const pixel = usePixel();
  const accent = onColor ?? ACCENT[icon] ?? CC.blue;
  const [scale] = useState(() => new Animated.Value(1));
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 38, bounciness: v === 1 ? 9 : 0 }).start();
  const radius = pixel ? size * 0.3 : size * 0.34;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!on, disabled: dim }}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={() => to(0.9)}
      onPressOut={() => to(1)}
    >
      <Animated.View
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          transform: [{ scale }],
          boxShadow: pixel ? undefined : on ? `0px 4px 14px ${tint(accent, 0.45)}` : '0px 6px 14px rgba(0,0,0,0.30)',
        }}
      >
        <Frost radius={radius} tone={on ? 'white' : dim ? 'dim' : 'smoke'} style={[{ width: size, height: size }, styles.center]}>
          <Ionicons
            name={icon}
            size={size * 0.44}
            color={on ? (pixel ? md.onPrimary : accent) : dim ? CC.iconDim : pixel ? md.onSurface : CC.text}
            style={on || dim || pixel ? undefined : styles.iconShadow}
          />
        </Frost>
      </Animated.View>
      {caption ? (
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.caption, dim && styles.dimText]}>
          {caption}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** A shortcut made wide in Edit: the icon and its name side by side, two cells across. */
export function WideTile({
  icon,
  label,
  width,
  height,
  on,
  dim,
  onColor,
  onPress,
  onLongPress,
}: {
  icon: IconName;
  label: string;
  width: number;
  height: number;
  on?: boolean;
  dim?: boolean;
  onColor?: string;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const pixel = usePixel();
  const accent = onColor ?? ACCENT[icon] ?? CC.blue;
  const radius = pixel ? height / 2 : height * 0.34;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!on, disabled: dim }}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => pressed && { transform: [{ scale: 0.95 }] }}
    >
      <Frost
        radius={radius}
        tone={on ? 'white' : dim ? 'dim' : 'smoke'}
        style={[{ width, height, flexDirection: 'row', alignItems: 'center', paddingHorizontal: height * 0.24, gap: height * 0.18 }]}
      >
        <Ionicons name={icon} size={height * 0.42} color={on ? (pixel ? md.onPrimary : accent) : dim ? CC.iconDim : pixel ? md.onSurface : CC.text} />
        <Text
          numberOfLines={1}
          style={[styles.wideLabel, { fontSize: Math.max(12, height * 0.2) }, pixel && { color: md.onSurface }, on && { color: pixel ? md.onPrimary : '#1C1C1E' }]}
        >
          {label}
        </Text>
      </Frost>
    </Pressable>
  );
}

/** The wobble of a tile while shortcuts are being edited, each a little out of step. */
export function Jiggle({ seed, children }: { seed: number; children: ReactNode }) {
  const [a] = useState(() => new Animated.Value(((seed * 37) % 100) / 100));
  useEffect(() => {
    const swing = 105 + (seed % 4) * 14;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(a, { toValue: 1, duration: swing, useNativeDriver: true }),
        Animated.timing(a, { toValue: 0, duration: swing, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [a, seed]);
  const rotate = a.interpolate({ inputRange: [0, 1], outputRange: ['-1.7deg', '1.7deg'] });
  return <Animated.View style={{ transform: [{ rotate }] }}>{children}</Animated.View>;
}

/** The red remove badge: pops in with a spring. */
export function Badge({ label, onPress }: { label: string; onPress: () => void }) {
  const [scale] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 20, bounciness: 14 }).start();
  }, [scale]);
  return (
    <Animated.View style={[styles.minus, { transform: [{ scale }] }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={10} onPress={onPress} style={styles.center}>
        <Ionicons name="remove" size={18} color="#FFFFFF" />
      </Pressable>
    </Animated.View>
  );
}

/** A round button inside the connectivity block: filled with its colour when on. */
export function RoundButton({
  icon,
  label,
  size,
  on,
  color,
  onPress,
  onLongPress,
}: {
  icon: IconName;
  label: string;
  size: number;
  on: boolean;
  color: string;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const pixel = usePixel();
  if (pixel) {
    return (
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityState={{ checked: on }}
        onPress={onPress}
        onLongPress={onLongPress}
        style={({ pressed }) => [
          styles.center,
          { width: size, height: size, borderRadius: size / 2, backgroundColor: on ? md.primary : md.surfaceContainerHighest },
          pressed && styles.pressed,
        ]}
      >
        <Ionicons name={icon} size={size * 0.44} color={on ? md.onPrimary : md.onSurface} />
      </Pressable>
    );
  }
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [
        styles.center,
        { width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: on ? color : 'rgba(255,255,255,0.14)' },
        on ? { boxShadow: `0px 4px 14px ${tint(color, 0.55)}` } : { boxShadow: 'inset 0px 1px 0px rgba(255,255,255,0.3)' },
        pressed && styles.pressed,
      ]}
    >
      {/* A lit switch is a glossy bead of its colour: lighter at the top, a soft highlight, a darker rim below. */}
      <LinearGradient
        pointerEvents="none"
        colors={on ? [lighten(color, 0.28), color, darken(color, 0.12)] : ['rgba(255,255,255,0.16)', 'rgba(255,255,255,0.04)']}
        style={StyleSheet.absoluteFill}
      />
      {on && (
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(255,255,255,0.45)', 'rgba(255,255,255,0)']}
          style={[styles.gloss, { top: size * 0.05, left: size * 0.17, right: size * 0.17, height: size * 0.42, borderRadius: size * 0.3 }]}
        />
      )}
      <Ionicons name={icon} size={size * 0.46} color={CC.text} style={styles.iconShadow} />
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  dim: { backgroundColor: 'rgba(8,12,20,0.66)' },
  dimOverApp: { backgroundColor: 'rgba(10,14,26,0.95)' },
  frosted: { backgroundColor: 'rgba(14,18,30,0.92)' },
  content: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' },
  row: { flexDirection: 'row' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tipWrap: { position: 'absolute', left: 24, right: 24, alignItems: 'center', zIndex: 20 },
  tip: {
    backgroundColor: 'rgba(255,255,255,0.95)',
    color: '#111111',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 7,
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
    overflow: 'hidden',
    boxShadow: '0px 6px 18px rgba(0,0,0,0.35)',
  },
  addSearch: { color: CC.text, fontSize: 16, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.1)' },
  optionsLayer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.55)' },
  optionsCard: { padding: 20, gap: 18, borderRadius: 34, backgroundColor: 'rgba(30,36,52,0.97)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.3)', overflow: 'hidden' },
  minus: { position: 'absolute', top: 4, left: 4, width: 26, height: 26, borderRadius: 13, boxShadow: '0px 2px 6px rgba(0,0,0,0.5)', backgroundColor: '#FF453A', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(10,14,26,0.9)' },
  addTile: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.4)', backgroundColor: 'rgba(255,255,255,0.06)' },
  optionsLabel: { color: 'rgba(255,255,255,0.62)', fontSize: 13, fontWeight: '600', marginBottom: -6 },
  optionsTitle: { color: '#FFFFFF', fontSize: 20, fontWeight: '700' },
  wideLabel: { color: '#FFFFFF', fontWeight: '600', flexShrink: 1 },
  resize: { position: 'absolute', right: 2, width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 2px 6px rgba(0,0,0,0.5)' },
  focusRow: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.08)', marginTop: -8 },
  focusRowOn: { backgroundColor: '#FFFFFF' },
  focusLabel: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  focusNote: { color: 'rgba(255,255,255,0.6)', fontSize: 12.5, marginTop: 1 },
  timerRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  timerChip: { flex: 1, aspectRatio: 1, borderRadius: 999, backgroundColor: 'rgba(255,159,10,0.22)', alignItems: 'center', justifyContent: 'center' },
  timerNum: { color: '#FF9F0A', fontSize: 26, fontWeight: '700' },
  timerUnit: { color: 'rgba(255,255,255,0.7)', fontSize: 12 },
  bigMedia: { alignItems: 'center', justifyContent: 'center', gap: 6 },
  bigArt: { borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  bigTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '700', marginTop: 6, maxWidth: '86%' },
  bigArtist: { color: 'rgba(255,255,255,0.65)', fontSize: 14, maxWidth: '86%' },
  bigControls: { flexDirection: 'row', alignItems: 'center', gap: 36, marginTop: 8 },
  autoRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 4 },
  outputButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  autoText: { flex: 1 },
  autoTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  autoSub: { color: 'rgba(255,255,255,0.62)', fontSize: 12.5, marginTop: 2 },
  switchTrack: { width: 52, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.22)', padding: 2, justifyContent: 'center' },
  switchOn: { backgroundColor: '#34C759' },
  switchKnob: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#FFFFFF', alignSelf: 'flex-start' },
  knobOn: { alignSelf: 'flex-end' },
  topPill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  topText: { color: CC.text, fontWeight: '600' },
  center: { alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.95 }], opacity: 0.88 },
  iconShadow: { textShadowColor: 'rgba(0,0,0,0.28)', textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } },
  gloss: { position: 'absolute' },
  focusPill: { flexDirection: 'row', alignItems: 'center' },
  focusDisc: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  focusTitle: { color: '#FFFFFF', fontWeight: '700' },
  focusSub: { color: 'rgba(255,255,255,0.7)', marginTop: 1 },
  mediaTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  cover: { backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  mediaTitle: { color: CC.text, marginTop: 'auto', fontWeight: '500' },
  mediaArtist: { color: CC.textMuted, marginTop: 2 },
  mediaControls: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, paddingHorizontal: 4 },
  sliderTrack: { borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.3)', boxShadow: '0px 6px 14px rgba(0,0,0,0.28)' },
  ringer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly' },
  ringerBtn: { alignItems: 'center', justifyContent: 'center' },
  tilePage: { flexDirection: 'row', flexWrap: 'wrap', alignContent: 'flex-start' },
  connect: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-evenly', alignContent: 'space-evenly' },
  dimText: { color: CC.textDim },
  caption: { color: 'rgba(255,255,255,0.86)', fontSize: 11, fontWeight: '500', marginTop: 4, height: LABEL_H - 4, lineHeight: LABEL_H - 4, textAlign: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.3)' },
  dotOn: { backgroundColor: '#FFFFFF' },
  note: { color: CC.textMuted, fontSize: 12, textAlign: 'center', lineHeight: 16, paddingHorizontal: 8, marginTop: 12 },
});
