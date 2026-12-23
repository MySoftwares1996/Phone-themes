import * as IntentLauncher from 'expo-intent-launcher';
import { Linking, Platform } from 'react-native';

import { launchIntent, openClockApp } from './launch';
import { openPhoneApp } from './phoneApp';

export type Logo = { icon: string; colors: [string, string] };

export type Shortcut = {
  key: string;
  label: string;
  /** Short glyph shown inside the icon tile. */
  glyph: string;
  /** Full-color logo (Ionicons name on a gradient); drawn instead of the glyph. */
  logo?: Logo;
  /** Android package to open, when known. */
  androidPackage?: string;
  /** Android request that opens whichever app the phone has for this (when the package above isn't installed). */
  intent?: string;
  /** Android app category (calendar, gallery...) to open when neither of the above works. */
  category?: string;
  /** URL used as a fallback (and on iOS / web). */
  url?: string;
};

export const dockShortcuts: Shortcut[] = [
  { key: 'phone', label: 'Phone', glyph: '📞', logo: { icon: 'call', colors: ['#5DE27A', '#1FA83F'] }, url: 'tel:' },
  { key: 'messages', label: 'Messages', glyph: '💬', logo: { icon: 'chatbubble', colors: ['#64D2FF', '#0A84FF'] }, url: 'sms:' },
  { key: 'browser', label: 'Browser', glyph: '🌐', logo: { icon: 'compass', colors: ['#FFB340', '#FF7A00'] }, url: 'https://www.google.com' },
  { key: 'camera', label: 'Camera', glyph: '📷', logo: { icon: 'camera', colors: ['#9A9AA0', '#3A3A3E'] }, androidPackage: 'com.android.camera', intent: 'android.media.action.STILL_IMAGE_CAMERA' },
];

export const homeShortcuts: Shortcut[] = [
  { key: 'settings', label: 'Settings', glyph: '⚙️', logo: { icon: 'settings', colors: ['#A1A1A6', '#48484A'] }, androidPackage: 'com.android.settings', intent: 'android.settings.SETTINGS' },
  { key: 'mail', label: 'Mail', glyph: '✉️', logo: { icon: 'mail', colors: ['#5AC8FA', '#0A6CFF'] }, url: 'mailto:' },
  { key: 'maps', label: 'Maps', glyph: '🗺️', logo: { icon: 'map', colors: ['#7BE08A', '#1FA05A'] }, url: 'geo:0,0?q=' },
  { key: 'play', label: 'Play Store', glyph: '▶️', logo: { icon: 'logo-google-playstore', colors: ['#4DA6FF', '#1B6EF3'] }, androidPackage: 'com.android.vending', url: 'market://search?q=' },
  { key: 'youtube', label: 'YouTube', glyph: '📺', logo: { icon: 'logo-youtube', colors: ['#FF6B6B', '#E01B1B'] }, androidPackage: 'com.google.android.youtube', url: 'https://www.youtube.com' },
  { key: 'calendar', label: 'Calendar', glyph: '📅', logo: { icon: 'calendar', colors: ['#FF8A80', '#E0303A'] }, androidPackage: 'com.google.android.calendar', category: 'android.intent.category.APP_CALENDAR' },
  { key: 'photos', label: 'Photos', glyph: '🖼️', logo: { icon: 'images', colors: ['#FFC85E', '#F2506E'] }, androidPackage: 'com.google.android.apps.photos', category: 'android.intent.category.APP_GALLERY' },
  { key: 'clock', label: 'Clock', glyph: '⏰', logo: { icon: 'time', colors: ['#5C5C63', '#1C1C1E'] }, androidPackage: 'com.google.android.deskclock' },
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
  if (Platform.OS === 'android' && shortcut.key === 'clock') return openClockApp();
  if (Platform.OS === 'android' && shortcut.intent) {
    try {
      await launchIntent(shortcut.intent);
      return;
    } catch {
      // Nothing answers it; try the category or the URL.
    }
  }
  if (Platform.OS === 'android' && shortcut.category) {
    try {
      await launchIntent('android.intent.action.MAIN', { category: shortcut.category, flags: 0x10000000 });
      return;
    } catch {
      // Fall through to the URL.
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
