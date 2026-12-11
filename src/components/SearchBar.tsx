import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '../theme/ThemeContext';

/** Opens app search (which also offers a web search). */
export function SearchBar({ onPress }: { onPress: () => void }) {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="search"
      onPress={onPress}
      style={[styles.bar, { backgroundColor: theme.colors.searchBackground }]}
    >
      <Text style={[styles.text, { color: theme.colors.textMuted }]}>🔍  Search apps and web</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    marginHorizontal: 20,
    marginBottom: 16,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 999,
  },
  text: { fontSize: 15 },
});
