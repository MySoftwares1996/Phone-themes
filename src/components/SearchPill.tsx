import Ionicons from '@expo/vector-icons/Ionicons';
import { Animated, Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '../theme/ThemeContext';
import { Glass } from './Glass';

/**
 * The small "Search" capsule of the iOS 26 home screen: a magnifier and the word, centred just above the
 * dock (and at the bottom of the app drawer). Tapping it opens the app search.
 */
export function SearchPill({ onPress, swipe }: { onPress: () => void; swipe?: Animated.Value }) {
  const theme = useTheme();
  // While the home pages are swiped the page dots take its place (see HomePages' pageSwipe).
  const fade = swipe ? { opacity: swipe.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) } : null;
  return (
    <Animated.View style={[styles.wrap, fade]} pointerEvents="box-none">
      <Pressable accessibilityRole="search" accessibilityLabel="Search" onPress={onPress} hitSlop={12}>
        <Glass radius={17} style={styles.pill}>
          <Ionicons name="search" size={13} color={theme.colors.textMuted} />
          <Text style={[styles.text, { color: theme.colors.textMuted }]}>Search</Text>
        </Glass>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', paddingVertical: 6 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 18, height: 34 },
  text: { fontSize: 14, fontWeight: '500' },
});
