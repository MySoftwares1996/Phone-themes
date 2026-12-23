import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentProps } from 'react';
import { StyleSheet } from 'react-native';

import { openShortcut, type Shortcut } from '../apps';
import { CORNER } from '../settings/homeOptions';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { Press } from './Press';

/** A dock icon until the phone's own app for the job is known: a white symbol on a colored tile. */
export function AppIcon({ shortcut, tileSize: tile }: { shortcut: Shortcut; tileSize: number }) {
  const corner = CORNER[useLauncherSettings().settings.iconShape];

  return (
    <Press accessibilityLabel={shortcut.label} onPress={() => openShortcut(shortcut)} style={styles.full}>
      <LinearGradient
        colors={shortcut.logo.colors}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={[styles.tile, { width: tile, height: tile, borderRadius: corner * tile }]}
      >
        <Ionicons name={shortcut.logo.icon as ComponentProps<typeof Ionicons>['name']} size={tile * 0.56} color="#FFFFFF" />
      </LinearGradient>
    </Press>
  );
}

const styles = StyleSheet.create({
  full: { width: '100%' },
  tile: { alignItems: 'center', justifyContent: 'center' },
});
