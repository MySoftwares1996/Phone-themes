import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet } from 'react-native';
import { Text } from '../design/systemFont';

import { radius, space, touch, type } from '../design/tokens';

/** The search bar above the dock: opens the app drawer with the cursor in its search field. */
export function SearchBar({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="search" accessibilityLabel="Search apps and web" onPress={onPress} style={styles.bar}>
      <Ionicons name="search" size={18} color="rgba(255,255,255,0.85)" />
      <Text style={styles.text}>Search apps and web</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: touch.min,
    marginHorizontal: space.md,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  text: { ...type.body, color: 'rgba(255,255,255,0.85)' },
});
