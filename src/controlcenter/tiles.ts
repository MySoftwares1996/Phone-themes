import type Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/**
 * Every control. 'switch' is changed by this app; 'panel' opens Android's own panel over it and 'page' the phone's
 * settings, because Android lets no app switch those itself; 'action' does something at a press.
 */
export type Kind = 'switch' | 'panel' | 'page' | 'action';
export type Control = { id: string; name: string; short?: string; icon: IconName; color: string; kind: Kind; page?: string };

const BLUE = '#0A6FE8';
const c = (id: string, name: string, icon: IconName, kind: Kind, color = BLUE, page?: string, short?: string): Control => ({ id, name, icon, kind, color, page, short });

export const CONTROLS: Control[] = [
  c('wifi', 'Wi-Fi', 'wifi', 'panel', BLUE, 'wifi'),
  c('bluetooth', 'Bluetooth', 'bluetooth', 'switch', BLUE, 'bluetooth'),
  c('torch', 'Torch', 'flashlight', 'switch', '#D98300'),
  c('dnd', 'Do not disturb', 'moon', 'switch', '#5E5CE6', 'doNotDisturb', 'DND'),
  c('mobileData', 'Mobile data', 'cellular', 'panel', '#1E8E3E', 'mobileData', 'Data'),
  c('rotation', 'Auto rotate', 'sync', 'switch', '#D13438', 'display', 'Rotate'),
  c('ringer', 'Ring mode', 'notifications', 'switch', '#D98300', 'sound'),
  c('autoBrightness', 'Auto brightness', 'contrast', 'switch', '#D98300', 'display'),
  c('airplane', 'Aeroplane mode', 'airplane', 'page', '#D98300', 'airplane', 'Flight'),
  c('hotspot', 'Hotspot', 'radio', 'page', '#1E8E3E', 'hotspot'),
  c('location', 'Location', 'location', 'page', BLUE, 'location'),
  c('nfc', 'NFC', 'card', 'panel', BLUE, 'nfc'),
  c('vpn', 'VPN', 'key', 'page', BLUE, 'vpn'),
  c('camera', 'Camera', 'camera', 'action'),
  c('scanQr', 'Scan QR', 'scan', 'action'),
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
  c('battery', 'Battery use', 'battery-charging', 'page', '#1E8E3E', 'battery'),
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

export const DEFAULT_LARGE = ['wifi', 'bluetooth', 'torch', 'dnd', 'mobileData', 'rotation'];
export const DEFAULT_SMALL = ['camera', 'scanQr', 'timer', 'calculator', 'record', 'lockNow', 'screenshot'];

/** A tile is a control's id, or "app:<package>" for an app of one's own choosing. */
export const isTile = (t: unknown): t is string =>
  typeof t === 'string' && (t.startsWith('app:') || CONTROLS.some((x) => x.id === t));

export function searchControls(query: string): Control[] {
  const q = query.trim().toLowerCase();
  return q ? CONTROLS.filter((x) => x.name.toLowerCase().includes(q) || x.short?.toLowerCase().includes(q)) : CONTROLS;
}

export type Size = 'large' | 'small' | 'off';

export function sizeOf(large: string[], small: string[], id: string): Size {
  return large.includes(id) ? 'large' : small.includes(id) ? 'small' : 'off';
}

/** Puts a tile in the large tiles, the small ones, or takes it off; a new one goes to the end. */
export function place(large: string[], small: string[], id: string, size: Size): { large: string[]; small: string[] } {
  if (size === sizeOf(large, small, id)) return { large, small };
  const l = large.filter((x) => x !== id);
  const s = small.filter((x) => x !== id);
  return { large: size === 'large' ? [...l, id] : l, small: size === 'small' ? [...s, id] : s };
}

export function moveUp(list: string[], id: string): string[] {
  const i = list.indexOf(id);
  if (i < 1) return list;
  const next = [...list];
  [next[i - 1], next[i]] = [next[i], next[i - 1]];
  return next;
}
