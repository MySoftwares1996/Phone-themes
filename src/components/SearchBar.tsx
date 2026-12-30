import Ionicons from '@expo/vector-icons/Ionicons';
import { memo } from 'react';
import { StyleSheet } from 'react-native';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';

import { hitSlopFor, radius, space, type } from '../design/tokens';

/** The small Search button above the dock, as on an iPhone: opens the search screen. */
export const SearchBar = memo(function SearchBar({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="search"
      accessibilityLabel="Search apps and web"
      onPress={onPress}
      hitSlop={hitSlopFor(44)}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
    >
      <Ionicons name="search" size={16} color="#FFFFFF" />
      <Text style={styles.text}>Search</Text>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 44,
    paddingHorizontal: space.xl,
    borderRadius: radius.pill,
    // Smoked glass: the white word on it is read as well over a pale petal as over a dark one.
    backgroundColor: 'rgba(34,20,28,0.34)',
    boxShadow: 'inset 0px 2px 3px -1.5px rgba(255,255,255,0.34), 0px 10px 28px rgba(0,0,0,0.1)',
  },
  pressed: { opacity: 0.6 },
  text: { ...type.button, fontSize: 15, color: '#FFFFFF' },
});
