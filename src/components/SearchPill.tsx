import Ionicons from '@expo/vector-icons/Ionicons';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { md, usePixel } from '../pixel/md';
import { useTheme } from '../theme/ThemeContext';
import { Glass } from './Glass';

/**
 * The small "Search" capsule of the iOS 26 home screen: a magnifier and the word, centred just above the
 * dock (and at the bottom of the app drawer). Tapping it opens the app search.
 */
export function SearchPill({ onPress, swipe }: { onPress: () => void; swipe?: Animated.Value }) {
  const theme = useTheme();
  const pixel = usePixel();
  if (pixel) {
    // Pixel's search bar: a wide, round bar along the bottom of the home screen.
    return (
      <View style={styles.barWrap}>
        <Pressable
          accessibilityRole="search"
          accessibilityLabel="Search apps"
          onPress={onPress}
          style={({ pressed }) => [styles.bar, { backgroundColor: md.surfaceContainerHigh }, pressed && { opacity: 0.85 }]}
        >
          <View style={[styles.barIcon, { backgroundColor: md.primaryContainer }]}>
            <Ionicons name="search" size={18} color={md.onPrimaryContainer} />
          </View>
          <Text style={[styles.barText, { color: md.onSurfaceVariant }]}>Search</Text>
        </Pressable>
      </View>
    );
  }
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
  barWrap: { paddingHorizontal: 22, paddingTop: 4, paddingBottom: 10 },
  bar: { height: 54, borderRadius: 27, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, gap: 12 },
  barIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  barText: { fontSize: 16, flex: 1 },
});
