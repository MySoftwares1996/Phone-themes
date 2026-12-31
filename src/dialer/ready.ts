import {hasDialer, quiet} from './native';
import {hasMessages, learn, Native as Messages} from '../messages/native';
import {loadPrefs} from './prefs';

/** After the home screen has come to rest. */
const RESTED_MS = 3500;

/** The phone app (and Messages, where it is the phone's) is read in while the home screen rests, with what is chosen for it: its page is then there at once, in the right colours. */
export function makeDialerReady(): () => void {
  if (!hasDialer) return () => {};
  const timer = setTimeout(() => {
    loadPrefs();
    import('./root').catch(quiet);
    if (hasMessages) {
      void learn().then(() => {
        if (!Messages.isDefault()) return;
        import('../messages/root').catch(quiet);
        import('../messages/store').then(m => m.begin()).catch(quiet);
      });
    }
  }, RESTED_MS);
  return () => clearTimeout(timer);
}
