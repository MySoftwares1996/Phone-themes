import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '../theme/ThemeContext';

/** Shown when an over-the-air update has downloaded; tapping restarts into it. */
export function UpdateBanner({ visible, onApply }: { visible: boolean; onApply: () => void }) {
  const theme = useTheme();
  if (!visible) return null;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onApply}
      style={[styles.banner, { backgroundColor: theme.colors.accent }]}
    >
      <Text style={styles.text}>A new update is ready — tap to apply</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: {
    marginHorizontal: 20,
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  text: { color: '#0B1B2B', fontWeight: '600', textAlign: 'center' },
});
