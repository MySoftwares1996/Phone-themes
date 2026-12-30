import { memo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { DefaultApps, InstalledApp } from '../../modules/launcher-kit';
import type { Shortcut } from '../apps';
import { hasDialer } from '../dialer/native';
import { appGrid, space } from '../design/tokens';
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
 * The row of icons at the bottom of the home screen, straight on the background: the phone's own default apps (generic shortcuts until they are
 * known).
 */
export const Dock = memo(function Dock({ shortcuts, defaults, apps }: Props) {
  const { width } = useWindowDimensions();
  const { settings } = useLauncherSettings();
  const tile = dockTile(width, shortcuts.length, ICON_DP[settings.iconSize]);

  return (
    <View style={styles.dock} pointerEvents="box-none">
      <View pointerEvents="none" style={styles.tray} />
      {shortcuts.map((s, i) => {
        const find = (pkg?: string | null) => (pkg ? apps.find((a) => a.packageName === pkg) : undefined);
        // The app chosen for this place; uninstalled since, the phone's own comes back.
        // The Phone place belongs to the built-in Dialer, unless another app was chosen for it.
        const own = s.key === 'phone' && hasDialer && settings.dialer;
        const app = find(settings.dock[i]) ?? (own ? undefined : find(defaults[s.key as keyof DefaultApps]));
        return (
          <View key={s.key} style={styles.cell} pointerEvents="box-none">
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
});

const styles = StyleSheet.create({
  dock: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    width: '100%',
    maxWidth: MAX_WIDTH + space.md * 2,
    marginTop: space.sm,
    marginBottom: 6,
    paddingHorizontal: space.md + space.sm,
    paddingVertical: 12,
  },
  cell: { flex: 1 },
  // A tray of glass under the icons.
  tray: { position: 'absolute', left: space.md, right: space.md, top: 0, bottom: 0, borderRadius: 34, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', boxShadow: 'inset 0px 1px 1px rgba(255,255,255,0.3), 0px 8px 22px rgba(0,0,0,0.12)' },
});
