import Ionicons from '@expo/vector-icons/Ionicons';
import { Children, Fragment, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { SoftPressable as Pressable } from '../../design/SoftPressable';
import { Text } from '../../design/systemFont';
import { space } from '../../design/tokens';

/**
 * The look of every Settings page: white grouped cards on a light grey page, in the manner of an iPhone's settings,
 * whatever the phone's theme.
 */
export const PAGE = '#F2F2F7';
export const INK = '#000000';
export const DIM = '#6C6C70';
export const LINE = '#DCDCE0';
export const FILL = '#E9E9EE';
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
      {children.toUpperCase()}
    </Text>
  );
}

/** One white card; several rows inside are parted by thin lines, which start after the icons when there are any. */
export function Card({ children, icons }: { children: ReactNode; icons?: boolean }) {
  return (
    <View style={styles.card}>
      {Children.toArray(children).map((child, i) => (
        <Fragment key={i}>
          {i > 0 && <Divider inset={icons} />}
          {child}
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

export const styles = StyleSheet.create({
  fill: { flex: 1 },
  grow: { flexGrow: 1, gap: space.md },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingBottom: space.sm,
  },
  title: { flex: 1, color: INK, fontSize: 32, fontWeight: '800' },
  back: { width: 44, height: 44, borderRadius: 22, boxShadow: LIFT, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  doneButton: { minHeight: 44, minWidth: 44, boxShadow: LIFT, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md, borderRadius: 22, backgroundColor: '#FFFFFF' },
  doneText: { color: INK, fontSize: 14, fontWeight: '700' },
  content: { paddingHorizontal: space.lg, paddingTop: space.sm, flexGrow: 1, gap: space.md },

  card: { borderRadius: 24, backgroundColor: '#FFFFFF', paddingHorizontal: space.lg },
  heading: { color: DIM, fontSize: 12, letterSpacing: 0.5, marginLeft: space.lg, marginBottom: -space.xs },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: LINE, marginRight: -space.lg },
  dividerInset: { marginLeft: 30 + space.md },

  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 54, paddingVertical: space.sm },
  rowPressed: { opacity: 0.5 },
  rowText: { flex: 1, minWidth: 0 },
  iconBox: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { color: INK, fontSize: 16, fontWeight: '500' },
  rowSubtitle: { color: DIM, fontSize: 12, marginTop: 2 },
  value: { color: DIM, fontSize: 15 },
  valueWarn: { color: '#C93400', fontSize: 14, fontWeight: '700' },
});
