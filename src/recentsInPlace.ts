import { LauncherKit } from '../modules/launcher-kit';

let wanted = false;
let holds = 0;
const tell = () => LauncherKit?.setRecentsOverride?.(wanted && holds === 0);

/** Whether the theme's recent apps come instead of the phone's own, in every app (Settings → Recent apps). */
export function setRecentsInPlace(on: boolean) {
  wanted = on;
  tell();
}

/**
 * Not while Android asks something over one of our own pages: that question was taken for the phone's list of recent apps, and
 * the theme's list came over it. Gives back what ends it.
 */
export function holdRecents(): () => void {
  let over = false;
  holds++;
  tell();
  return () => {
    if (over) return;
    over = true;
    holds--;
    tell();
  };
}
