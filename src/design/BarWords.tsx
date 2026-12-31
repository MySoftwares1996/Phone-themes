import { useEffect, useState } from 'react';
import { AppState, StatusBar } from 'react-native';

import { front as dialer, onFront, type DialerScreen } from '../dialer/native';
import { front as messages, onNative } from '../messages/native';

/** The home screen with its sheets, one of the phone app's screens, Messages, or one that lies over all of them (the lock screen, the centres). */
type Screen = 'home' | 'over' | 'messages' | DialerScreen;

/**
 * Whether the words of the status bar are black: each screen has its own say. React Native keeps one list for all of the
 * app's screens, and tells the last in it to the screen in front. The phone app, waiting behind, is still in that list:
 * so its black words went to the home screen, over a dark wallpaper.
 */
const asked: Say[] = [];
/** From when the phone app says that it has gone: by then the next screen is the one that Android's setting goes to. */
const GONE_MS = 80;
let listens = false;

function tell() {
  const here = dialer() ?? messages() ?? 'home';
  const dark = asked.findLast((say) => say.of === here)?.dark ?? false;
  // Those over it are dark, and their words white from the start. The one in front may be one of them.
  if (dark && here === 'home' && asked.some((say) => say.of === 'over')) return;
  StatusBar.setBarStyle(dark ? 'dark-content' : 'light-content');
}

function listen() {
  if (listens) return;
  listens = true;
  AppState.addEventListener('change', (state) => state === 'active' && tell());
  onFront((screen) => void (screen ? tell() : setTimeout(tell, GONE_MS)));
  onNative('front', (screen) => void (screen ? tell() : setTimeout(tell, GONE_MS)));
}

class Say {
  constructor(
    readonly of: Screen,
    public dark: boolean,
  ) {}

  join() {
    listen();
    asked.push(this);
    tell();
    return () => {
      asked.splice(asked.indexOf(this), 1);
      tell();
    };
  }

  turn(dark: boolean) {
    if (dark === this.dark) return;
    this.dark = dark;
    tell();
  }
}

/** On a page whose top is light: `dark`. The last one on a screen counts. */
export function BarWords({ of = 'home', dark = false }: { of?: Screen; dark?: boolean }) {
  const [say] = useState(() => new Say(of, dark));
  useEffect(() => say.join(), [say]);
  useEffect(() => say.turn(dark), [say, dark]);
  return null;
}
