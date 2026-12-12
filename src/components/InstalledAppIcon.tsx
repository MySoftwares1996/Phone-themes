import * as IntentLauncher from 'expo-intent-launcher';
import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { LauncherKit, type IconStyle, type InstalledApp } from '../../modules/launcher-kit';
import { emitAppLaunch } from '../launchEvents';
import { recordAppOpened } from '../recentApps';
import { ICON_SIZES, useLauncherSettings } from '../settings/LauncherSettings';
import { useTheme } from '../theme/ThemeContext';
import { useAppMenu } from './AppMenu';
import { GlowTile, shownStyle, useAppColor } from './GlowIcon';
import { Glass } from './Glass';
import { useBadge } from '../hooks/useBadges';
import { PressScale } from './PressScale';

const iconCache = new Map<string, string>();

export function openApp(packageName: string) {
  try {
    // A cloned or work app ("<package>@<profile>") opens in its own profile.
    emitAppLaunch();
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
    // Glow draws its own tile; the app's glyph on it is the same light glyph as Glass.
    LauncherKit.getAppIconAsync(packageName, iconStyle === 'glow' ? 'glass' : iconStyle, tint, cornerRatio)
      .then((uri) => {
        // Switching themes or styles makes new keys: forget the oldest icons past a limit.
        if (iconCache.size >= 800) iconCache.delete(iconCache.keys().next().value as string);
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
  const iconStyle = shownStyle(settings.iconStyle);
  const tint = theme.colors.iconForeground;
  // The theme's corner radius is defined for a 56dp tile; keep its proportion at any size.
  const cornerRatio = theme.radius.icon / 56;
  const tile = tileSize ?? ICON_SIZES[settings.iconSize];
  // Tinted and glass icons draw the app's symbol on a tile; the others are the whole icon.
  const glyphScale = iconStyle === 'tinted' ? 0.7 : iconStyle === 'glass' || iconStyle === 'glow' ? 0.86 : 1;
  const icon = useAppIcon(app.packageName, iconStyle, tint, cornerRatio);
  const openMenu = useAppMenu();
  const badge = useBadge(app.packageName);
  const glow = useAppColor(app.packageName, iconStyle === 'glow');

  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={app.label}
      onPress={() => {
        openApp(app.packageName);
        onOpened?.();
      }}
      onLongPress={() => openMenu(app)}
      style={[styles.cell, { width }]}
    >
      <View
        style={[
          styles.tile,
          { width: tile, height: tile },
          iconStyle === 'tinted' && {
            backgroundColor: theme.colors.iconBackground,
            borderRadius: tile * cornerRatio,
          },
        ]}
      >
        {iconStyle === 'glass' && <Glass radius={tile * cornerRatio} intensity={1.1} style={StyleSheet.absoluteFill} />}
        {iconStyle === 'glow' && (
          <View style={StyleSheet.absoluteFill}>
            <GlowTile size={tile} radius={tile * cornerRatio} color={glow} />
          </View>
        )}
        {icon ? (
          <Image source={{ uri: icon }} style={{ width: tile * glyphScale, height: tile * glyphScale }} />
        ) : (
          // While the icon is drawn: a soft tile, so the grid never looks empty.
          <View
            style={{
              width: tile * 0.86,
              height: tile * 0.86,
              borderRadius: tile * cornerRatio,
              backgroundColor: 'rgba(255,255,255,0.10)',
            }}
          />
        )}
        {badge > 0 && settings.badges && (
          <View style={styles.badge} pointerEvents="none">
            <Text style={styles.badgeText}>{badge > 99 ? '99+' : badge}</Text>
          </View>
        )}
      </View>
      {showLabel && (
        <Text numberOfLines={1} style={[styles.label, { color: theme.colors.text, maxWidth: tile + 20 }]}>
          {app.label}
        </Text>
      )}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  cell: { alignItems: 'center' },
  tile: { alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    backgroundColor: '#FF3B30',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  label: { fontSize: 12, marginTop: 6, textAlign: 'center' },
});
