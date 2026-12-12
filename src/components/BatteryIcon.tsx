import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';

/**
 * The iOS 27 battery: one solid rounded body (no outline) with a small nub, filled from the left
 * to the charge level over a soft track. Green while charging, red when low.
 */
export function BatteryIcon({
  level,
  charging = false,
  height = 14,
  color = '#FFFFFF',
}: {
  /** 0..100; null when unknown (draws an empty body). */
  level: number | null;
  charging?: boolean;
  height?: number;
  /** The fill color when it is neither charging nor low. */
  color?: string;
}) {
  const pct = level == null ? 0 : Math.max(0, Math.min(100, level));
  const fill = charging ? '#30D158' : pct <= 20 ? '#FF453A' : color;
  const bodyW = height * 1.85;
  const radius = height * 0.34;
  return (
    <View
      accessible
      accessibilityLabel={level == null ? 'Battery' : `Battery ${pct}%${charging ? ', charging' : ''}`}
      style={styles.row}
    >
      <View style={{ width: bodyW, height, borderRadius: radius, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.34)' }}>
        <View style={{ width: `${pct}%`, height, backgroundColor: fill }} />
        {charging && (
          <View style={[StyleSheet.absoluteFill, styles.center]}>
            <Ionicons name="flash" size={height * 0.78} color="rgba(0,0,0,0.72)" />
          </View>
        )}
      </View>
      <View
        style={{
          width: height * 0.17,
          height: height * 0.36,
          marginLeft: height * 0.07,
          borderTopRightRadius: height * 0.18,
          borderBottomRightRadius: height * 0.18,
          backgroundColor: pct >= 99 ? fill : 'rgba(255,255,255,0.34)',
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
});
