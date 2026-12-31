import { AppState } from 'react-native';

import { LauncherKit } from '../modules/launcher-kit';

let wanted = false;
let holds = 0;
const tell = () => LauncherKit?.setRecentsOverride?.(wanted && holds === 0);

/** Whether the theme's recent apps come instead of the phone's own, in every app (Settings → Recent apps). */
export function setRecentsInPlace(on: boolean) {
  wanted = on;
  tell();
}

/** Android may never tell how its question ended: the phone's own list would come from then on. */
const MOST_MS = 3 * 60_000;

/**
 * Not while Android asks something over one of our own pages: that question was taken for the phone's list of recent apps, and
 * the theme's list came over it. Gives back what ends it; it ends by itself in time.
 */
export function holdRecents(): () => void {
  let over = false;
  const from = Date.now();
  holds++;
  tell();
  const end = () => {
    if (over) return;
    over = true;
    clearTimeout(timer);
    back.remove();
    holds--;
    tell();
  };
  const timer = setTimeout(end, MOST_MS);
  // Android holds timers still while none of our pages is in front.
  const back = AppState.addEventListener('change', (s) => s === 'active' && Date.now() - from > MOST_MS && end());
  return end;
}
