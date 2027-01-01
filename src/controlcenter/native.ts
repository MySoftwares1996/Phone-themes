import { requireOptionalNativeModule } from 'expo';

import { noted } from '../support/errorLog';
import type { CcSettings, HistoryItem, Overrides, Reminder, Rule } from './logic';

export type PhoneState = {
  battery: number | null;
  charging: boolean;
  health: string | null;
  temperature: number | null;
  network: 'none' | 'wifi' | 'mobile' | 'other';
  internet: boolean;
  wifi: boolean | null;
  bluetooth: boolean | null;
  airplane: boolean;
  location: boolean | null;
  nfc: boolean | null;
  batterySaver: boolean;
  hasTorch: boolean;
  torch: boolean;
  /** 0 ring, 1 vibrate, 2 silent. */
  ringer: number;
  dnd: boolean;
  canDnd: boolean;
  canWrite: boolean;
  rotation: boolean;
  brightness: number;
  autoBrightness: boolean;
  /** Darker than the lowest brightness, by hand or by itself; missing in an app built before it was added. */
  extraDim?: boolean;
  timeout: number;
  /** `call`: only from an app that can tell it. */
  volumes: { name: 'media' | 'ring' | 'notification' | 'alarm' | 'call'; level: number; min: number; max: number }[];
  storageFree: number;
  storageTotal: number;
  // Below: missing only in an app built before they were added.
  touchSounds: boolean;
  touchVibration: boolean;
  dialTones: boolean;
  fontScale: number;
  /** 1 where the torch has one brightness only. */
  torchLevels: number;
  vpn: boolean;
  speedDown: number | null;
  /** Bars, 0 to 4. */
  signal: number | null;
  operator: string | null;
  /** "5G", "4G"...; null where the phone does not say. */
  mobileType?: string | null;
  /** The Wi-Fi network's name; null while there is none, or Android does not tell it. */
  wifiName?: string | null;
  /** The connected Bluetooth device, and its battery in percent. */
  bluetoothName?: string | null;
  bluetoothBattery?: number | null;
  /** The accessibility service is connected: screenshot, power menu and lock work. */
  service: boolean;
  recording: boolean;
  /** Any recording of the screen: this app's, or the phone's own recorder's. */
  record?: boolean;
  /** null where the phone does not tell. */
  nightLight?: boolean | null;
  cast?: boolean;
  canRecord: boolean;
  mobileData?: boolean | null;
  hotspot?: boolean | null;
  darkMode?: boolean;
};

export type ActionResult = 'ok' | 'needs_service' | 'needs_bluetooth' | 'unsupported' | 'failed';

export type DeviceInfo = {
  model: string;
  android: string;
  patch: string;
  processor: string;
  ramFree: number;
  ramTotal: number;
  voltage: number | null;
  screen: string;
};

export type SetResult = 'ok' | 'needs_write' | 'needs_dnd' | 'dnd_elsewhere' | 'failed';

type ControlCenterModule = {
  getState(): PhoneState;
  /** Whether the torch is lit, without asking the phone for all the rest (APKs since 1 January 2027, evening). */
  torchLit?(): boolean;
  set(name: string, value: number): SetResult;
  openPage(page: string): boolean;
  notificationAction(key: string, index: number, reply: string): boolean;
  snoozeNotification(key: string, minutes: number): boolean;
  getDevice(): DeviceInfo;
  action(name: string, value: number): ActionResult;
  /** Presses the control's switch in Android's quick settings. */
  quickTap(id: string): ActionResult;
  setPanelBack(value: boolean): void;
  getBluetoothDevices(): string[] | null;
  readClipboard(): string;
  copyText(text: string): void;
  scanCodeAsync(): Promise<string | null>;
  openAccess(access: 'write' | 'dnd'): boolean;
  getHistoryAsync(): Promise<HistoryItem[]>;
  changeHistoryAsync(action: string, id: number, on: boolean): Promise<void>;
  openHistory(id: number): boolean;
  read(key: string): string | null;
  write(key: string, value: string): void;
  getRemindersAsync(): Promise<string>;
  saveReminderAsync(json: string): Promise<void>;
  changeReminderAsync(action: string, id: number): Promise<void>;
  reminderAccess(): { notify: boolean; exact: boolean };
};

/** Null in an installed app built before the Control Center: Settings then does not offer it. */
export const controlCenter = requireOptionalNativeModule<ControlCenterModule>('ControlCenter');

function json(text: string | null | undefined, fallback: unknown): unknown {
  try {
    return text ? JSON.parse(text) : fallback;
  } catch (e) {
    noted('controlCenter')(e);
    return fallback;
  }
}

type SavedKey = 'settings' | 'rules' | 'overrides' | 'note' | 'moreShortcuts' | 'glass' | 'namesAsked' | 'extraDimAdded' | 'focusAdded';
export const readSaved = (key: SavedKey): unknown => json(controlCenter?.read(key), null);
export const writeSaved = (key: SavedKey, value: CcSettings | Rule[] | Overrides | string | number | boolean) => controlCenter?.write(key, JSON.stringify(value));
export const getReminders = async (): Promise<Reminder[]> => json(await controlCenter?.getRemindersAsync(), []) as Reminder[];
