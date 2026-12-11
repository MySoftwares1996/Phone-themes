import { StyleSheet, View } from 'react-native';

import type { DefaultApps, InstalledApp } from '../../modules/launcher-kit';
import type { Shortcut } from '../apps';
import { useTheme } from '../theme/ThemeContext';
import { AppIcon } from './AppIcon';
import { InstalledAppIcon } from './InstalledAppIcon';

type Props = {
  shortcuts: Shortcut[];
  defaults: DefaultApps;
  apps: InstalledApp[];
};

/** The phone's own default apps (in themed icons) when known, otherwise generic shortcuts. */
export function Dock({ shortcuts, defaults, apps }: Props) {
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
