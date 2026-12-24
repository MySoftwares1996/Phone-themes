import * as IntentLauncher from 'expo-intent-launcher';
import { useEffect, useState } from 'react';
import { AppState, Image, StyleSheet, View } from 'react-native';
import { Text } from '../design/systemFont';

import { LauncherKit, type InstalledApp } from '../../modules/launcher-kit';
import { md, useLightScheme } from '../pixel/md';
import { CORNER, ICON_DP } from '../settings/homeOptions';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { recordAppOpened } from '../openedApps';
import { useTheme } from '../theme/ThemeContext';
import { glassIconFor, glassKind, isOwnPicture } from '../icons/glassIcons';
import { GlassTile } from './GlassTile';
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
  kit.getAppIconAsync(packageName, corner);

function remember(key: string, uri: string) {
  // Forget the oldest icons past a limit.
  if (iconCache.size >= 800) iconCache.delete(iconCache.keys().next().value as string);
  iconCache.set(key, uri);
}

/** An app's picture: the launcher's glass one where it has one, else the app's own (data URI), '' until loaded. */
export function useAppIcon(packageName: string, corner: number) {
  const cacheKey = cacheKeyOf(packageName, corner);
  const [loaded, setLoaded] = useState<{ key: string; uri: string } | null>(null);
  const ours = glassIconFor(packageName);
  const icon = ours || (iconCache.get(cacheKey) ?? (loaded?.key === cacheKey ? loaded.uri : ''));

  useEffect(() => {
    if (ours || iconCache.has(cacheKey) || !LauncherKit) return;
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
  }, [ours, cacheKey, packageName, corner]);

  return icon;
}

/**
 * Reads every app's icon quietly in the background a little after the home screen is up, so the first swipe
 * into the app drawer finds them ready instead of blank tiles filling in. Two at a time, only while the
 * launcher is in front, and only icons not read yet.
 */
export function useIconPreload(apps: InstalledApp[]) {
  const iconCorner = CORNER[useLauncherSettings().settings.iconShape];
  useEffect(() => {
    const kit = LauncherKit;
    if (!kit || apps.length === 0) return;
    let stopped = false;
    const queue = apps.map((a) => a.packageName).filter((p) => !glassKind(p));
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

/** An app's icon as the chosen shape and colour. */
export function IconImage({ uri, size, corner }: { uri: string; size: number; corner: number }) {
  const { settings } = useLauncherSettings();
  useLightScheme(); // themed icons follow the phone's colours
  // The launcher's own pictures bring their own tile and shadow: nothing is cut off them.
  const own = isOwnPicture(uri);
  const shape = { width: size, height: size, borderRadius: own ? 0 : size * corner };
  const picture = settings.themedIcons ? (
        // Grey first, then the theme colour over the icon's own pixels only.
        <View>
          <Image source={{ uri }} style={[shape, styles.grey]} />
          <Image source={{ uri }} style={[shape, styles.tint, { tintColor: md.primary }]} />
        </View>
      ) : (
    <Image source={{ uri }} style={shape} />
  );
  return own ? (
    picture
  ) : (
    <GlassTile size={size} radius={size * corner}>
      {picture}
    </GlassTile>
  );
}

/** An installed app: its own icon and its name. Tap opens it. */
export function InstalledAppIcon({
  app,
  showLabel = true,
  width = 72,
  tileSize,
  onOpened,
  onLongPress,
}: {
  app: InstalledApp;
  showLabel?: boolean;
  width?: number | `${number}%`;
  /** The icon's size where it is not the chosen one (the dock, a widget). */
  tileSize?: number;
  /** Called after the app is launched (e.g. to close the drawer). */
  onOpened?: () => void;
  /** What holding it does, where that means something (a widget: edit the widgets). */
  onLongPress?: () => void;
}) {
  const theme = useTheme();
  const { settings } = useLauncherSettings();
  const tile = tileSize ?? ICON_DP[settings.iconSize];
  const corner = CORNER[settings.iconShape];
  const icon = useAppIcon(app.packageName, corner);

  return (
    <Press
      accessibilityLabel={app.label}
      onPress={() => {
        openApp(app.packageName);
        onOpened?.();
      }}
      onLongPress={onLongPress}
      style={{ width }}
    >
      <View style={[styles.tile, { width: tile, height: tile }]}>
        {icon ? (
          <IconImage uri={icon} size={tile} corner={corner} />
        ) : (
          // While the icon is read: a soft tile, so the grid never looks empty.
          <View style={[styles.waiting, { width: tile * 0.86, height: tile * 0.86, borderRadius: tile * corner }]} />
        )}
      </View>
      {showLabel && (
        <Text numberOfLines={1} style={[styles.label, { color: theme.colors.text, maxWidth: tile + 20 }]}>
          {app.label}
        </Text>
      )}
    </Press>
  );
}

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center' },
  grey: { filter: [{ grayscale: 1 }] },
  tint: { position: 'absolute', top: 0, left: 0, opacity: 0.55 },
  waiting: { backgroundColor: 'rgba(255,255,255,0.10)' },
  label: { fontSize: 12, marginTop: 6, textAlign: 'center' },
});
