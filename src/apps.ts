import * as IntentLauncher from 'expo-intent-launcher';
import { Linking, Platform } from 'react-native';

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
  /** URL used as a fallback (and on iOS / web). */
  url?: string;
};

export const dockShortcuts: Shortcut[] = [
  { key: 'phone', label: 'Phone', glyph: '📞', logo: { icon: 'call', colors: ['#5DE27A', '#1FA83F'] }, url: 'tel:' },
  { key: 'messages', label: 'Messages', glyph: '💬', logo: { icon: 'chatbubble', colors: ['#64D2FF', '#0A84FF'] }, url: 'sms:' },
  { key: 'browser', label: 'Browser', glyph: '🌐', logo: { icon: 'compass', colors: ['#FFB340', '#FF7A00'] }, url: 'https://www.google.com' },
  { key: 'camera', label: 'Camera', glyph: '📷', logo: { icon: 'camera', colors: ['#9A9AA0', '#3A3A3E'] }, androidPackage: 'com.android.camera' },
];

export const homeShortcuts: Shortcut[] = [
  { key: 'settings', label: 'Settings', glyph: '⚙️', logo: { icon: 'settings', colors: ['#A1A1A6', '#48484A'] }, androidPackage: 'com.android.settings' },
  { key: 'mail', label: 'Mail', glyph: '✉️', logo: { icon: 'mail', colors: ['#5AC8FA', '#0A6CFF'] }, url: 'mailto:' },
  { key: 'maps', label: 'Maps', glyph: '🗺️', logo: { icon: 'map', colors: ['#7BE08A', '#1FA05A'] }, url: 'geo:0,0?q=' },
  { key: 'play', label: 'Play Store', glyph: '▶️', logo: { icon: 'logo-google-playstore', colors: ['#4DA6FF', '#1B6EF3'] }, androidPackage: 'com.android.vending' },
  { key: 'youtube', label: 'YouTube', glyph: '📺', logo: { icon: 'logo-youtube', colors: ['#FF6B6B', '#E01B1B'] }, androidPackage: 'com.google.android.youtube' },
  { key: 'calendar', label: 'Calendar', glyph: '📅', logo: { icon: 'calendar', colors: ['#FF8A80', '#E0303A'] }, androidPackage: 'com.google.android.calendar' },
  { key: 'photos', label: 'Photos', glyph: '🖼️', logo: { icon: 'images', colors: ['#FFC85E', '#F2506E'] }, androidPackage: 'com.google.android.apps.photos' },
  { key: 'clock', label: 'Clock', glyph: '⏰', logo: { icon: 'time', colors: ['#5C5C63', '#1C1C1E'] }, androidPackage: 'com.google.android.deskclock' },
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
