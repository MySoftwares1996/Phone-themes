import { Linking, Platform, ToastAndroid } from 'react-native';

import { launchIntent } from './launch';
import { Native as Messages } from './messages/native';
import { openPhoneApp } from './phoneApp';
import { MESSAGES_ID } from './recents';
import { startApp, type Place } from './startApp';

export type Shortcut = {
  key: 'phone' | 'messages' | 'browser' | 'camera';
  label: string;
  /** Android package to open, when known. */
  androidPackage?: string;
  /** Android request that opens whichever app the phone has for this (when the package above isn't installed). */
  intent?: string;
  /** URL used as a fallback (and on iOS / web). */
  url?: string;
};

export const dockShortcuts: Shortcut[] = [
  { key: 'phone', label: 'Phone', url: 'tel:' },
  { key: 'messages', label: 'Messages', url: 'sms:' },
  { key: 'browser', label: 'Browser', url: 'https://www.google.com' },
  { key: 'camera', label: 'Camera', androidPackage: 'com.android.camera', intent: 'android.media.action.STILL_IMAGE_CAMERA' },
];

/**
 * Opens a generic shortcut. The package named is the stock Android or Google app, which many phones (an OPPO
 * among them) don't have: then whichever app the phone has for the job opens instead. `from`: the icon it comes out of.
 */
export async function openShortcut(shortcut: Shortcut, from?: Place): Promise<void> {
  if (Platform.OS === 'android' && shortcut.androidPackage) {
    try {
      startApp(shortcut.androidPackage, from);
      return;
    } catch {
      // App not installed — fall through to the phone's own app for the job.
    }
  }
  if (Platform.OS === 'android' && shortcut.key === 'phone') return openPhoneApp(from);
  // This app's own, where the person chose it for the phone.
  if (shortcut.key === 'messages' && Messages.isDefault()) return startApp(MESSAGES_ID, from);
  if (Platform.OS === 'android' && shortcut.intent) {
    try {
      await launchIntent(shortcut.intent);
      return;
    } catch {
      // Nothing answers it; try the URL.
    }
  }
  if (shortcut.url) {
    try {
      await Linking.openURL(shortcut.url);
    } catch {
      // Nothing on the phone can: a tap that does nothing at all would look like a fault.
      if (Platform.OS === 'android') ToastAndroid.show(`This phone has no app for ${shortcut.label}`, ToastAndroid.SHORT);
    }
  }
}
