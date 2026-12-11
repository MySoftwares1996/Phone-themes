import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * The pill at the bottom of the control and notification centres: shows that
 * the sheet swipes up to close (the swipe works anywhere), and a tap closes it
 * too. Sits above Android's own gesture bar so the two aren't confused.
 */
export function SheetGrabber({ opacity, onPress, label }: { opacity: Animated.AnimatedInterpolation<number>; onPress: () => void; label: string }) {
  const insets = useSafeAreaInsets();
  return (
    <Animated.View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + 14, opacity }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={16} style={styles.hit}>
        <View style={styles.pill} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  hit: { width: 120, height: 36, alignItems: 'center', justifyContent: 'center' },
  pill: {
    width: 48,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.85)',
    // Dark rim, so it shows on light apps behind the sheet too.
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0,0,0,0.35)',
  },
});
