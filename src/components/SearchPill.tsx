import Ionicons from '@expo/vector-icons/Ionicons';
import { type Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { md, useLightScheme } from '../pixel/md';

/** Pixel's search bar: a wide, round bar along the bottom of the app screen (on the home screen, search is in the dock). */
export function SearchPill({ onPress }: { onPress: () => void; swipe?: Animated.Value }) {
  useLightScheme(); // redraw when the light or dark scheme changes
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

const styles = StyleSheet.create({
  barWrap: { paddingHorizontal: 22, paddingTop: 4, paddingBottom: 10 },
  bar: { height: 54, borderRadius: 27, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, gap: 12 },
  barIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  barText: { fontSize: 16, flex: 1 },
});
