import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentProps } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { openShortcut, type Shortcut } from '../apps';
import { ICON_SIZES, useLauncherSettings } from '../settings/LauncherSettings';
import { useTheme } from '../theme/ThemeContext';
import { PressScale } from './PressScale';

export function AppIcon({
  shortcut,
  showLabel = true,
  width = 72,
  tileSize,
  onPress,
}: {
  shortcut: Shortcut;
  showLabel?: boolean;
  width?: number | `${number}%`;
  /** Override the icon size from settings (the dock). */
  tileSize?: number;
  /** Overrides the default action of opening the shortcut. */
  onPress?: () => void;
}) {
  const theme = useTheme();
  const { settings } = useLauncherSettings();
  const tile = tileSize ?? ICON_SIZES[settings.iconSize];

  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={shortcut.label}
      onPress={onPress ?? (() => openShortcut(shortcut))}
      style={[styles.container, { width }]}
    >
      {shortcut.logo ? (
        // A full-color logo: white symbol on a colored tile.
        <LinearGradient
          colors={shortcut.logo.colors}
          start={{ x: 0.2, y: 0 }}
          end={{ x: 0.8, y: 1 }}
          style={[styles.tile, { width: tile, height: tile, borderRadius: (theme.radius.icon / 56) * tile }]}
        >
          <Ionicons name={shortcut.logo.icon as ComponentProps<typeof Ionicons>['name']} size={tile * 0.56} color="#FFFFFF" />
        </LinearGradient>
      ) : (
        <View
          style={[
            styles.tile,
            { width: tile, height: tile, backgroundColor: theme.colors.iconBackground, borderRadius: (theme.radius.icon / 56) * tile },
          ]}
        >
          <Text style={[styles.glyph, { fontSize: tile * 0.46 }]}>{shortcut.glyph}</Text>
        </View>
      )}
      {showLabel && (
        <Text numberOfLines={1} style={[styles.label, { color: theme.colors.text }]}>
          {shortcut.label}
        </Text>
      )}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center' },
  tile: { alignItems: 'center', justifyContent: 'center' },
  glyph: { fontSize: 26 },
  label: { fontSize: 12, marginTop: 6 },
});
