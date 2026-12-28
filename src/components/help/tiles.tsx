import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { SoftPressable as Pressable } from '../../design/SoftPressable';
import { Text } from '../../design/systemFont';
import { space } from '../../design/tokens';
import { themed } from '../../pixel/md';
import { ACCENT, CARD, DIM, INK } from './ui';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Tiles two to a row. */
export function TileGrid({ children }: { children: React.ReactNode }) {
  return <View style={styles.grid}>{children}</View>;
}

/** A large tile that opens something: a coloured icon, its name and a short line. */
export function Tile({ title, subtitle, icon, tint, onPress, label = title }: { title: string; subtitle: string; icon: IconName; tint: string; onPress: () => void; label?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={subtitle} onPress={onPress} style={styles.tile}>
      <View style={[styles.icon, { backgroundColor: tint }]}>
        <Ionicons name={icon} size={20} color="#FFFFFF" />
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.sub}>{subtitle}</Text>
    </Pressable>
  );
}

/** An on or off choice as a tile: filled while on. */
export function SwitchTile({ title, icon, value, state, onPress }: { title: string; icon: IconName; value: boolean; state?: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={title} accessibilityState={{ checked: value }} onPress={onPress} style={[styles.tile, styles.switch, value && styles.on]}>
      <Ionicons name={icon} size={22} color={value ? '#FFFFFF' : INK} />
      <View style={styles.words}>
        <Text style={[styles.switchTitle, value && styles.white]}>{title}</Text>
        <Text style={[styles.sub, value && styles.white]}>{state ?? (value ? 'On' : 'Off')}</Text>
      </View>
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: space.sm },
    tile: { width: '48.5%', borderRadius: 24, padding: space.md, gap: 4, backgroundColor: CARD },
    icon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
    title: { color: INK, fontSize: 16, fontWeight: '700' },
    sub: { color: DIM, fontSize: 12 },
    switch: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 64 },
    on: { backgroundColor: ACCENT },
    words: { flex: 1, minWidth: 0 },
    switchTitle: { color: INK, fontSize: 13.5, fontWeight: '700' },
    white: { color: '#FFFFFF' },
  }),
);
