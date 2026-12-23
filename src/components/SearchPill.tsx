import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { md, useLightScheme } from '../pixel/md';

/** Pixel's search bar: a wide, round bar along the bottom of the app screen (on the home screen, search is in the dock). */
export function SearchPill({ label, onPress }: { label: string; onPress: () => void }) {
  useLightScheme(); // redraw when the light or dark scheme changes
  return (
    <View style={styles.barWrap}>
      <Pressable
        accessibilityRole="search"
        accessibilityLabel={label}
        onPress={onPress}
        style={({ pressed }) => [styles.bar, { backgroundColor: md.surfaceContainerHigh }, pressed && { opacity: 0.85 }]}
      >
        <View style={[styles.barIcon, { backgroundColor: md.primaryContainer }]}>
          <Ionicons name="search" size={18} color={md.onPrimaryContainer} />
        </View>
        <Text style={[styles.barText, { color: md.onSurfaceVariant }]}>{label}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  barWrap: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 10 },
  bar: { height: 52, borderRadius: 26, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 7, gap: 12 },
  barIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  barText: { fontSize: 16, flex: 1 },
});
