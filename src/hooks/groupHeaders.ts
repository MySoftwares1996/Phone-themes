import type { AppNotification } from '../../modules/launcher-kit';

/** What Android's side writes for a notification with no words of its own. */
const NO_WORDS = 'Tap to open';
/** Android posts its own header for a group ("ranker_group", "Aggregate_…") under this number, which is in the key. */
const HEADER_NUMBER = '|2147483647|';
/** A header is posted together with what it is for. */
const TOGETHER_MS = 10_000;

const bare = (n: AppNotification) => n.text === NO_WORDS && n.title === (n.appName ?? n.packageName);
/** A header has no buttons, and never rings: the phone's Clock draws its ringing timer itself, and that was left out beside another one of the Clock. */
const wordless = (n: AppNotification) => bare(n) && !n.rings && !n.actions?.length;

/**
 * When an app has several notifications, Android (or the app) adds an empty one as their header. Its group has another
 * name than theirs, so the phone's side cannot tell, and it came up as a card of its own: the app's name and "Tap to
 * open". It is left out while the app's real ones are listed; a sale drawn with a layout of its own stays.
 */
export function withoutHeaders(all: AppNotification[]): AppNotification[] {
  // What rings says so, where its app has left the words to its own drawing.
  const items = all.some((n) => n.rings && bare(n)) ? all.map((n) => (n.rings && bare(n) ? { ...n, text: 'Ringing' } : n)) : all;
  if (!items.some(wordless)) return items;
  // When each app's real ones were posted.
  const real = new Map<string, number[]>();
  for (const n of items) {
    if (wordless(n)) continue;
    const times = real.get(n.packageName);
    if (times) times.push(n.postTime);
    else real.set(n.packageName, [n.postTime]);
  }
  return items.filter((n) => {
    const times = wordless(n) && real.get(n.packageName);
    return !times || !(n.key.includes(HEADER_NUMBER) || times.some((at) => Math.abs(at - n.postTime) <= TOGETHER_MS));
  });
}
