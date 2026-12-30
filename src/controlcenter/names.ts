import { PermissionsAndroid, Platform, type Permission } from 'react-native';

import { readSaved, writeSaved, type PhoneState } from './native';

/**
 * The names of what the phone is joined to, under the buttons of the Control Center. Android tells the Wi-Fi network's only
 * to an app that may know the exact location, and the Bluetooth device's battery only to one that may see nearby devices.
 */
export type NameKind = 'wifi' | 'bluetooth';

const P = PermissionsAndroid.PERMISSIONS;
// Both locations in one question: Android passes over the exact one asked for alone.
const NEEDS: Record<NameKind, Permission[]> = { wifi: [P.ACCESS_FINE_LOCATION, P.ACCESS_COARSE_LOCATION], bluetooth: [P.BLUETOOTH_CONNECT] };

export const WHY: Record<'wifi' | 'bluetooth' | 'both', string> = {
  wifi: 'To show the name of your Wi-Fi here, Android needs you to allow location for Phone Themes. Choose “Precise” and “While using the app”.',
  bluetooth: 'To show your Bluetooth device and its battery here, Android needs you to allow “Nearby devices” for Phone Themes.',
  both: 'To show the names of your Wi-Fi and Bluetooth device here, Android needs you to allow location (“Precise”, “While using the app”) and “Nearby devices” for Phone Themes.',
};

/** Which names are missing because something is not allowed. An app without them (wifiName undefined) needs nothing. */
export async function notAllowed(state: PhoneState): Promise<NameKind[]> {
  if (state.wifiName === undefined) return [];
  const missing: NameKind[] = [];
  if (state.wifi && !state.wifiName && !(await PermissionsAndroid.check(P.ACCESS_FINE_LOCATION))) missing.push('wifi');
  // Android 11 and older have no question for Bluetooth, and would say that it is not allowed.
  if (Number(Platform.Version) >= 31 && state.bluetooth && state.bluetoothBattery == null && !(await PermissionsAndroid.check(P.BLUETOOTH_CONNECT))) missing.push('bluetooth');
  return missing;
}

/** The app asks of itself once for each, and never again after a "Not now": the pop-up of a held button has it too. */
export function notYetAsked(kinds: NameKind[]): NameKind[] {
  const asked = String(readSaved('namesAsked') ?? '').split(',');
  return kinds.filter((k) => !asked.includes(k));
}
export function setAsked(kinds: NameKind[]) {
  const asked = String(readSaved('namesAsked') ?? '').split(',').filter(Boolean);
  writeSaved('namesAsked', [...new Set([...asked, ...kinds])].join(','));
}

/** Android's own questions. What it says no to: `never` when it does not even ask any more. */
export async function allow(kinds: NameKind[]): Promise<'ok' | 'no' | 'never'> {
  const answers = await PermissionsAndroid.requestMultiple(kinds.flatMap((k) => NEEDS[k]));
  const said = kinds.map((k) => answers[NEEDS[k][0]]);
  if (said.every((a) => a === PermissionsAndroid.RESULTS.GRANTED)) return 'ok';
  return said.includes(PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) ? 'never' : 'no';
}
