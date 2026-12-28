import type { AppNotification } from '../../modules/launcher-kit';

/** What Android's side writes for a notification with no words of its own. */
const NO_WORDS = 'Tap to open';
/** Android posts its own header for a group ("ranker_group", "Aggregate_…") under this number, which is in the key. */
const HEADER_NUMBER = '|2147483647|';
/** A header is posted together with what it is for. */
const TOGETHER_MS = 10_000;

const wordless = (n: AppNotification) => n.text === NO_WORDS && n.title === (n.appName ?? n.packageName);

/**
 * When an app has several notifications, Android (or the app) adds an empty one as their header. Its group has another
 * name than theirs, so the phone's side cannot tell, and it came up as a card of its own: the app's name and "Tap to
 * open". It is left out while the app's real ones are listed; a sale drawn with a layout of its own stays.
 */
export function withoutHeaders(items: AppNotification[]): AppNotification[] {
  return items.filter((n) => {
    if (!wordless(n)) return true;
    const real = items.filter((o) => o.packageName === n.packageName && !wordless(o));
    return !real.some((o) => n.key.includes(HEADER_NUMBER) || Math.abs(o.postTime - n.postTime) <= TOGETHER_MS);
  });
}
