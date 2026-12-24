import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, PermissionsAndroid, Platform } from 'react-native';

import { LauncherKit } from '../modules/launcher-kit';
import { noted } from './support/errorLog';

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

/** The number as the phone dials it; '' when there is none to call. */
export const dialOf = (card: Emergency) => card.phone.replace(/[^\d+*#]/g, '');

const CALL = () => PermissionsAndroid.PERMISSIONS.CALL_PHONE;

/**
 * Asks for the phone permission, which only an unlocked phone can give. Refused for good before, Android shows no
 * question: with `orSettings` the app's own page is opened, where it can still be allowed.
 */
export async function allowCalls({ orSettings = false } = {}) {
  if (Platform.OS !== 'android') return;
  try {
    const answer = await PermissionsAndroid.request(CALL());
    if (orSettings && answer === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) await Linking.openSettings();
  } catch (e) {
    noted('Emergency')(e);
  }
}

/** Whether the lock screen may place the call; looked up again on the way back to the app and when `key` changes. */
export function useCallPermission(key?: unknown) {
  const [allowed, setAllowed] = useState(true);
  const look = useCallback(() => {
    if (Platform.OS === 'android') PermissionsAndroid.check(CALL()).then(setAllowed, noted('Emergency'));
  }, []);
  useEffect(() => {
    look();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && look());
    return () => sub.remove();
  }, [look, key]);
  return { allowed, look };
}
