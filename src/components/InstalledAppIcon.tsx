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
  const { iconStyle } = settings;
  const tint = theme.colors.iconForeground;
  const tileSize = 56;
  const cornerRatio = theme.radius.icon / tileSize;
  const cacheKey = `${app.packageName}|${iconStyle}|${tint}|${cornerRatio}`;
  const [loaded, setLoaded] = useState<{ key: string; uri: string } | null>(null);
  const icon = iconCache.get(cacheKey) ?? (loaded?.key === cacheKey ? loaded.uri : '');

  useEffect(() => {
    if (iconCache.has(cacheKey) || !LauncherKit) return;
    let cancelled = false;
    LauncherKit.getAppIconAsync(app.packageName, iconStyle, tint, cornerRatio)
      .then((uri) => {
        iconCache.set(cacheKey, uri);
        if (!cancelled) setLoaded({ key: cacheKey, uri });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [cacheKey, app.packageName, iconStyle, tint, cornerRatio]);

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
          iconStyle === 'tinted' && {
            backgroundColor: theme.colors.iconBackground,
            borderRadius: theme.radius.icon,
          },
        ]}
      >
        {icon ? (
          <Image source={{ uri: icon }} style={iconStyle === 'tinted' ? styles.tintedIcon : styles.fullIcon} />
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
  tintedIcon: { width: 40, height: 40 },
  fullIcon: { width: 56, height: 56 },
  label: { fontSize: 12, marginTop: 6, maxWidth: 76, textAlign: 'center' },
});
