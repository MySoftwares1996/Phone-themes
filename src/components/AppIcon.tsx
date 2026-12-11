import { Pressable, StyleSheet, Text, View } from 'react-native';

import { openShortcut, type Shortcut } from '../apps';
import { ICON_SIZES, useLauncherSettings } from '../settings/LauncherSettings';
import { useTheme } from '../theme/ThemeContext';
import { softSurface } from './Glass';

export function AppIcon({
  shortcut,
  showLabel = true,
  onPress,
}: {
  shortcut: Shortcut;
  showLabel?: boolean;
  /** Overrides the default action of opening the shortcut. */
  onPress?: () => void;
}) {
  const theme = useTheme();
  const tile = ICON_SIZES[useLauncherSettings().settings.iconSize];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={shortcut.label}
      onPress={onPress ?? (() => openShortcut(shortcut))}
      style={({ pressed }) => [styles.container, pressed && theme.style !== 'soft' && styles.pressed]}
    >
      {({ pressed }) => {
        const radius = (theme.radius.icon / 56) * tile;
        return (
          <>
            <View
              style={[
                styles.tile,
                { width: tile, height: tile },
                theme.style === 'soft'
                  ? softSurface(theme.colors, radius, { inset: pressed })
                  : { backgroundColor: theme.colors.iconBackground, borderRadius: radius },
              ]}
            >
              <Text style={[styles.glyph, { fontSize: tile * 0.46 }]}>{shortcut.glyph}</Text>
            </View>
            {showLabel && (
              <Text numberOfLines={1} style={[styles.label, { color: theme.colors.text }]}>
                {shortcut.label}
              </Text>
            )}
          </>
        );
      }}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { width: 72, alignItems: 'center' },
  pressed: { opacity: 0.6, transform: [{ scale: 0.95 }] },
  tile: { alignItems: 'center', justifyContent: 'center' },
  glyph: { fontSize: 26 },
  label: { fontSize: 12, marginTop: 6 },
});
