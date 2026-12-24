import { LauncherKit } from '../modules/launcher-kit';

/** What the lock screen may show to whoever finds the phone. Off until the person turns it on. */
const KEY = 'emergencyCard';
export type Emergency = { on: boolean; name: string; blood: string; contact: string; phone: string };
export const NO_EMERGENCY: Emergency = { on: false, name: '', blood: '', contact: '', phone: '' };

export function loadEmergency(): Emergency {
  try {
    const saved = JSON.parse(LauncherKit?.getSetting(KEY) || '{}') as Partial<Emergency>;
    const text = (v: unknown) => (typeof v === 'string' ? v : '');
    return { on: saved.on === true, name: text(saved.name), blood: text(saved.blood), contact: text(saved.contact), phone: text(saved.phone) };
  } catch {
    return NO_EMERGENCY;
  }
}

export const saveEmergency = (card: Emergency) => LauncherKit?.setSetting(KEY, JSON.stringify(card));

/** Turned on, and with something in it. */
export const showsEmergency = (card: Emergency) => card.on && [card.name, card.blood, card.contact, card.phone].some((v) => v.trim());
