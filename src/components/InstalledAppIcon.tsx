import * as IntentLauncher from 'expo-intent-launcher';
import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { LauncherKit, type IconStyle, type InstalledApp } from '../../modules/launcher-kit';
import { recordAppOpened } from '../recentApps';
import { ICON_SIZES, useLauncherSettings } from '../settings/LauncherSettings';
import { useTheme } from '../theme/ThemeContext';
import { Glass, softSurface } from './Glass';

const iconCache = new Map<string, string>();

export function openApp(packageName: string) {
  try {
    // A cloned or work app ("<package>@<profile>") opens in its own profile.
    if (packageName.includes('@')) LauncherKit?.launchProfileApp(packageName);
    else IntentLauncher.openApplication(packageName);
    recordAppOpened(packageName);
  } catch {
    // Uninstalled since the list was loaded.
  }
}

/** An app's icon drawn natively in the given style (data URI), '' until loaded. */
export function useAppIcon(packageName: string, iconStyle: IconStyle, tint: string, cornerRatio: number) {
  const cacheKey = `${packageName}|${iconStyle}|${tint}|${cornerRatio}`;
  const [loaded, setLoaded] = useState<{ key: string; uri: string } | null>(null);
  const icon = iconCache.get(cacheKey) ?? (loaded?.key === cacheKey ? loaded.uri : '');

  useEffect(() => {
    if (iconCache.has(cacheKey) || !LauncherKit) return;
    let cancelled = false;
    LauncherKit.getAppIconAsync(packageName, iconStyle, tint, cornerRatio)
      .then((uri) => {
        iconCache.set(cacheKey, uri);
        if (!cancelled) setLoaded({ key: cacheKey, uri });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [cacheKey, packageName, iconStyle, tint, cornerRatio]);

  return icon;
}

/**
 * An app's icon tile in the chosen icon style. Soft UI puts every icon on a
 * raised tile that sinks in while pressed; its glass glyphs would be light on
 * light, so glass icons show the app's own colors there.
 */
export function AppIconTile({ packageName, tile, pressed = false }: { packageName: string; tile: number; pressed?: boolean }) {
  const theme = useTheme();
  const { settings } = useLauncherSettings();
  const soft = theme.style === 'soft';
  const iconStyle: IconStyle = soft && settings.iconStyle === 'glass' ? 'colorful' : settings.iconStyle;
  // The theme's corner radius is defined for a 56dp tile; keep its proportion at any size.
  const cornerRatio = theme.radius.icon / 56;
  const radius = tile * cornerRatio;
  const icon = useAppIcon(packageName, iconStyle, theme.colors.iconForeground, cornerRatio);
  // Tinted and glass icons draw the app's symbol on a tile; the others are the whole icon.
  const glyphScale = soft
    ? iconStyle === 'tinted'
      ? 0.6
      : 0.74
    : iconStyle === 'tinted'
      ? 0.7
      : iconStyle === 'glass'
        ? 0.86
        : 1;

  return (
    <View
      style={[
        styles.tile,
        { width: tile, height: tile },
        soft
          ? softSurface(theme.colors, radius, { inset: pressed })
          : iconStyle === 'tinted' && { backgroundColor: theme.colors.iconBackground, borderRadius: radius },
      ]}
    >
      {!soft && iconStyle === 'glass' && <Glass radius={radius} intensity={1.1} style={StyleSheet.absoluteFill} />}
      {icon ? <Image source={{ uri: icon }} style={{ width: tile * glyphScale, height: tile * glyphScale }} /> : null}
    </View>
  );
}

/** An installed app's icon, redrawn in the theme's style when themed icons are on. */
export function InstalledAppIcon({
  app,
  showLabel = true,
  width = 72,
  tileSize,
  onOpened,
}: {
  app: InstalledApp;
  showLabel?: boolean;
  width?: number | `${number}%`;
  /** Override the icon size from settings (e.g. inside a widget). */
  tileSize?: number;
  /** Called after the app is launched (e.g. to close the drawer). */
  onOpened?: () => void;
}) {
  const theme = useTheme();
  const { settings } = useLauncherSettings();
  const soft = theme.style === 'soft';
  const tile = tileSize ?? ICON_SIZES[settings.iconSize];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={app.label}
      onPress={() => {
        openApp(app.packageName);
        onOpened?.();
      }}
      style={({ pressed }) => [styles.cell, { width }, pressed && !soft && styles.pressed]}
    >
      {({ pressed }) => (
        <>
          <AppIconTile packageName={app.packageName} tile={tile} pressed={pressed} />
          {showLabel && (
            <Text numberOfLines={1} style={[styles.label, { color: theme.colors.text, maxWidth: tile + 20 }]}>
              {app.label}
            </Text>
          )}
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cell: { alignItems: 'center' },
  pressed: { opacity: 0.6, transform: [{ scale: 0.95 }] },
  tile: { alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 12, marginTop: 8, textAlign: 'center' },
});
