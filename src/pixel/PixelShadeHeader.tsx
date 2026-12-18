import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { useQuickControls } from '../components/controlcenter/quick';
import { useMinute } from '../hooks/useMinute';
import { md } from './md';
import { BrightnessBar, loadPixelTiles, RoundTile, useQuickTiles, type QuickTile } from './QuickTiles';

/**
 * The top of Pixel's notification shade: the date, the first quick tiles as round buttons (each flips right
 * here), the brightness bar, and a chevron to the full Quick Settings.
 */
export function PixelShadeHeader({ open, onClose, onExpand }: { open: boolean; onClose: () => void; onExpand?: () => void }) {
  const { width } = useWindowDimensions();
  const controls = useQuickControls(open, onClose);
  const tiles = useQuickTiles(controls, onClose, open);
  // Read again at each opening: the order is changed in Quick Settings' Edit (on the home screen this header
  // stays mounted between openings).
  const [order, setOrder] = useState(loadPixelTiles);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (open) setOrder(loadPixelTiles());
  }, [open]);
  const now = useMinute(open);
  const count = width >= 380 ? 6 : 5;
  const first = order
    .map((id) => tiles.find((t) => t.id === id))
    .filter((t): t is QuickTile => !!t)
    .slice(0, count);
  const size = Math.min(56, (width - 32 - 10 * (count - 1)) / count);
  const date = now.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
  return (
    <View style={styles.wrap}>
      <View style={styles.top}>
        <Text style={[styles.date, { color: md.onSurface }]}>{date}</Text>
        {onExpand && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="All quick settings"
            hitSlop={10}
            onPress={onExpand}
            style={({ pressed }) => [styles.expand, { backgroundColor: md.surfaceContainerHigh }, pressed && { opacity: 0.8 }]}
          >
            <MaterialIcons name="keyboard-arrow-down" size={24} color={md.onSurface} />
          </Pressable>
        )}
      </View>
      {controls.tip ? (
        <Text numberOfLines={2} style={[styles.tip, { color: md.onSecondaryContainer, backgroundColor: md.secondaryContainer }]}>
          {controls.tip}
        </Text>
      ) : null}
      <View style={styles.row}>
        {first.map((t) => (
          <RoundTile key={t.id} tile={t} size={size} />
        ))}
      </View>
      <View style={{ marginTop: 14 }}>
        <BrightnessBar controls={controls} height={44} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {},
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  date: { fontSize: 16, fontWeight: '500' },
  expand: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  tip: { fontSize: 13, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 10, overflow: 'hidden' },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
});
