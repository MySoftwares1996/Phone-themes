import { StyleSheet, View } from 'react-native';

import type { Shortcut } from '../apps';
import { useTheme } from '../theme/ThemeContext';
import { AppIcon } from './AppIcon';

export function Dock({ shortcuts }: { shortcuts: Shortcut[] }) {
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
