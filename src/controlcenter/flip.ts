import { ToastAndroid } from 'react-native';

import { backAtOnce } from '../design/useGive';
import { controlCenter, type PhoneState } from './native';
import { readPhone } from './phoneState';
import { CONTROLS } from './tiles';

/** What the app may switch by itself, once the person has allowed it. */
const OWN = ['torch', 'dnd', 'rotation', 'autoBrightness', 'extraDim', 'touchSounds', 'touchVibration', 'dialTones'];

/** The phone's page for a control. */
export const openControl = (id: string) => controlCenter?.openPage(CONTROLS.find((c) => c.id === id)?.page ?? id) ?? false;

/** How a control stands; null where the phone does not say, so that only its page can be opened. */
export function standing(id: string, state: PhoneState): boolean | null {
  // These two ask what to join, on a page of the phone's.
  if (id === 'cast' || id === 'vpn' || (id === 'torch' && !state.hasTorch)) return null;
  const is = (state as unknown as Record<string, unknown>)[id];
  return typeof is === 'boolean' ? is : null;
}

/**
 * Switches one of the phone's controls from outside the Control Center. What has to be allowed first, or what Android lets no
 * app switch, opens the page where it is done. True: it was switched, or is about to be.
 */
export function flip(id: string, state: PhoneState): boolean {
  const cc = controlCenter;
  if (!cc) return false;
  if (OWN.includes(id)) {
    const result = cc.set(id, standing(id, state) ? 0 : 1);
    if (result === 'needs_write') cc.openAccess('write');
    else if (result === 'needs_dnd') cc.openAccess('dnd');
    else if (result === 'dnd_elsewhere') ToastAndroid.show('Do not disturb was switched on somewhere else. Switch it off there.', ToastAndroid.LONG);
    else if (result === 'failed') openControl(id);
    readPhone();
    return result === 'ok';
  }
  backAtOnce();
  if (cc.quickTap?.(id) === 'ok') return true;
  openControl(id);
  return false;
}
