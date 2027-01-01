import type { ReactNode } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { showAppMenu } from '../../appMenu';
import { InstalledAppIcon } from '../../components/InstalledAppIcon';
import { ICON_DP } from '../../settings/homeOptions';
import { useLauncherSettings } from '../../settings/LauncherSettings';
import { useLanding } from '../justAdded';
import { ICONS_IN_ROW } from '../widgetLayout';
import type { WidgetProps } from './shared';

function Place({ packageName, width, children }: { packageName: string; width: number; children: ReactNode }) {
  const at = useLanding(packageName);
  return (
    <Animated.View style={{ width, opacity: at, transform: [{ scale: at.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }} pointerEvents="box-none">
      {children}
    </Animated.View>
  );
}

/** A row of app icons on the home screen: no card, only the icons. Holding one shows the app's menu. */
export function ShortcutsWidget({ widget, width, height, apps, editing }: WidgetProps) {
  const size = ICON_DP[useLauncherSettings().settings.iconSize];
  const slot = width / ICONS_IN_ROW;
  const tile = Math.min(size, slot - 8, height - 26);
  const pinned = (widget.apps ?? []).flatMap((p) => apps.find((a) => a.packageName === p) ?? []);
  return (
    // Taps beside the icons still reach the home screen under the row.
    <View pointerEvents={editing ? 'none' : 'box-none'} style={[styles.row, { width, height }, editing && styles.outline]}>
      {pinned.map((app) => (
        <Place key={app.packageName} packageName={app.packageName} width={slot}>
          <InstalledAppIcon app={app} width="100%" tileSize={tile} onLongPress={(held) => showAppMenu(app, widget.id, held)} />
        </Place>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', borderRadius: 0 },
  outline: { borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
});
