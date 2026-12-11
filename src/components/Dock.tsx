import { StyleSheet, View } from 'react-native';

import type { DefaultApps, InstalledApp } from '../../modules/launcher-kit';
import type { Shortcut } from '../apps';
import { useTheme } from '../theme/ThemeContext';
import { AppIcon } from './AppIcon';
import { InstalledAppIcon } from './InstalledAppIcon';

const allAppsShortcut: Shortcut = { key: 'all-apps', label: 'All apps', glyph: '⋯' };

type Props = {
  shortcuts: Shortcut[];
  defaults: DefaultApps;
  apps: InstalledApp[];
  /** Shown only in the drawer layout. */
  onOpenAllApps?: () => void;
};

/** The phone's own default apps (in themed icons) when known, otherwise generic shortcuts. */
export function Dock({ shortcuts, defaults, apps, onOpenAllApps }: Props) {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.dock,
        { backgroundColor: theme.colors.dockBackground, borderRadius: theme.radius.dock },
      ]}
    >
      {shortcuts.map((s) => {
        const pkg = defaults[s.key as keyof DefaultApps];
        const app = pkg ? apps.find((a) => a.packageName === pkg) : undefined;
        return app ? (
          <InstalledAppIcon key={s.key} app={app} showLabel={false} />
        ) : (
          <AppIcon key={s.key} shortcut={s} showLabel={false} />
        );
      })}
      {onOpenAllApps && <AppIcon shortcut={allAppsShortcut} showLabel={false} onPress={onOpenAllApps} />}
    </View>
  );
}

const styles = StyleSheet.create({
  dock: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    marginHorizontal: 16,
    paddingVertical: 12,
  },
});
