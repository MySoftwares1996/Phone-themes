import Ionicons from '@expo/vector-icons/Ionicons';
import { type ComponentProps, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ui, signal } from '../../design/controls';
import { radius, space, touch, type as text } from '../../design/tokens';
import { md, useLightScheme, ink, themed } from '../../pixel/md';

export const BLUE = '#0A84FF';
export const GREEN = '#30D158';

/** Rows: round icons in soft rounded cards. */
const ICON = 40;
const DIVIDER_INSET = space.lg + ICON + space.md;

export function Section({ title, footer, children }: { title: string; footer?: string; children: ReactNode }) {
  useLightScheme(); // redraw when the light or dark scheme changes
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </Text>
      <View style={styles.card}>{children}</View>
      {footer ? <Text style={styles.footer}>{footer}</Text> : null}
    </View>
  );
}

export function Divider() {
  return <View style={[styles.divider, { marginLeft: DIVIDER_INSET }]} />;
}

/** A row: icon, name with one line under it, and something on the right (value, chevron). */
export function Row({
  icon,
  color,
  title,
  subtitle,
  right,
  onPress,
  chevron,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  color: string;
  title: string;
  subtitle?: string;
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
      <View style={[styles.rowIcon, { backgroundColor: color }]}>
        <Ionicons name={icon} size={20} color="#FFFFFF" />
      </View>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
      </View>
      {right}
      {chevron ? <Ionicons name="chevron-forward" size={18} color={ink.muted} /> : null}
    </Pressable>
  );
}

export const styles = themed(() => ({
  fill: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.xl,
    paddingBottom: space.sm,
  },
  title: { ...ui.largeTitle, flexShrink: 1 },
  doneButton: { minHeight: touch.min, paddingHorizontal: space.sm, justifyContent: 'center' },
  doneLink: { ...ui.link, fontSize: text.item.fontSize, lineHeight: text.item.lineHeight },
  content: { paddingHorizontal: space.lg, paddingTop: space.sm, gap: space.xl },

  section: { gap: space.sm },
  sectionTitle: { ...text.button, color: md.primary, paddingHorizontal: space.lg },
  footer: { ...ui.body, paddingHorizontal: space.lg },
  card: { backgroundColor: md.surfaceContainer, borderRadius: radius.large, overflow: 'hidden', paddingVertical: space.xs },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: ink.a(0.14) },

  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, minHeight: 64, paddingVertical: space.md },
  rowPressed: { opacity: 0.6 },
  rowIcon: { width: ICON, height: ICON, borderRadius: ICON / 2, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: ui.item,
  rowSubtitle: ui.body,
  value: ui.body,
  valueWarn: { color: signal.warn, ...text.button },
}));
