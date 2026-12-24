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
  timeout: number;
  volumes: { name: 'media' | 'ring' | 'notification' | 'alarm'; level: number; min: number; max: number }[];
  storageFree: number;
  storageTotal: number;
};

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
  set(name: string, value: number): SetResult;
  openPage(page: string): boolean;
  notificationAction(key: string, index: number, reply: string): boolean;
  snoozeNotification(key: string, minutes: number): boolean;
  getDevice(): DeviceInfo;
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

export const readSaved = (key: 'settings' | 'rules' | 'overrides'): unknown => json(controlCenter?.read(key), null);
export const writeSaved = (key: 'settings' | 'rules' | 'overrides', value: CcSettings | Rule[] | Overrides) => controlCenter?.write(key, JSON.stringify(value));
export const getReminders = async (): Promise<Reminder[]> => json(await controlCenter?.getRemindersAsync(), []) as Reminder[];
