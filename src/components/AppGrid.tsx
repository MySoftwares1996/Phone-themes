import { StyleSheet, View } from 'react-native';

import type { Shortcut } from '../apps';
import { AppIcon } from './AppIcon';

export function AppGrid({ shortcuts }: { shortcuts: Shortcut[] }) {
  return (
    <View style={styles.grid}>
      {shortcuts.map((s) => (
        <View key={s.key} style={styles.cell}>
          <AppIcon shortcut={s} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12 },
  cell: { width: '25%', alignItems: 'center', marginBottom: 20 },
});
