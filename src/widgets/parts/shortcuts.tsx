import { StyleSheet, View } from 'react-native';

import { showAppMenu } from '../../appMenu';
import { InstalledAppIcon } from '../../components/InstalledAppIcon';
import { ICON_DP } from '../../settings/homeOptions';
import { useLauncherSettings } from '../../settings/LauncherSettings';
import { ICONS_IN_ROW } from '../widgetLayout';
import type { WidgetProps } from './shared';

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
        <View key={app.packageName} style={{ width: slot }} pointerEvents="box-none">
          <InstalledAppIcon app={app} width="100%" tileSize={tile} onLongPress={() => showAppMenu(app, widget.id)} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  outline: { borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
});
