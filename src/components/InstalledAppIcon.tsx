import * as IntentLauncher from 'expo-intent-launcher';
import { useEffect, useState } from 'react';
import { AppState, Image, StyleSheet, Text, View } from 'react-native';

import { LauncherKit, type InstalledApp } from '../../modules/launcher-kit';
import { appGrid } from '../design/tokens';
import { recordAppOpened } from '../openedApps';
import { useTheme } from '../theme/ThemeContext';
import { useAppMenu } from './AppMenu';
import { Press } from './Press';
import { noted } from '../support/errorLog';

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

/** Icons are remembered by app and corner shape (only old square icons are cut to it). */
const cacheKeyOf = (packageName: string, corner: number) => `${packageName}|${corner}`;

/** Reads the app's own icon from the phone. */
const readIcon = (kit: NonNullable<typeof LauncherKit>, packageName: string, corner: number) =>
  kit.getAppIconAsync(packageName, 'original', '#FFFFFF', corner);

function remember(key: string, uri: string) {
  // Forget the oldest icons past a limit.
  if (iconCache.size >= 800) iconCache.delete(iconCache.keys().next().value as string);
  iconCache.set(key, uri);
}

/** An app's own icon (data URI), '' until loaded. */
export function useAppIcon(packageName: string, corner: number) {
  const cacheKey = cacheKeyOf(packageName, corner);
  const [loaded, setLoaded] = useState<{ key: string; uri: string } | null>(null);
  const icon = iconCache.get(cacheKey) ?? (loaded?.key === cacheKey ? loaded.uri : '');

  useEffect(() => {
    if (iconCache.has(cacheKey) || !LauncherKit) return;
    let cancelled = false;
    readIcon(LauncherKit, packageName, corner)
      .then((uri) => {
        remember(cacheKey, uri);
        if (!cancelled) setLoaded({ key: cacheKey, uri });
      })
      .catch(noted('InstalledAppIcon'));
    return () => {
      cancelled = true;
    };
  }, [cacheKey, packageName, corner]);

  return icon;
}

/**
 * Reads every app's icon quietly in the background a little after the home screen is up, so the first swipe
 * into the app drawer finds them ready instead of blank tiles filling in. Two at a time, only while the
 * launcher is in front, and only icons not read yet.
 */
export function useIconPreload(apps: InstalledApp[]) {
  const { iconCorner } = useTheme();
  useEffect(() => {
    const kit = LauncherKit;
    if (!kit || apps.length === 0) return;
    let stopped = false;
    const queue = apps.map((a) => a.packageName);
    const worker = async () => {
      while (!stopped && queue.length > 0) {
        if (AppState.currentState !== 'active') {
          await new Promise((r) => setTimeout(r, 1500));
          continue;
        }
        const pkg = queue.shift()!;
        const key = cacheKeyOf(pkg, iconCorner);
        if (iconCache.has(key)) continue;
        try {
          const uri = await readIcon(kit, pkg, iconCorner);
          if (stopped) return;
          remember(key, uri);
        } catch {
          // Uninstalled meanwhile: skip it.
        }
      }
    };
    // After the home screen has settled, so it never competes with the first frames.
    const start = setTimeout(() => {
      void worker();
      void worker();
    }, 2500);
    return () => {
      stopped = true;
      clearTimeout(start);
    };
  }, [apps, iconCorner]);
}

/** An installed app: its own icon and its name. Tap opens it, hold opens its menu. */
export function InstalledAppIcon({
  app,
  showLabel = true,
  width = 72,
  tileSize: tile = appGrid.icon,
  labelLines = 1,
  onOpened,
}: {
  app: InstalledApp;
  showLabel?: boolean;
  width?: number | `${number}%`;
  /** The icon's size where it is not the app grid's (the dock, a widget). */
  tileSize?: number;
  /** How many lines the name may take (two where names are long and apps look alike). */
  labelLines?: number;
  /** Called after the app is launched (e.g. to close the drawer). */
  onOpened?: () => void;
}) {
  const theme = useTheme();
  const icon = useAppIcon(app.packageName, theme.iconCorner);
  const openMenu = useAppMenu();

  return (
    <Press
      accessibilityLabel={app.label}
      onPress={() => {
        openApp(app.packageName);
        onOpened?.();
      }}
      onLongPress={() => openMenu(app)}
      style={{ width }}
    >
      <View style={[styles.tile, { width: tile, height: tile }]}>
        {icon ? (
          <Image source={{ uri: icon }} style={{ width: tile, height: tile }} />
        ) : (
          // While the icon is read: a soft tile, so the grid never looks empty.
          <View style={[styles.waiting, { width: tile * 0.86, height: tile * 0.86, borderRadius: tile * theme.iconCorner }]} />
        )}
      </View>
      {showLabel && (
        <Text numberOfLines={labelLines} style={[styles.label, { color: theme.colors.text, maxWidth: tile + 20 }]}>
          {app.label}
        </Text>
      )}
    </Press>
  );
}

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center' },
  waiting: { backgroundColor: 'rgba(255,255,255,0.10)' },
  label: { fontSize: 12, marginTop: 6, textAlign: 'center' },
});
