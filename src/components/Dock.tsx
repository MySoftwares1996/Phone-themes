import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { DefaultApps, InstalledApp } from '../../modules/launcher-kit';
import type { Shortcut } from '../apps';
import { appGrid, space } from '../design/tokens';
import { md, useLightScheme } from '../pixel/md';
import { ICON_DP } from '../settings/homeOptions';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { AppIcon } from './AppIcon';
import { InstalledAppIcon } from './InstalledAppIcon';

type Props = {
  shortcuts: Shortcut[];
  defaults: DefaultApps;
  apps: InstalledApp[];
};

/** On a tablet or a phone on its side the dock stays a comfortable width, in the middle. */
const MAX_WIDTH = 520;

/** The icon size that lets `count` icons share the dock: the chosen one, or less on a narrow screen. */
export function dockTile(windowWidth: number, count: number, size: number = appGrid.icon) {
  const inner = Math.min(windowWidth - space.md * 2, MAX_WIDTH) - space.sm * 2;
  return Math.max(40, Math.min(size, Math.floor(inner / count) - 6));
}

/**
 * The one bar at the bottom of the home screen: the phone's own default apps (generic shortcuts until they are
 * known).
 */
export function Dock({ shortcuts, defaults, apps }: Props) {
  useLightScheme(); // redraw when the light or dark scheme changes
  const { width } = useWindowDimensions();
  const tile = dockTile(width, shortcuts.length, ICON_DP[useLauncherSettings().settings.iconSize]);
  const radius = Math.min(32, tile / 2 + space.sm);

  return (
    <View style={styles.dock}>
      {/* The bar's colour is its own layer, so the background shows through it but not through the icons. */}
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.bar, { borderRadius: radius, backgroundColor: md.surfaceContainerHigh }]}
      />
      {shortcuts.map((s) => {
        const pkg = defaults[s.key as keyof DefaultApps];
        const app = pkg ? apps.find((a) => a.packageName === pkg) : undefined;
        return (
          <View key={s.key} style={styles.cell}>
            {app ? (
              <InstalledAppIcon app={app} showLabel={false} width="100%" tileSize={tile} />
            ) : (
              <AppIcon shortcut={s} tileSize={tile} />
            )}
          </View>
        );
      })}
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
});
