import Ionicons from '@expo/vector-icons/Ionicons';
import { type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ui, signal } from '../../design/controls';
import { space, touch, type as text } from '../../design/tokens';
import { md, useLightScheme, ink, themed } from '../../pixel/md';

/** A plain list: a small heading, then rows with thin lines between them. */
export function Section({ title, footer, children }: { title: string; footer?: string; children: ReactNode }) {
  useLightScheme(); // redraw when the light or dark scheme changes
  return (
    <View>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </Text>
      {children}
      {footer ? <Text style={styles.footer}>{footer}</Text> : null}
    </View>
  );
}

export function Divider() {
  return <View style={styles.divider} />;
}

/** A row: name with one line under it, and something on the right (value, chevron). */
export function Row({
  title,
  subtitle,
  right,
  onPress,
  chevron,
}: {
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
  title: { ...ui.largeTitle, flex: 1 },
  back: { minHeight: touch.min, minWidth: 36, justifyContent: 'center' },
  doneButton: { minHeight: touch.min, paddingHorizontal: space.sm, justifyContent: 'center' },
  doneLink: { ...ui.link, fontSize: text.item.fontSize, lineHeight: text.item.lineHeight },
  content: { paddingHorizontal: space.xl, paddingTop: space.sm, gap: space.xl },

  sectionTitle: { ...text.button, color: md.primary, paddingVertical: space.sm },
  footer: { ...ui.body, paddingTop: space.sm },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: ink.a(0.14) },

  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, paddingVertical: space.md },
  rowPressed: { opacity: 0.6 },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: ui.item,
  rowSubtitle: ui.body,
  value: ui.body,
  valueWarn: { color: signal.warn, ...text.button },
}));
