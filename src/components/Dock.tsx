import { StyleSheet } from 'react-native';

import { LauncherKit, type DefaultApps, type InstalledApp } from '../../modules/launcher-kit';
import type { Shortcut } from '../apps';
import { useTheme } from '../theme/ThemeContext';
import { AppIcon } from './AppIcon';
import { Glass } from './Glass';
import { InstalledAppIcon } from './InstalledAppIcon';

type Props = {
  shortcuts: Shortcut[];
  defaults: DefaultApps;
  apps: InstalledApp[];
};

/**
 * The phone's own default apps (in themed icons) when known, otherwise generic shortcuts.
 * Phone always opens this launcher's own Phone app, never Android's "Open with" chooser.
 */
export function Dock({ shortcuts, defaults, apps }: Props) {
  const theme = useTheme();

  return (
    // Soft UI: a tray pressed into the background, holding raised icons.
    <Glass radius={theme.radius.dock} inset={theme.style === 'soft'} style={styles.dock}>
      {shortcuts.map((s) => {
        if (s.key === 'phone' && LauncherKit) {
          const openDialer = () => LauncherKit?.openDialer();
          return <AppIcon key={s.key} shortcut={s} showLabel={false} onPress={openDialer} />;
        }
        const pkg = defaults[s.key as keyof DefaultApps];
        const app = pkg ? apps.find((a) => a.packageName === pkg) : undefined;
        return app ? (
          <InstalledAppIcon key={s.key} app={app} showLabel={false} />
        ) : (
          <AppIcon key={s.key} shortcut={s} showLabel={false} />
        );
      })}
    </Glass>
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
