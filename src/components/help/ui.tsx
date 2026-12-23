import Ionicons from '@expo/vector-icons/Ionicons';
import { Children, Fragment, type ComponentProps, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '../../design/systemFont';
import { space, touch } from '../../design/tokens';

/**
 * The Glass look of every Settings page: see-through cards with a thin edge on a deep violet-to-teal background,
 * always dark, whatever the phone's theme.
 */
export const BACKDROP = ['#2B2462', '#1F2A4D', '#16605C'] as const;
export const ACCENT = '#8B7BFF';
export const TINTS = { violet: '#7B5CFF', orange: '#E4572E', green: '#1FA66A', blue: '#2B7DE9' } as const;

export function Divider() {
  return <View style={styles.divider} />;
}

/** A small heading over a card. */
export function Heading({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" style={styles.heading}>
      {children.toUpperCase()}
    </Text>
  );
}

/** One glass card; several rows inside are parted by thin lines. */
export function Card({ children }: { children: ReactNode }) {
  return (
    <View style={styles.card}>
      {Children.toArray(children).map((child, i) => (
        <Fragment key={i}>
          {i > 0 && <Divider />}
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
  icon,
  tint = TINTS.violet,
  left,
  right,
  onPress,
  chevron,
}: {
  title: string;
  subtitle?: string;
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
          <Ionicons name={icon} size={20} color="#FFFFFF" />
        </View>
      ) : (
        left
      )}
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
      </View>
      {right}
      {chevron ? <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.6)" /> : null}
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
  title: { flex: 1, color: '#FFFFFF', fontSize: 30, fontWeight: '700' },
  back: { minHeight: touch.min, minWidth: 32, justifyContent: 'center' },
  doneButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: space.lg, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.14)' },
  doneText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  content: { paddingHorizontal: space.lg, paddingTop: space.sm, flexGrow: 1, gap: space.md },

  card: { borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', backgroundColor: 'rgba(255,255,255,0.11)', paddingHorizontal: space.lg },
  heading: { color: 'rgba(255,255,255,0.65)', fontSize: 11, letterSpacing: 1, marginLeft: space.xs, marginBottom: -space.xs },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.14)' },

  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, paddingVertical: space.md },
  rowPressed: { opacity: 0.6 },
  rowText: { flex: 1, minWidth: 0 },
  iconBox: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  rowSubtitle: { color: 'rgba(255,255,255,0.68)', fontSize: 12, marginTop: 2 },
  value: { color: 'rgba(255,255,255,0.75)', fontSize: 14 },
  valueWarn: { color: '#FFB95C', fontSize: 14, fontWeight: '700' },
});
