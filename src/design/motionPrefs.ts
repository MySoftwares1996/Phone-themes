import { AccessibilityInfo } from 'react-native';

import { paced } from './pace';

/**
 * Whether the person asked the phone for less motion (Android's "Remove animations", or a zero animation scale).
 * Read once, then kept up to date; until the first answer arrives animations play as usual.
 */
let reduced = false;
let started = false;

function start() {
  if (started) return;
  started = true;
  try {
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => {
        reduced = v;
      })
      .catch(() => {});
    AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => {
      reduced = v;
    });
  } catch {
    // no accessibility service to ask (tests, web): animations stay on
  }
}

export function reduceMotion(): boolean {
  start();
  return reduced;
}

/** How long a movement takes, at the speed chosen: no time at all with "Remove animations". */
export const lasting = (ms: number) => (reduceMotion() ? 0 : paced(ms));
