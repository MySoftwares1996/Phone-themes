import { BackHandler, View, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ConfirmDialog } from '../components/ConfirmDialog';
import { Panel, type PanelKind } from './Panel';

/** PanelActivity's screen ("panel"): a centre opened from the top of any screen. Closing goes back to that screen. */
export function PanelRoot({ panel }: { panel?: PanelKind }) {
  return (
    <SafeAreaProvider>
      <View style={styles.fill}>
        <Panel kind={panel === 'notifications' ? 'notifications' : 'controls'} onClose={() => BackHandler.exitApp()} />
        <ConfirmDialog />
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
