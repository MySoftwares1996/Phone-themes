import Ionicons from '@expo/vector-icons/Ionicons';
import { Children, Fragment, isValidElement, useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Folding } from '../../design/Folding';
import { feel } from '../../design/feel';
import { lasting } from '../../design/motionPrefs';
import { Text } from '../../design/systemFont';
import { space } from '../../design/tokens';
import { themed } from '../../pixel/md';
import { isLightScheme, subscribe } from '../../pixel/scheme';
import { ToggleFace } from '../Toggle';

/**
 * The look of every Settings page: calm lists of large rows on a pale page, as in an iPhone's settings, light or dark
 * as chosen. These change with it (the importers read them as they draw).
 */
export let PAGE = '';
export let INK = '';
export let DIM = '';
export let LINE = '';
export let FILL = '';
/** A card, or a round button lifted off the page. */
export let CARD = '';
export let ACCENT = '';
function paint() {
  const light = isLightScheme();
  PAGE = light ? '#F6F4F8' : '#0B0A0D';
  INK = light ? '#232128' : '#FFFFFF';
  DIM = light ? '#6D6A74' : '#9A9AA1';
  LINE = light ? '#F1EFF4' : '#26252B';
  FILL = light ? '#F1EFF5' : '#2C2C2E';
  CARD = light ? '#FFFFFF' : '#1D1C21';
  ACCENT = light ? '#0A6FE8' : '#0A84FF';
}
paint();
subscribe(paint);
/** The colours of the small icons before the rows. */
export const TINTS = {
  blue: '#0A84FF', cyan: '#1B9ED6', teal: '#0C8A8A', green: '#30B352', yellow: '#E8A200', orange: '#F07A13', red: '#FF453A',
  purple: '#AF52DE', violet: '#5E5CE6', pink: '#FF3D77', grey: '#8E8E93', dark: '#48484A',
} as const;
/** A white round or capsule button lifted off the page. */
export const LIFT = '0px 8px 26px rgba(60,40,70,0.07)';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Divider({ inset }: { inset?: boolean }) {
  return <View style={[styles.divider, inset && styles.dividerInset]} />;
}

/** A small heading over a card. */
export function Heading({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" style={styles.heading}>
      {children}
    </Text>
  );
}

/** A line of explanation under a card. */
export function Footer({ children }: { children: string }) {
  return <Text style={styles.footer}>{children}</Text>;
}

/** The head of a page that tells how things stand, or that there is nothing yet: a large sign, a word and one line. */
export function Hero({ icon, tint, title, note }: { icon: IconName; tint: string; title: string; note?: string }) {
  return (
    <View style={styles.hero}>
      <View style={[styles.heroIcon, { backgroundColor: tint }]}>
        <Ionicons name={icon} size={36} color="#FFFFFF" />
      </View>
      <Text style={styles.heroTitle}>{title}</Text>
      {note ? <Text style={styles.heroNote}>{note}</Text> : null}
    </View>
  );
}

/** Shut, it is not there: the line over it is its own. */
const folds = (child: ReactNode) => isValidElement(child) && child.type === Folding;

/** One card; several rows inside are parted by thin lines, which start after the icons when there are any. */
export function Card({ children, icons }: { children: ReactNode; icons?: boolean }) {
  return (
    <View style={styles.card}>
      {Children.toArray(children).map((child, i) => (
        <Fragment key={i}>
          {i > 0 && !folds(child) && <Divider inset={icons} />}
          {child}
        </Fragment>
      ))}
    </View>
  );
}

/** A row lights up softly under the finger and fades back, without being drawn again. */
function useLit() {
  const [lit] = useState(() => new Animated.Value(0));
  return useMemo(() => {
    const to = (toValue: number, duration: number) =>
      Animated.timing(lit, { toValue, duration: lasting(duration), useNativeDriver: true }).start();
    return { lit, onPressIn: () => to(1, 80), onPressOut: () => to(0, 700) };
  }, [lit]);
}

type RowLook = {
  title: string;
  subtitle?: string;
  icon?: IconName;
  tint?: string;
  /** Something of its own in the icon's place. */
  left?: ReactNode;
};
export type RowProps = RowLook & {
  /** A short word on the right, such as the choice in use. */
  value?: string;
  right?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
  /** Takes something away: its name is red. */
  danger?: boolean;
  /** Read out in place of the words, where they alone say too little. */
  label?: string;
};

const Before = ({ icon, tint = TINTS.blue, left }: RowLook) =>
  icon ? (
    <View style={[styles.iconBox, { backgroundColor: tint }]}>
      <Ionicons name={icon} size={19} color="#FFFFFF" />
    </View>
  ) : (
    left
  );

/** About as wide as the longest word of a name, in dp: beside a long value it is broken between words, never in the middle of one. */
export const longestWord = (title: string, scale: number) => Math.min(170, Math.ceil(Math.max(...title.split(/\s+/).map((word) => word.length)) * 17 * 0.6 * scale));

/** A row: a coloured icon, the name with one line under it, and something on the right (value, chevron). */
export function Row({ title, subtitle, value, icon, tint, left, right, onPress, chevron, danger, label }: RowProps) {
  const { lit, ...press } = useLit();
  const { fontScale } = useWindowDimensions();
  const inside = (
    <>
      <Before title={title} icon={icon} tint={tint} left={left} />
      <View style={[styles.rowText, value ? { minWidth: longestWord(title, fontScale) } : null]}>
        <Text style={[styles.rowTitle, danger && styles.danger]}>{title}</Text>
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
      </View>
      {value ? <Text numberOfLines={fontScale > 1.1 ? 2 : 1} style={styles.value}>{value}</Text> : null}
      {right}
      {chevron ? <Ionicons name="chevron-forward" size={17} color={styles.chevron.color} /> : null}
    </>
  );
  if (!onPress) return <View style={styles.row}>{inside}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} unstable_pressDelay={50} {...press} style={styles.row}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.rowLit, { opacity: lit }]} />
      {inside}
    </Pressable>
  );
}

export type SwitchRowProps = RowLook & {
  value: boolean;
  onValueChange: (on: boolean) => void;
  /** Read out in place of the name, where the name alone says too little. */
  label?: string;
};

/** An on or off choice. The whole row is the switch, so it is easy to hit. */
export function SwitchRow({ title, subtitle, icon, tint, left, value, onValueChange, label = title }: SwitchRowProps) {
  const { lit, ...press } = useLit();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      accessibilityHint={subtitle}
      onPress={() => {
        feel(value ? 'off' : 'on');
        onValueChange(!value);
      }}
      unstable_pressDelay={50}
      {...press}
      style={styles.row}
    >
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.rowLit, { opacity: lit }]} />
      <Before title={title} icon={icon} tint={tint} left={left} />
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
      </View>
      <ToggleFace value={value} held={lit} />
    </Pressable>
  );
}

export const styles = themed(() => ({
  fill: { flex: 1 },
  grow: { flexGrow: 1, gap: space.lg },
  header: { height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg },
  // In the middle, clear of the button at the side.
  barTitle: { flex: 1, marginRight: 48, textAlign: 'center', color: INK, fontSize: 18, fontWeight: '700' },
  title: { color: INK, fontSize: 34, lineHeight: 42, fontWeight: '700', letterSpacing: -0.6, marginLeft: space.xs },
  back: { width: 48, height: 48, borderRadius: 24, boxShadow: LIFT, backgroundColor: CARD, alignItems: 'center', justifyContent: 'center' },
  doneButton: { minHeight: 48, minWidth: 48, boxShadow: LIFT, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl, borderRadius: 24, backgroundColor: CARD },
  doneText: { color: INK, fontSize: 15, fontWeight: '600' },
  content: { paddingHorizontal: space.lg, paddingTop: space.sm, flexGrow: 1, gap: space.lg },

  hero: { alignItems: 'center', gap: 4, paddingVertical: space.md, paddingHorizontal: space.xl },
  heroIcon: { width: 72, height: 72, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
  heroTitle: { color: INK, fontSize: 22, fontWeight: '700', textAlign: 'center' },
  heroNote: { color: DIM, fontSize: 15, lineHeight: 21, textAlign: 'center' },

  card: { borderRadius: 32, boxShadow: '0px 10px 34px rgba(60,40,70,0.05)', backgroundColor: CARD, paddingHorizontal: space.lg, overflow: 'hidden' },
  heading: { color: DIM, fontSize: 14.5, fontWeight: '600', marginLeft: space.lg, marginTop: space.sm, marginBottom: -space.sm },
  footer: { color: DIM, fontSize: 14, lineHeight: 19, marginHorizontal: space.lg, marginTop: -space.sm },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: LINE, marginRight: -space.lg },
  dividerInset: { marginLeft: 36 + 14 },

  // As wide as the card, so that a finger on it lights the whole line.
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 62, paddingVertical: 11, marginHorizontal: -space.lg, paddingHorizontal: space.lg },
  rowLit: { backgroundColor: FILL },
  rowPressed: { opacity: 0.55 },
  rowText: { flex: 1, minWidth: 0 },
  iconBox: { width: 36, height: 36, borderRadius: 18, experimental_backgroundImage: 'linear-gradient(180deg, rgba(255,255,255,0.3), rgba(255,255,255,0))', alignItems: 'center', justifyContent: 'center' },
  rowTitle: { color: INK, fontSize: 17, fontWeight: '500' },
  rowSubtitle: { color: DIM, fontSize: 14, lineHeight: 19, marginTop: 2 },
  // It gives way only where the name's longest word would not fit any more (the phone's large letters).
  value: { color: DIM, fontSize: 16, maxWidth: '55%', flexShrink: 1, textAlign: 'right' },
  chevron: { color: isLightScheme() ? '#D2CFD8' : '#5C5C61' },
  danger: { color: isLightScheme() ? '#D92D20' : '#FF6961' },
  valueWarn: { color: isLightScheme() ? '#C93400' : '#FF9F6B', fontSize: 15, fontWeight: '600' },
}));
