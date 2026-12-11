import * as IntentLauncher from 'expo-intent-launcher';
import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { LauncherKit, type InstalledApp } from '../../modules/launcher-kit';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { useTheme } from '../theme/ThemeContext';

const iconCache = new Map<string, string>();

export function openApp(packageName: string) {
  try {
    IntentLauncher.openApplication(packageName);
  } catch {
    // Uninstalled since the list was loaded.
  }
}

/** An installed app's icon, redrawn in the theme's style when themed icons are on. */
export function InstalledAppIcon({
  app,
  showLabel = true,
  width = 72,
  onOpened,
}: {
  app: InstalledApp;
  showLabel?: boolean;
  width?: number | `${number}%`;
  /** Called after the app is launched (e.g. to close the drawer). */
  onOpened?: () => void;
}) {
  const theme = useTheme();
  const { settings } = useLauncherSettings();
  const tint = theme.colors.iconForeground;
  const cacheKey = `${app.packageName}|${settings.themedIcons ? tint : 'original'}`;
  const [icon, setIcon] = useState(() => iconCache.get(cacheKey) ?? '');

  useEffect(() => {
    const cached = iconCache.get(cacheKey);
    if (cached !== undefined) {
      setIcon(cached);
      return;
    }
    if (!LauncherKit) return;
    let cancelled = false;
    LauncherKit.getAppIconAsync(app.packageName, settings.themedIcons, tint)
      .then((uri) => {
        iconCache.set(cacheKey, uri);
        if (!cancelled) setIcon(uri);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [cacheKey, app.packageName, settings.themedIcons, tint]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={app.label}
      onPress={() => {
        openApp(app.packageName);
        onOpened?.();
      }}
      style={({ pressed }) => [styles.cell, { width }, pressed && styles.pressed]}
    >
      <View
        style={[
          styles.tile,
          settings.themedIcons && {
            backgroundColor: theme.colors.iconBackground,
            borderRadius: theme.radius.icon,
          },
        ]}
      >
        {icon ? (
          <Image source={{ uri: icon }} style={settings.themedIcons ? styles.themedIcon : styles.originalIcon} />
        ) : null}
      </View>
      {showLabel && (
        <Text numberOfLines={1} style={[styles.label, { color: theme.colors.text }]}>
          {app.label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cell: { alignItems: 'center' },
  pressed: { opacity: 0.6, transform: [{ scale: 0.95 }] },
  tile: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  themedIcon: { width: 40, height: 40 },
  originalIcon: { width: 56, height: 56 },
  label: { fontSize: 12, marginTop: 6, maxWidth: 76, textAlign: 'center' },
});
