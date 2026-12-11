import { StyleSheet, View } from 'react-native';

import type { Shortcut } from '../apps';
import { useTheme } from '../theme/ThemeContext';
import { AppIcon } from './AppIcon';

const allAppsShortcut: Shortcut = { key: 'all-apps', label: 'All apps', glyph: '⋯' };

export function Dock({ shortcuts, onOpenAllApps }: { shortcuts: Shortcut[]; onOpenAllApps: () => void }) {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.dock,
        { backgroundColor: theme.colors.dockBackground, borderRadius: theme.radius.dock },
      ]}
    >
      {shortcuts.map((s) => (
        <AppIcon key={s.key} shortcut={s} showLabel={false} />
      ))}
      <AppIcon shortcut={allAppsShortcut} showLabel={false} onPress={onOpenAllApps} />
    </View>
  );
}

const styles = StyleSheet.create({
  dock: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginHorizontal: 16,
    paddingVertical: 12,
  },
});
