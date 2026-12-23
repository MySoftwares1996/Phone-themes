import Ionicons from '@expo/vector-icons/Ionicons';
import { type ComponentProps, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../design/systemFont';

import { ui, signal } from '../../design/controls';
import { space, touch, type as text } from '../../design/tokens';
import { md, ink, themed } from '../../pixel/md';

export function Divider() {
  return <View style={styles.divider} />;
}

/** A row: name with one line under it, and something on the right (value, chevron). */
export function Row({
  title,
  subtitle,
  icon,
  right,
  onPress,
  chevron,
}: {
  title: string;
  subtitle?: string;
  icon?: ComponentProps<typeof Ionicons>['name'];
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
      {icon && <Ionicons name={icon} size={22} color={md.primary} />}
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
  grow: { flexGrow: 1 },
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
  content: { paddingHorizontal: space.xl, paddingTop: space.sm, flexGrow: 1 },

  divider: { height: StyleSheet.hairlineWidth, backgroundColor: ink.a(0.14) },

  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, paddingVertical: space.md },
  rowPressed: { opacity: 0.6 },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: ui.item,
  rowSubtitle: ui.body,
  value: ui.body,
  /** Pushes the version to the bottom of the page. */
  version: { ...ui.label, textAlign: 'center', marginTop: 'auto', paddingTop: space.xxl },
  valueWarn: { color: signal.warn, ...text.button },
}));
