import {hasDialer, quiet} from './native';
import {loadPrefs} from './prefs';

/** After the home screen has come to rest. */
const RESTED_MS = 3500;

/** The phone app is read in while the home screen rests, with what is chosen for it: its page is then there at once, in the right colours. */
export function makeDialerReady(): () => void {
  if (!hasDialer) return () => {};
  const timer = setTimeout(() => {
    loadPrefs();
    import('./root').catch(quiet);
  }, RESTED_MS);
  return () => clearTimeout(timer);
}
