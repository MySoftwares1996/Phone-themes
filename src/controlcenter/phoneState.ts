import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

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

export function readPhone() {
  const next = controlCenter?.getState() ?? null;
  // The same readings keep the same object, so that nothing is drawn again every second.
  if (JSON.stringify(next) === JSON.stringify(state)) return;
  state = next;
  heard.forEach((hear) => hear());
}

function subscribe(hear: () => void) {
  heard.add(hear);
  timer ??= setInterval(() => AppState.currentState !== 'background' && !turning.now && readPhone(), 1000);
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

const current = () => (state ??= controlCenter?.getState() ?? null);

export const usePhoneState = () => useSyncExternalStore(subscribe, current);
