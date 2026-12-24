import { useEffect } from 'react';
import { View } from 'react-native';

import { LauncherKit } from '../modules/launcher-kit';
import { noted } from './support/errorLog';

/**
 * The launcher's own lock screen was removed. Installed APKs still hold its Android side, which shows it whenever
 * this setting says 'on': so it is switched off at every start.
 */
export function switchOffLockScreen() {
  try {
    if (LauncherKit?.getSetting('lockScreenOn') === 'on') LauncherKit.setSetting('lockScreenOn', 'off');
  } catch (e) {
    noted('RetiredLockScreen')(e);
  }
}

/** What the old Android screen gets if it opens once more: it leaves for the phone's own lock screen. */
export function RetiredLockScreen() {
  useEffect(() => {
    switchOffLockScreen();
    LauncherKit?.unlockLockScreen?.();
  }, []);
  return <View style={{ flex: 1, backgroundColor: '#000000' }} />;
}
