import { Linking, Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '../theme/ThemeContext';

export function SearchBar() {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="search"
      onPress={() => Linking.openURL('https://www.google.com').catch(() => {})}
      style={[styles.bar, { backgroundColor: theme.colors.searchBackground }]}
    >
      <Text style={[styles.text, { color: theme.colors.textMuted }]}>🔍  Search the web</Text>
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
