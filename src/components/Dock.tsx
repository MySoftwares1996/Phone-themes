import { StyleSheet, View } from "react-native";

import {
  LauncherKit,
  type DefaultApps,
  type InstalledApp,
} from "../../modules/launcher-kit";
import type { Shortcut } from "../apps";
import { usePixel } from "../pixel/md";
import { useTheme } from "../theme/ThemeContext";
import { AppIcon } from "./AppIcon";
import { Glass } from "./Glass";
import { InstalledAppIcon } from "./InstalledAppIcon";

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
  const pixel = usePixel();

  const icons = shortcuts.map((s) => {
    if (s.key === "phone" && LauncherKit) {
      const openDialer = () => LauncherKit?.openDialer();
      return (
        <AppIcon
          key={s.key}
          shortcut={s}
          showLabel={false}
          onPress={openDialer}
        />
      );
    }
    const pkg = defaults[s.key as keyof DefaultApps];
    const app = pkg ? apps.find((a) => a.packageName === pkg) : undefined;
    return app ? (
      <InstalledAppIcon key={s.key} app={app} showLabel={false} />
    ) : (
      <AppIcon key={s.key} shortcut={s} showLabel={false} />
    );
  });
  // Pixel: the dock icons sit straight on the wallpaper, no tray behind them.
  if (pixel)
    return <View style={[styles.dock, styles.dockPixel]}>{icons}</View>;
  return (
    <Glass radius={theme.radius.dock} style={styles.dock}>
      {icons}
    </Glass>
  );
}

const styles = StyleSheet.create({
  dock: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    marginHorizontal: 16,
    paddingVertical: 12,
  },
  dockPixel: { marginHorizontal: 8, paddingVertical: 6 },
});
