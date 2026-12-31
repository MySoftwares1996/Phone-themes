import { LauncherKit } from '../modules/launcher-kit';

/** The Night routine, kept where the phone's part of it reads it. `from` and `to` are minutes after midnight. */
export type Night = { on: boolean; from: number; to: number; dnd: boolean; dim: boolean; dark: boolean };
const KEY = 'night';
export const NIGHT: Night = { on: false, from: 22 * 60 + 30, to: 6 * 60 + 30, dnd: true, dim: false, dark: true };

/** Half hours: bedtime from 8 in the evening to 1 at night, up from 4 to 10 in the morning. */
export const BEDTIMES = Array.from({ length: 11 }, (_, i) => (20 * 60 + i * 30) % 1440);
export const WAKING = Array.from({ length: 13 }, (_, i) => 4 * 60 + i * 30);

export const clockOf = (at: number) => `${Math.floor(at / 60) % 12 || 12}:${String(at % 60).padStart(2, '0')} ${at < 720 ? 'AM' : 'PM'}`;

/** The part that works with the screen off is missing in older builds of the app. */
export const hasNight = () => !!LauncherKit?.nightChanged;

export function readNight(): Night {
  try {
    const saved = JSON.parse(LauncherKit?.getSetting(KEY) || '{}') as Partial<Night>;
    const flag = (name: 'on' | 'dnd' | 'dim' | 'dark') => (typeof saved[name] === 'boolean' ? saved[name] : NIGHT[name]);
    return {
      on: flag('on'), dnd: flag('dnd'), dim: flag('dim'), dark: flag('dark'),
      from: BEDTIMES.includes(saved.from as number) ? saved.from! : NIGHT.from,
      to: WAKING.includes(saved.to as number) ? saved.to! : NIGHT.to,
    };
  } catch {
    return NIGHT;
  }
}

export function saveNight(night: Night) {
  LauncherKit?.setSetting(KEY, JSON.stringify(night));
  LauncherKit?.nightChanged?.();
}
