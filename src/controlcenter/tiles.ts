import type Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';

import { LauncherKit } from '../../modules/launcher-kit';
import { hasFocus } from '../focus';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/**
 * Every control. 'switch' is changed by this app; 'page' has a page of its own in the phone's settings, opened by touching and
 * holding it, or by a press where there is nothing to switch; 'action' does something at a press.
 */
export type Kind = 'switch' | 'page' | 'action';
export type Control = { id: string; name: string; short?: string; icon: IconName; color: string; kind: Kind; page?: string };

const BLUE = '#0A6FE8';
const c = (id: string, name: string, icon: IconName, kind: Kind, color = BLUE, page?: string, short?: string): Control => ({ id, name, icon, kind, color, page, short });

export const CONTROLS: Control[] = [
  c('wifi', 'Wi-Fi', 'wifi', 'page', BLUE, 'wifi'),
  c('bluetooth', 'Bluetooth', 'bluetooth', 'switch', BLUE, 'bluetooth'),
  c('bankMode', 'Bank mode', 'business', 'action', '#1E8E3E', 'accessibility', 'Bank'),
  c('torch', 'Torch', 'flashlight', 'switch', '#D98300'),
  c('dnd', 'Do not disturb', 'moon', 'switch', '#5E5CE6', 'doNotDisturb', 'DND'),
  c('focus', 'Focus', 'moon', 'action', '#5E5CE6'),
  c('mobileData', 'Mobile data', 'cellular', 'page', '#1E8E3E', 'mobileData', 'Data'),
  c('rotation', 'Auto rotate', 'sync', 'switch', '#D13438', 'display', 'Rotate'),
  c('ringer', 'Ring mode', 'notifications', 'switch', '#D98300', 'sound'),
  c('autoBrightness', 'Auto brightness', 'contrast', 'switch', '#D98300', 'display'),
  c('extraDim', 'Extra dim', 'moon-outline', 'switch', BLUE, 'display'),
  c('airplane', 'Aeroplane mode', 'airplane', 'page', '#D98300', 'airplane', 'Flight'),
  c('hotspot', 'Hotspot', 'radio', 'page', '#1E8E3E', 'hotspot'),
  c('location', 'Location', 'location', 'page', BLUE, 'location'),
  c('nfc', 'NFC', 'card', 'page', BLUE, 'nfc'),
  c('vpn', 'VPN', 'key', 'page', BLUE, 'vpn'),
  c('camera', 'Camera', 'camera', 'action'),
  c('scanQr', 'Scan QR', 'scan', 'action'),
  c('scanPhonePe', 'PhonePe scanner', 'qr-code', 'action', '#5F259F', undefined, 'PhonePe'),
  c('scanGPay', 'Google Pay scanner', 'qr-code', 'action', '#1A73E8', undefined, 'GPay'),
  c('scanPaytm', 'Paytm scanner', 'qr-code', 'action', '#0093C4', undefined, 'Paytm'),
  c('timer', 'Timer 5 min', 'timer', 'action', BLUE, undefined, 'Timer'),
  c('calculator', 'Calculator', 'calculator', 'action', BLUE, undefined, 'Calc'),
  c('record', 'Screen record', 'radio-button-on', 'action', '#D13438', undefined, 'Record'),
  c('lockNow', 'Lock phone', 'lock-closed', 'action', BLUE, 'security', 'Lock'),
  c('screenshot', 'Screenshot', 'phone-portrait', 'action', BLUE, undefined, 'Shot'),
  c('powerMenu', 'Power menu', 'power', 'action', '#D13438', undefined, 'Power'),
  c('output', 'Sound output', 'headset', 'action', BLUE, 'sound', 'Output'),
  c('calendar', 'Calendar', 'calendar', 'action'),
  c('alarms', 'Alarms', 'alarm', 'action'),
  c('makeQr', 'Make QR', 'qr-code', 'action'),
  c('clipboard', 'Clipboard', 'clipboard', 'action'),
  c('note', 'Quick note', 'create', 'action', BLUE, undefined, 'Note'),
  c('emergency', 'Emergency call', 'medkit', 'action', '#D13438', undefined, 'SOS'),
  c('touchSounds', 'Touch sounds', 'volume-low', 'switch', BLUE, 'sound'),
  c('touchVibration', 'Touch vibration', 'phone-portrait', 'switch', BLUE, 'sound'),
  c('dialTones', 'Dial pad tones', 'keypad', 'switch', BLUE, 'sound'),
  c('batterySaver', 'Battery saver', 'battery-half', 'page', '#1E8E3E', 'batterySaver'),
  c('darkMode', 'Dark mode', 'invert-mode', 'page', BLUE, 'darkMode'),
  c('nightLight', 'Night light', 'sunny', 'page', '#D98300', 'nightLight'),
  c('cast', 'Cast', 'tv', 'page', BLUE, 'cast'),
  c('dataUsage', 'Data usage', 'stats-chart', 'page', BLUE, 'dataUsage'),
  c('sound', 'Sound settings', 'volume-high', 'page', BLUE, 'sound'),
  c('display', 'Display and text size', 'text', 'page', BLUE, 'display'),
  c('wallpaper', 'Wallpaper', 'image', 'page', BLUE, 'wallpaper'),
  c('battery', 'Battery use', 'battery-half', 'page', '#1E8E3E', 'battery'),
  c('storage', 'Storage', 'server', 'page', BLUE, 'storage'),
  c('apps', 'Apps', 'apps', 'page', BLUE, 'apps'),
  c('permissions', 'Privacy (camera, mic)', 'shield-checkmark', 'page', BLUE, 'permissions'),
  c('notificationAccess', 'Notification access', 'notifications-circle', 'page', BLUE, 'notificationAccess'),
  c('accessibility', 'Accessibility', 'accessibility', 'page', BLUE, 'accessibility'),
  c('security', 'Security and screen lock', 'finger-print', 'page', BLUE, 'security'),
  c('findDevice', 'Find my phone', 'locate', 'page', BLUE, 'findDevice'),
  c('date', 'Date and time', 'time', 'page', BLUE, 'date'),
  c('about', 'About phone', 'information-circle', 'page', BLUE, 'about'),
];

/** What stands under a round button, where the whole name is too long for that. */
const UNDER: Record<string, string> = {
  airplane: 'Flight mode', scanPhonePe: 'PhonePe', scanGPay: 'Google Pay', scanPaytm: 'Paytm', emergency: 'Emergency',
  autoBrightness: 'Auto bright', touchVibration: 'Vibration', dialTones: 'Dial tones', sound: 'Sound', display: 'Display',
  permissions: 'Privacy', notificationAccess: 'Notifications', security: 'Security', findDevice: 'Find phone',
};
export const under = (id: string, name: string) => UNDER[id] ?? name;

/**
 * The first four are the round buttons; the rest are the pills, two of them beside the brightness and volume
 * sliders, with Auto rotate last.
 */
export const DEFAULT_TILES = [
  'airplane', 'mobileData', 'wifi', 'bluetooth', 'bankMode', 'hotspot', 'scanQr', 'dnd', 'torch', 'record', 'camera', 'cast', 'darkMode',
  'calculator', 'rotation',
];

/** A tile is a control's id, or "app:<package>" for an app of one's own choosing. */
export const isTile = (t: unknown): t is string =>
  typeof t === 'string' && (t.startsWith('app:') || CONTROLS.some((x) => x.id === t));

/** What the installed app can do: these came later than the others. */
export const offered = (id: string) => (id === 'extraDim' ? !!LauncherKit?.supportsExtraDim?.() : id !== 'focus' || hasFocus());

export function searchControls(query: string): Control[] {
  const q = query.trim().toLowerCase();
  const all = CONTROLS.filter((x) => offered(x.id));
  return q ? all.filter((x) => x.name.toLowerCase().includes(q) || x.short?.toLowerCase().includes(q)) : all;
}

export function moveUp(list: string[], id: string): string[] {
  const i = list.indexOf(id);
  if (i < 1) return list;
  const next = [...list];
  [next[i - 1], next[i]] = [next[i], next[i - 1]];
  return next;
}

/** The payment apps behind the scanner shortcuts. */
export const PAY_SCANNERS: Record<string, { app: string; name: string }> = {
  scanPhonePe: { app: 'com.phonepe.app', name: 'PhonePe' },
  scanGPay: { app: 'com.google.android.apps.nbu.paisa.user', name: 'Google Pay' },
  scanPaytm: { app: 'net.one97.paytm', name: 'Paytm' },
};
