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
      hitSlop={hitSlopFor(30)}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
    >
      <Ionicons name="search" size={13} color="#FFFFFF" />
      <Text style={styles.text}>Search</Text>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 30,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    // Smoked glass: the white word on it is read as well over a pale petal as over a dark one.
    backgroundColor: 'rgba(16,20,32,0.3)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.26)',
  },
  pressed: { opacity: 0.6 },
  text: { ...type.button, fontSize: 13, color: '#FFFFFF' },
});
