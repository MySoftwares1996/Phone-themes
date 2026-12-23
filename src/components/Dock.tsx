import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { DefaultApps, InstalledApp } from '../../modules/launcher-kit';
import type { Shortcut } from '../apps';
import { space } from '../design/tokens';
import { md, mdDark, useLightScheme } from '../pixel/md';
import { ICON_SIZES, useLauncherSettings } from '../settings/LauncherSettings';
import { AppIcon } from './AppIcon';
import { shownStyle } from './GlowIcon';
import { InstalledAppIcon } from './InstalledAppIcon';
import { PressScale } from './PressScale';

type Props = {
  shortcuts: Shortcut[];
  defaults: DefaultApps;
  apps: InstalledApp[];
  /** Opens the app list with the search field ready. */
  onSearch: () => void;
};

/** On a tablet or a phone on its side the dock stays a comfortable width, in the middle. */
const MAX_WIDTH = 520;

/** The icon size that lets `count` icons share the dock: the size from Settings, or less on a narrow screen. */
export function dockTile(windowWidth: number, count: number, wanted: number) {
  const inner = Math.min(windowWidth - space.md * 2, MAX_WIDTH) - space.sm * 2;
  return Math.max(40, Math.min(wanted, Math.floor(inner / count) - 6));
}

/**
 * The one bar at the bottom of the home screen: the phone's own default apps (generic shortcuts until they are
 * known), then search as the last button.
 */
export function Dock({ shortcuts, defaults, apps, onSearch }: Props) {
  useLightScheme(); // redraw when the light or dark scheme changes
  const { settings } = useLauncherSettings();
  const { width } = useWindowDimensions();
  const tile = dockTile(width, shortcuts.length + 1, ICON_SIZES[settings.iconSize]);
  // Tinted icons are white glyphs on a see-through tile: they need the dark bar to be seen.
  const c = shownStyle(settings.iconStyle) === 'tinted' ? mdDark : md;
  const radius = Math.min(32, tile / 2 + space.sm);

  return (
    <View style={styles.dock}>
      {/* The bar's colour is its own layer, so the wallpaper shows through it but not through the icons. */}
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.bar, { borderRadius: radius, backgroundColor: c.surfaceContainerHigh }]}
      />
      {shortcuts.map((s) => {
        const pkg = defaults[s.key as keyof DefaultApps];
        const app = pkg ? apps.find((a) => a.packageName === pkg) : undefined;
        return (
          <View key={s.key} style={styles.cell}>
            {app ? (
              <InstalledAppIcon app={app} showLabel={false} width="100%" tileSize={tile} />
            ) : (
              <AppIcon shortcut={s} showLabel={false} width="100%" tileSize={tile} />
            )}
          </View>
        );
      })}
      <View style={styles.cell}>
        <PressScale accessibilityRole="button" accessibilityLabel="Search apps" onPress={onSearch} style={styles.search}>
          <View style={[styles.circle, { width: tile, height: tile, borderRadius: tile / 2, backgroundColor: c.primaryContainer }]}>
            <Ionicons name="search" size={Math.round(tile * 0.42)} color={c.onPrimaryContainer} />
          </View>
        </PressScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    width: '100%',
    maxWidth: MAX_WIDTH + space.md * 2,
    marginTop: space.sm,
    marginBottom: 10,
    paddingHorizontal: space.md + space.sm,
    paddingVertical: 10,
  },
  bar: { left: space.md, right: space.md, opacity: 0.82 },
  cell: { flex: 1 },
  search: { width: '100%', alignItems: 'center' },
  circle: { alignItems: 'center', justifyContent: 'center' },
});
