import { useEffect, useState } from 'react';
import { storedOptions } from '../settings/stored';
import { openAndroidPanel } from '../systemPanels';
import { BackHandler, View, StyleSheet } from 'react-native';

import { ConfirmDialog } from '../components/ConfirmDialog';
import { SafeArea } from '../design/SafeArea';
import { Panel, type PanelKind } from './Panel';

/** PanelActivity's screen ("panel"): a centre opened from the top of any screen. Closing goes back to that screen. */
export function PanelRoot({ panel, blurred }: { panel?: PanelKind; blurred?: boolean }) {
  // Switched off in Settings, yet swiped for from the top of the screen: Android's own comes down instead.
  const [off] = useState(() => !storedOptions()[panel === 'notifications' ? 'notificationCenter' : 'controlCenter']);
  useEffect(() => {
    if (!off) return;
    openAndroidPanel(panel !== 'notifications');
    BackHandler.exitApp();
  }, [off, panel]);
  if (off) return null;
  return (
    <SafeArea>
      <View style={styles.fill}>
        <Panel kind={panel === 'notifications' ? 'notifications' : 'controls'} onClose={() => BackHandler.exitApp()} blurred={blurred} />
        <ConfirmDialog />
      </View>
    </SafeArea>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
