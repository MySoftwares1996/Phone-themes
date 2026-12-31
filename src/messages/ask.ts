import { AppState, ToastAndroid } from 'react-native';

import { holdRecents } from '../recentsInPlace';
import { noted } from '../support/errorLog';
import { letIn, Native } from './native';
import { look, now } from './store';

/** Quicker than anyone reads a question and answers it: Android has closed it unseen. */
const UNSEEN_MS = 1200;
/** Our own page may only now tell that it is back from that question. */
const SETTLES_MS = 1500;
const MOST_MS = 3 * 60_000;

/** Android's page with the default apps, where the message app can be chosen by hand, or given back to another one. */
export function openAppList(words: string, release = holdRecents()) {
  const from = Date.now();
  const end = () => {
    back.remove();
    clearTimeout(timer);
    release();
    void look();
  };
  const back = AppState.addEventListener('change', (s) => s === 'active' && Date.now() - from > SETTLES_MS && end());
  const timer = setTimeout(end, MOST_MS);
  ToastAndroid.show(words, ToastAndroid.LONG);
  try {
    Native.openDefaults();
  } catch (e) {
    noted('Messages: list of default apps')(e);
    end();
  }
}

/**
 * Android's question whether this is to be the message app. Some phones close it at once, without a word: then the page where it
 * can be chosen by hand comes by itself.
 */
export async function askForMessages(): Promise<boolean> {
  const release = holdRecents();
  const from = Date.now();
  const yes = await Native.askDefault().catch((e: unknown) => {
    noted('Messages: Android’s question')(e);
    return false;
  });
  await look().catch(noted('Messages'));
  // Closed unseen as there was nothing to ask: it is the message app already.
  const ours = yes || now().ours;
  if (ours || Date.now() - from > UNSEEN_MS) release();
  else openAppList('Tap “SMS app”, then “Phone Themes”', release);
  return ours;
}

/** It stands in Android's list as the message app, and still may not read them. */
export async function letMessagesIn() {
  const asked = await letIn().catch(() => false);
  await look();
  if (now().ours || asked) return;
  ToastAndroid.show('Tap “Permissions”, “SMS”, then “Allow”', ToastAndroid.LONG);
  Native.openAppPage();
}
