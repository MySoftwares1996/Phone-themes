import { LauncherKit } from '../../modules/launcher-kit';
import type { HomeOptions } from '../settings/homeOptions';
import { storedOptions } from '../settings/stored';

type Vibration = HomeOptions['vibration'];
/**
 * What happened: `tick` one step further on a list or a bar, `tap` a button, `on` and `off` a switch, `hold` held long
 * enough, `past` pulled far enough to be done when let go and `back` no longer, `done` something is finished, `no` it
 * cannot be done.
 */
type Kind = 'tick' | 'tap' | 'on' | 'off' | 'hold' | 'past' | 'back' | 'done' | 'no';

let now: Vibration | undefined;
/** Settings → Movement and touch → Vibration. Read once, then told of every change. */
const vibration = () => (now ??= storedOptions().vibration);
export const setVibration = (next: Vibration) => {
  now = next;
};

/** Something felt in the hand. The phone's own "Touch feedback" setting has the last word. */
export function feel(kind: Kind) {
  const how = vibration();
  if (how === 'off') return;
  try {
    if (LauncherKit?.feel) LauncherKit.feel(kind, how === 'strong');
    // An app built before there were different ones has a single, firm one: only where there always was one.
    else if (kind !== 'back' && kind !== 'done' && kind !== 'no') LauncherKit?.haptic?.();
  } catch {
    // no window to feel it from
  }
}
