import { LauncherKit, type AppNotification } from '../../modules/launcher-kit';
import { DIALER_ID } from '../recents';
import { onNotificationsChanged } from './changeEvents';

/**
 * A missed call is told of twice: by the phone's own call service, and by the Phone app in here, which posts one with
 * Call back, Remind me and Message. The one from here stays, under the Phone app's name and sign; the other goes.
 */
/** An APK of before 1 January 2027 gives them the launcher's own name. */
const OWN = new Set(['com.phonethemes.launcher', DIALER_ID]);
const OWN_TITLE = 'Missed call';
/** The call services and phone apps of Android and of the makers. */
const PHONES = /telecom|dialer|incallui|callui|\.(phone|contacts)$/i;
/** Both are posted as the call ends. */
const TOGETHER_MS = 60_000;

const isOurs = (n: AppNotification) => OWN.has(n.packageName) && n.title === OWN_TITLE;
/** Any that the Phone app in here posts of a call that is over: also the morning's list of calls to return, and the reminder of one. */
const isCalls = (n: AppNotification) =>
  OWN.has(n.packageName) && (n.title === OWN_TITLE || /^\d+ missed calls? to return$/.test(n.title) || n.text === 'You asked to be reminded about this call.');
/** A number is the same however it is spaced; a name whatever its letters. */
const who = (text: string) => {
  const digits = text.replace(/\D/g, '');
  return digits.length > 4 ? digits.slice(-10) : text.trim().toLowerCase();
};
/** In the phone's own words for "missed", or, in another language, about the same person. After several calls it only counts them. */
const same = (theirs: AppNotification, ours: AppNotification) =>
  Math.abs(theirs.postTime - ours.postTime) <= TOGETHER_MS && (/missed/i.test(theirs.title) || (!!ours.text && who(theirs.text) === who(ours.text)));

/** The phone's own notifications of calls that ours tell of already. */
export function toldTwice(items: AppNotification[]): AppNotification[] {
  const ours = items.filter(isOurs);
  return ours.length === 0 ? [] : items.filter((n) => !OWN.has(n.packageName) && PHONES.test(n.packageName) && ours.some((o) => same(n, o)));
}

/** The list with every missed call in it once, and all that is about calls under the Phone app's name and sign. */
export function missedOnce(items: AppNotification[]): AppNotification[] {
  if (!items.some(isCalls)) return items;
  const twice = toldTwice(items);
  return items.filter((n) => !twice.includes(n)).map((n) => (isCalls(n) ? { ...n, packageName: DIALER_ID, appName: 'Phone', icon: null } : n));
}

/** Takes the second one off the phone itself as it comes, and with it its icon beside the time. Returns the end of it. */
export function keepMissedOnce(): () => void {
  const look = () => {
    try {
      if (!LauncherKit?.hasNotificationAccess()) return;
      for (const n of toldTwice(LauncherKit.getNotifications())) if (n.clearable !== false) LauncherKit.dismissNotification?.(n.key);
    } catch {
      // The listener is reconnecting: the next change comes by here again, and the lists leave it out in any case.
    }
  };
  look();
  return onNotificationsChanged(look);
}
