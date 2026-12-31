import * as IntentLauncher from 'expo-intent-launcher';
import type { ComponentRef } from 'react';
import type { View } from 'react-native';

import { LauncherKit } from '../modules/launcher-kit';
import { openDialer } from './dialer/native';
import { openMessages } from './messages/native';
import { DIALER_ID, MESSAGES_ID, pictureAside } from './recents';
import { storedOptions } from './settings/stored';
import { tune } from './support/tune';

/** Left, top, width and height on the screen, in dp. */
export type Place = readonly [number, number, number, number];

/** Where something lies just now: what a finger tapped (`event.currentTarget`), or what a ref holds. */
export function placeOf(view: ComponentRef<typeof View> | number | null): Place | undefined {
  let place: Place | undefined;
  // Told at once, not later.
  if (view && typeof view === 'object') view.measureInWindow?.((x, y, width, height) => (place = [x, y, width, height]));
  return place;
}

/**
 * How long the card that grew out of the icon stays before it lets the page be seen, and how long it waits at most for the home
 * screen's picture behind it, in ms. ColorOS still moves the Messages page for half a second after it has come: black corners
 * were seen through the card (the owner's film, 31 Dec, 10:25 pm).
 */
const CARD = { stays: 640, cover: 260 };
const USUAL = { stays: undefined, cover: undefined };
/** By then the card has gone. */
const OPENED_MS = 1600;
let back: ReturnType<typeof setTimeout> | undefined;
function cardFor(id: string) {
  clearTimeout(back);
  tune(id === MESSAGES_ID ? CARD : USUAL);
  // An app opened from the list of recent apps goes by the same numbers.
  if (id === MESSAGES_ID) back = setTimeout(() => tune(USUAL), OPENED_MS);
}

/**
 * Starts an app, a cloned or a work one ("<package>@<profile>") or the launcher's own phone app and Messages (`DIALER_ID`, `MESSAGES_ID`) too. It
 * comes out of the place it was touched at: `from`, or where the finger came down. Throws when there is no such app.
 */
export function startApp(id: string, from?: Place) {
  const way = storedOptions().appsOpen;
  if (LauncherKit?.openAppFrom && way !== 'phone') {
    if (id === DIALER_ID) pictureAside(id);
    cardFor(id);
    if (!LauncherKit.openAppFrom(id, from ?? [], way)) throw new Error('there is no such app now');
  } else if (id === DIALER_ID) openDialer();
  else if (id === MESSAGES_ID) openMessages();
  else if (id.includes('@')) {
    // It opens in its own profile.
    if (LauncherKit?.launchProfileApp(id) === false) throw new Error('the profile has no such app now');
  } else IntentLauncher.openApplication(id);
}
