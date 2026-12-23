import * as IntentLauncher from 'expo-intent-launcher';
import { Linking, Platform } from 'react-native';

import { launchIntent } from './launch';
import { openPhoneApp } from './phoneApp';

export type Logo = { icon: string; colors: [string, string] };

export type Shortcut = {
  key: string;
  label: string;
  /** Full-color icon (Ionicons name on a gradient), shown until the phone's own app is known. */
  logo: Logo;
  /** Android package to open, when known. */
  androidPackage?: string;
  /** Android request that opens whichever app the phone has for this (when the package above isn't installed). */
  intent?: string;
  /** URL used as a fallback (and on iOS / web). */
  url?: string;
};

export const dockShortcuts: Shortcut[] = [
  { key: 'phone', label: 'Phone', logo: { icon: 'call', colors: ['#5DE27A', '#1FA83F'] }, url: 'tel:' },
  { key: 'messages', label: 'Messages', logo: { icon: 'chatbubble', colors: ['#64D2FF', '#0A84FF'] }, url: 'sms:' },
  { key: 'browser', label: 'Browser', logo: { icon: 'compass', colors: ['#FFB340', '#FF7A00'] }, url: 'https://www.google.com' },
  { key: 'camera', label: 'Camera', logo: { icon: 'camera', colors: ['#9A9AA0', '#3A3A3E'] }, androidPackage: 'com.android.camera', intent: 'android.media.action.STILL_IMAGE_CAMERA' },
];

/**
 * Opens a generic shortcut. The package named is the stock Android or Google app, which many phones (an OPPO
 * among them) don't have: then whichever app the phone has for the job opens instead.
 */
export async function openShortcut(shortcut: Shortcut): Promise<void> {
  if (Platform.OS === 'android' && shortcut.androidPackage) {
    try {
      IntentLauncher.openApplication(shortcut.androidPackage);
      return;
    } catch {
      // App not installed — fall through to the phone's own app for the job.
    }
  }
  if (Platform.OS === 'android' && shortcut.key === 'phone') return openPhoneApp();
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
      // Nothing can handle this URL on the device; ignore.
    }
  }
}
