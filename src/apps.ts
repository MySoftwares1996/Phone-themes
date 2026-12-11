import * as IntentLauncher from 'expo-intent-launcher';
import { Linking, Platform } from 'react-native';

export type Shortcut = {
  key: string;
  label: string;
  /** Short glyph shown inside the icon tile. */
  glyph: string;
  /** Android package to open, when known. */
  androidPackage?: string;
  /** URL used as a fallback (and on iOS / web). */
  url?: string;
};

export const dockShortcuts: Shortcut[] = [
  { key: 'phone', label: 'Phone', glyph: '📞', url: 'tel:' },
  { key: 'messages', label: 'Messages', glyph: '💬', url: 'sms:' },
  { key: 'browser', label: 'Browser', glyph: '🌐', url: 'https://www.google.com' },
  { key: 'camera', label: 'Camera', glyph: '📷', androidPackage: 'com.android.camera' },
];

export const homeShortcuts: Shortcut[] = [
  { key: 'settings', label: 'Settings', glyph: '⚙️', androidPackage: 'com.android.settings' },
  { key: 'mail', label: 'Mail', glyph: '✉️', url: 'mailto:' },
  { key: 'maps', label: 'Maps', glyph: '🗺️', url: 'geo:0,0?q=' },
  { key: 'play', label: 'Play Store', glyph: '▶️', androidPackage: 'com.android.vending' },
  { key: 'youtube', label: 'YouTube', glyph: '📺', androidPackage: 'com.google.android.youtube' },
  { key: 'calendar', label: 'Calendar', glyph: '📅', androidPackage: 'com.google.android.calendar' },
  { key: 'photos', label: 'Photos', glyph: '🖼️', androidPackage: 'com.google.android.apps.photos' },
  { key: 'clock', label: 'Clock', glyph: '⏰', androidPackage: 'com.google.android.deskclock' },
];

export async function openShortcut(shortcut: Shortcut): Promise<void> {
  if (Platform.OS === 'android' && shortcut.androidPackage) {
    try {
      IntentLauncher.openApplication(shortcut.androidPackage);
      return;
    } catch {
      // App not installed — fall through to the URL fallback.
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
