import type { AppNotification } from '../../modules/launcher-kit';
import { controlCenter } from './native';

/** Words of an app or a notification that reminds of something, and buttons that only what rings has. */
const REMINDS = /alarm|clock|remind|timer|to[- ]?do\b|\btodo|\btasks?\b|overdue|medicine/i;
const RINGING = /\b(snooze|dismiss|silence|turn off|i.?m up)\b/i;
/** The button that ends it. */
const ENDS = /^(dismiss|stop|silence|turn off|i.?m up)\b/i;

/** An alarm that rings now: Android's side says so, or its buttons do. An older APK does not tell. */
export const ringsNow = (n: AppNotification) => !!n.rings || (n.clearable === false && !!n.actions?.some((a) => RINGING.test(a.title)));

/** An alarm that rings, or what an app that reminds keeps on the phone and may ring with: it is never put away unseen. */
export function mayRing(n: AppNotification): boolean {
  if (n.clearable) return false;
  return ringsNow(n) || [n.packageName, n.appName, n.title].some((w) => !!w && REMINDS.test(w));
}

/** Apps whose notification lasts as long as what it tells of: a recording, a stopwatch, the way somewhere. */
const LASTS = /screen.?rec|recorder|record(ing)?\b|stop ?watch|\btimer|navigat|\bmaps?\b|mappls|waze/i;

/**
 * What goes on now and stands in the black pill for as long. Hidden for a day as other running things are, Android hid every new one
 * of that app too: after one "Clear" no recording was in the pill any more (the owner's film of 31 Dec, 4:54 pm). So it stays.
 */
export const goesOn = (n: AppNotification) => n.clearable === false && [n.packageName, n.appName, n.title].some((w) => !!w && LASTS.test(w));

/** The alarm's own button that stops it, where it has one. */
export const endButton = (n: AppNotification) => n.actions?.find((a) => !a.reply && ENDS.test(a.title.trim()));

/** Presses it; false when there is none. */
export function endRinging(n: AppNotification): boolean {
  const end = endButton(n);
  return !!end && !!controlCenter?.notificationAction?.(n.key, end.index, '');
}

/** The same list with what rings at its top. */
export const ringsFirst = <T extends AppNotification>(items: T[]): T[] =>
  items.some((n) => n.rings) ? [...items.filter((n) => n.rings), ...items.filter((n) => !n.rings)] : items;

/** Neither Android nor its app lets this one go by a swipe: pushed aside it comes back at once, instead of leaving an empty place. */
export const staysPut = (n: AppNotification) => !n.clearable && (mayRing(n) ? !endButton(n) : goesOn(n));
