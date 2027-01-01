import { memo, useEffect, useRef, useState, type ComponentRef } from 'react';
import { AppState, Image, Platform, StyleSheet, ToastAndroid, View } from 'react-native';
import { Text } from '../design/systemFont';

import { LauncherKit, type InstalledApp } from '../../modules/launcher-kit';
import { md, useLightScheme } from '../pixel/md';
import { CORNER, ICON_DP } from '../settings/homeOptions';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { recordAppOpened } from '../openedApps';
import { showAppMenu } from '../appMenu';
import { askToConfirm } from '../confirm';
import { readInLine } from '../iconLine';
import { restOf, untilWords, useResting } from '../rest';
import { placeOf, startApp, type Place } from '../startApp';
import { takeOff, type Lifted } from '../takeOff';
import { useTheme } from '../theme/ThemeContext';
import { Press } from './Press';
import { noted } from '../support/errorLog';

const iconCache = new Map<string, string>();
/** The icon of each app in the shape it was last read in: near enough until the wanted one is there. */
const lastIcons = new Map<string, string>();

/**
 * Opens an app. One that was set aside for a while is asked about first; `anyway` skips the question. `onOpened`
 * runs once it was opened (or tried), so that whatever it was tapped in stays put if the answer is Cancel. `from`: the
 * icon it comes out of, else the place the finger came down. `lifted`: that icon, which comes up as the app opens.
 */
export function openApp(packageName: string, { anyway = false, onOpened, from, lifted }: { anyway?: boolean; onOpened?: () => void; from?: Place; lifted?: Lifted } = {}) {
  const rest = anyway ? undefined : restOf(packageName);
  if (rest) {
    askToConfirm({
      title: `${rest.label} is resting`,
      body: `You set it aside until ${untilWords(rest.until, new Date())}.`,
      action: 'Open anyway',
      onYes: () => openApp(packageName, { anyway: true, onOpened, from, lifted }),
    });
    return;
  }
  const start = () => {
    try {
      startApp(packageName, from);
      recordAppOpened(packageName);
    } catch (e) {
      // Uninstalled since the list was loaded, or a work app that is paused.
      noted('openApp')(e);
      if (Platform.OS === 'android') ToastAndroid.show('Could not open this app', ToastAndroid.SHORT);
    }
    onOpened?.();
  };
  if (lifted) takeOff(start, lifted);
  else start();
}

/** Icons are remembered by app and corner shape (only old square icons are cut to it). */
const cacheKeyOf = (packageName: string, corner: number) => `${packageName}|${corner}`;

/** Reads the app's own icon from the phone. */
const readIcon = (kit: NonNullable<typeof LauncherKit>, packageName: string, corner: number) =>
  readInLine(cacheKeyOf(packageName, corner), () => kit.getAppIconAsync(packageName, corner));

function remember(key: string, uri: string) {
  // Not read this time (the app was just being updated): asked for again the next time it is shown.
  if (!uri) return;
  // Forget the oldest icons past a limit.
  if (iconCache.size >= 800) iconCache.delete(iconCache.keys().next().value as string);
  iconCache.set(key, uri);
  lastIcons.set(key.slice(0, key.lastIndexOf('|')), uri);
}

/** An app's own icon (data URI), '' until loaded. */
export const useAppIcon = (packageName: string, corner: number) => useIcon(packageName, corner).icon;

/** `none`: the phone was asked, and gives no icon for this app. */
export function useIcon(packageName: string, corner: number) {
  const cacheKey = cacheKeyOf(packageName, corner);
  const [loaded, setLoaded] = useState<{ key: string; uri: string } | null>(null);
  const read = loaded?.key === cacheKey ? loaded.uri : undefined;
  const icon = iconCache.get(cacheKey) || read || lastIcons.get(packageName) || '';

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

  return { icon, none: !icon && read === '' };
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

/** An app's icon as the chosen shape and colour. */
export function IconImage({ uri, size, corner }: { uri: string; size: number; corner: number }) {
  const { settings } = useLauncherSettings();
  useLightScheme(); // themed icons follow the phone's colours
  // "System" shows the icon exactly as the phone draws it: nothing is cut off.
  const shape = { width: size, height: size, borderRadius: settings.iconShape === 'system' ? 0 : size * corner };
  if (!settings.themedIcons) return <Image source={{ uri }} style={shape} />;
  // Grey first, then the theme colour over the icon's own pixels only.
  return (
    <View>
      <Image source={{ uri }} style={[shape, styles.grey]} />
      <Image source={{ uri }} style={[shape, styles.tint, { tintColor: md.primary }]} />
    </View>
  );
}

/** An installed app: its own icon and its name. Tap opens it. Drawn again only when something about it changes. */
export const InstalledAppIcon = memo(function InstalledAppIcon({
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
  /** What holding it does instead of showing the app's menu (in a widget: edit the widgets). */
  onLongPress?: (held?: Lifted) => void;
}) {
  const theme = useTheme();
  const { settings } = useLauncherSettings();
  const tile = tileSize ?? ICON_DP[settings.iconSize];
  const corner = CORNER[settings.iconShape];
  const icon = useAppIcon(app.packageName, corner);
  const resting = useResting(app.packageName);
  const picture = useRef<ComponentRef<typeof View>>(null);
  /** The icon as it lies there, for what grows out of it. */
  const held = (): Lifted | undefined => {
    const place = placeOf(picture.current);
    return place && icon ? { place, node: <IconImage uri={icon} size={tile} corner={corner} /> } : undefined;
  };

  return (
    <Press
      accessibilityLabel={resting ? `${app.label}, resting` : app.label}
      onPress={() => {
        const lifted = held();
        openApp(app.packageName, { onOpened, from: lifted?.place ?? placeOf(picture.current), lifted });
      }}
      onLongPress={() => (onLongPress ? onLongPress(held()) : showAppMenu(app, undefined, held()))}
      style={{ width }}
    >
      <View ref={picture} collapsable={false} style={[styles.tile, { width: tile, height: tile }, resting && styles.resting]}>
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
});

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center' },
  resting: { opacity: 0.4 },
  grey: { filter: [{ grayscale: 1 }] },
  tint: { position: 'absolute', top: 0, left: 0, opacity: 0.55 },
  waiting: { backgroundColor: 'rgba(255,255,255,0.10)' },
  label: { fontSize: 13, marginTop: 6, textAlign: 'center' },
});
