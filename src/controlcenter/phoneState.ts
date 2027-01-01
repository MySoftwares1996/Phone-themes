import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { callCovers } from '../dialer/calls';
import { controlCenter, type PhoneState } from './native';
import { turning } from './row';

/**
 * The phone's state, one reading for both centres: a switch pressed in one is right in the other too. Read every second
 * while a centre is open and lies still, and at once after a change made here.
 */
let state: PhoneState | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
let first: ReturnType<typeof setTimeout> | undefined;
const heard = new Set<() => void>();

/** How the phone rang when Do not disturb was last seen off, or what was chosen here since. */
let rings: number | null = null;
export const setRings = (ringer: number) => void (rings = ringer);

/**
 * While Do not disturb is on, Android tells every app that the phone is silent, however it is set to ring: "Ring" turned into a
 * red "Silent" by itself (the owner's film, 1 January). So it is shown as it was before.
 */
function read(): PhoneState | null {
  const next = controlCenter?.getState() ?? null;
  if (!next) return null;
  if (!next.dnd) rings = next.ringer;
  return next.dnd && next.ringer === 2 && rings !== null && rings !== 2 ? { ...next, ringer: rings } : next;
}

export function readPhone() {
  const next = read();
  // The same readings keep the same object, so that nothing is drawn again every second.
  if (JSON.stringify(next) === JSON.stringify(state)) return;
  state = next;
  heard.forEach((hear) => hear());
}

function subscribe(hear: () => void) {
  heard.add(hear);
  timer ??= setInterval(() => AppState.currentState !== 'background' && !turning.now && !callCovers() && readPhone(), 1000);
  // What is on show was read the last time: right after the first picture it is read again. All of it asked of the phone
  // before that picture, a centre came later by as long as the phone took to answer.
  if (heard.size === 1) {
    clearTimeout(first);
    first = setTimeout(readPhone, 0);
  }
  return () => {
    heard.delete(hear);
    if (heard.size) return;
    clearInterval(timer);
    clearTimeout(first);
    timer = undefined;
  };
}

const current = () => (state ??= read());

export const usePhoneState = () => useSyncExternalStore(subscribe, current);
