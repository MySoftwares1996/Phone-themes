import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';

/**
 * The iOS 26 battery: a rounded outline with a small nub, and the charge drawn inside it from the
 * left. The fill is white, green while charging and red when low.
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
  const rim = height * 0.1;
  const gap = height * 0.09;
  const bodyW = height * 2;
  const radius = height * 0.3;
  const innerRadius = Math.max(1, radius - rim - gap * 0.6);
  const rimColor = 'rgba(255,255,255,0.5)';
  return (
    <View
      accessible
      accessibilityLabel={level == null ? 'Battery' : `Battery ${pct}%${charging ? ', charging' : ''}`}
      style={styles.row}
    >
      <View
        style={{
          width: bodyW,
          height,
          borderRadius: radius,
          borderWidth: rim,
          borderColor: rimColor,
          padding: gap,
        }}
      >
        <View style={{ flex: 1, borderRadius: innerRadius, overflow: 'hidden', backgroundColor: 'rgba(0,0,0,0.28)' }}>
          <View style={{ width: `${pct}%`, height: '100%', backgroundColor: fill }} />
          {charging && (
            <View style={[StyleSheet.absoluteFill, styles.center]}>
              <Ionicons name="flash" size={height * 0.62} color="rgba(0,0,0,0.7)" />
            </View>
          )}
        </View>
      </View>
      <View
        style={{
          width: height * 0.14,
          height: height * 0.34,
          marginLeft: height * 0.06,
          borderTopRightRadius: height * 0.16,
          borderBottomRightRadius: height * 0.16,
          backgroundColor: rimColor,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
});
