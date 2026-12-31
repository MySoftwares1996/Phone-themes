import { AppState } from 'react-native';

/** An app that was started has covered this screen long before. */
const MOST_MS = 1500;

/**
 * For what is to go as an app is opened: `unseen` runs once another screen has taken over. The phone draws nothing more of
 * this one then, so the change is not seen under the app that is opening, and is already so on the way back. Where nothing
 * takes over (the app could not be opened, or came in a small window), `seen` runs instead.
 */
export function whenLeft(unseen: () => void, seen: () => void) {
  const done = (run: () => void) => {
    clearTimeout(late);
    sub.remove();
    run();
  };
  const sub = AppState.addEventListener('change', (state) => state === 'background' && done(unseen));
  const late = setTimeout(() => done(seen), MOST_MS);
}
