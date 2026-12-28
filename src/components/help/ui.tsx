import Ionicons from '@expo/vector-icons/Ionicons';
import { Children, Fragment, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Appear } from '../../design/Appear';
import { SoftPressable as Pressable } from '../../design/SoftPressable';
import { Text } from '../../design/systemFont';
import { space } from '../../design/tokens';
import { themed } from '../../pixel/md';
import { isLightScheme, subscribe } from '../../pixel/scheme';

/**
 * The look of every Settings page: soft rounded lists on a page, in the manner of iOS 27's settings, light or dark as
 * chosen under Appearance. These change with it (the importers read them as they draw).
 */
export let PAGE = '';
export let INK = '';
export let DIM = '';
export let LINE = '';
export let FILL = '';
/** A card, or a round button lifted off the page. */
export let CARD = '';
function paint() {
  const light = isLightScheme();
  PAGE = light ? '#F2F2F7' : '#000000';
  INK = light ? '#000000' : '#FFFFFF';
  DIM = light ? '#6C6C70' : '#98989F';
  LINE = light ? '#DCDCE0' : '#38383A';
  FILL = light ? '#E9E9EE' : '#2C2C2E';
  CARD = light ? '#FFFFFF' : '#1C1C1E';
}
paint();
subscribe(paint);
export const ACCENT = '#0A6FE8';
export const TINTS = { violet: '#5E5CE6', orange: '#FF453A', green: '#30B352', blue: '#0A84FF', grey: '#8E8E93' } as const;
/** A white round or capsule button lifted off the page. */
export const LIFT = '0px 2px 8px rgba(0,0,0,0.08)';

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

/** One white card; several rows inside are parted by thin lines, which start after the icons when there are any. */
export function Card({ children, icons }: { children: ReactNode; icons?: boolean }) {
  return (
    <View style={styles.card}>
      {Children.toArray(children).map((child, i) => (
        <Fragment key={i}>
          {i > 0 && <Divider inset={icons} />}
          {/* The rows arrive one after another. */}
          <Appear delay={Math.min(i, 8) * 35}>{child}</Appear>
        </Fragment>
      ))}
    </View>
  );
}

/** A row: a coloured icon, the name with one line under it, and something on the right (value, chevron). */
export function Row({
  title,
  subtitle,
  value,
  icon,
  tint = TINTS.violet,
  left,
  right,
  onPress,
  chevron,
}: {
  title: string;
  subtitle?: string;
  /** A short word on the right, such as the choice in use. */
  value?: string;
  icon?: ComponentProps<typeof Ionicons>['name'];
  tint?: string;
  /** Something of its own in the icon's place. */
  left?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      {icon ? (
        <View style={[styles.iconBox, { backgroundColor: tint }]}>
          <Ionicons name={icon} size={18} color="#FFFFFF" />
        </View>
      ) : (
        left
      )}
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
      </View>
      {value ? <Text style={styles.value}>{value}</Text> : null}
      {right}
      {chevron ? <Ionicons name="chevron-forward" size={18} color="#B0B0B5" /> : null}
    </Pressable>
  );
}

export const styles = themed(() => ({
  fill: { flex: 1 },
  grow: { flexGrow: 1, gap: space.md },
  barTitle: { flex: 1, color: INK, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  barSpace: { width: 44 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingBottom: space.sm,
  },
  title: { flex: 1, color: INK, fontSize: 34, fontWeight: '700', letterSpacing: -0.5 },
  back: { width: 44, height: 44, borderRadius: 22, boxShadow: LIFT, backgroundColor: CARD, alignItems: 'center', justifyContent: 'center' },
  doneButton: { minHeight: 44, minWidth: 44, boxShadow: LIFT, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md, borderRadius: 22, backgroundColor: CARD },
  doneText: { color: INK, fontSize: 14, fontWeight: '700' },
  content: { paddingHorizontal: space.lg, paddingTop: space.sm, flexGrow: 1, gap: space.md },

  card: { borderRadius: 22, backgroundColor: CARD, paddingHorizontal: space.lg, overflow: 'hidden', boxShadow: '0px 1px 2px rgba(0,0,0,0.04)' },
  heading: { color: DIM, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.4, marginLeft: space.lg, marginTop: space.sm, marginBottom: -space.xs },
  footer: { color: DIM, fontSize: 12, lineHeight: 17, marginHorizontal: space.lg, marginTop: -space.xs },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: LINE, marginRight: -space.lg },
  dividerInset: { marginLeft: 30 + space.md },

  // As wide as the card, so that a finger on it lights the whole line.
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 54, paddingVertical: space.sm, marginHorizontal: -space.lg, paddingHorizontal: space.lg },
  rowPressed: { backgroundColor: FILL },
  rowText: { flex: 1, minWidth: 0 },
  iconBox: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { color: INK, fontSize: 16, fontWeight: '400' },
  rowSubtitle: { color: DIM, fontSize: 12, marginTop: 2 },
  value: { color: DIM, fontSize: 15 },
  valueWarn: { color: '#C93400', fontSize: 14, fontWeight: '700' },
}));
