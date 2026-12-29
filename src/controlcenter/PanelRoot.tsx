import { useEffect, useState } from 'react';
import { storedOptions } from '../settings/stored';
import { openAndroidPanel } from '../systemPanels';
import { BackHandler, View, StyleSheet } from 'react-native';

import { ConfirmDialog } from '../components/ConfirmDialog';
import { SafeArea } from '../design/SafeArea';
import { LauncherKit } from '../../modules/launcher-kit';
import { noteTouch } from '../design/lastTouch';
import { Panel, type PanelKind } from './Panel';

/** One that is pulled down in the moment this one goes stays: closed by its number, not as "the one in front". */
function close(page?: number) {
  if (page !== undefined && LauncherKit?.panelGone) LauncherKit.panelGone(page);
  else BackHandler.exitApp();
}

/** PanelActivity's screen ("panel"): a centre opened from the top of any screen. Closing goes back to that screen. */
export function PanelRoot({ panel, blurred, page, ground }: { panel?: PanelKind; blurred?: boolean; page?: number; ground?: boolean }) {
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
      <View style={styles.fill} onTouchStart={noteTouch}>
        <Panel kind={panel === 'notifications' ? 'notifications' : 'controls'} onClose={() => close(page)} blurred={blurred} ground={ground} />
        <ConfirmDialog />
      </View>
    </SafeArea>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
