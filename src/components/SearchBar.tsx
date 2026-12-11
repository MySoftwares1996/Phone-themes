import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '../theme/ThemeContext';
import { Glass } from './Glass';

/** Opens app search (which also offers a web search). */
export function SearchBar({ onPress }: { onPress: () => void }) {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="search"
      onPress={onPress}
      style={({ pressed }) => [styles.wrap, pressed && styles.pressed]}
    >
      <Glass radius={26} style={styles.bar}>
        <Text style={[styles.text, { color: theme.colors.textMuted }]}>🔍  Search apps and web</Text>
      </Glass>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { marginHorizontal: 20, marginBottom: 16 },
  pressed: { transform: [{ scale: 0.98 }] },
  bar: { paddingVertical: 14, paddingHorizontal: 18 },
  text: { fontSize: 15 },
});
