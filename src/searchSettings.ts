/** The most of each kind that Search shows. */
export const MOST_SWITCHES = 3;
export const MOST_PAGES = 3;
/** Shorter than this, what was typed is the beginning of an app's name or a person's before it is a setting. */
const SURE = 4;

/** "Wi-Fi" and "wifi" are one word. */
const plain = (text: string) => text.toLowerCase().replace(/[-’']/g, '');
const wordsOf = (text: string) => plain(text).split(/[^\p{L}\p{N}%]+/u).filter(Boolean);

/** Other words a person might type for one of the phone's controls. */
export const ALSO: Record<string, string> = {
  wifi: 'internet network', bluetooth: 'earphones earbuds headphones', mobileData: 'internet 4g 5g sim', airplane: 'flight', hotspot: 'tethering share internet',
  dnd: 'dnd silent focus quiet', darkMode: 'theme black', nightLight: 'eye comfort blue yellow', torch: 'flashlight light', location: 'gps maps',
  rotation: 'rotate turn landscape', extraDim: 'dark brightness', batterySaver: 'power saving', autoBrightness: 'automatic light', display: 'font size letters screen',
  sound: 'volume ringtone', battery: 'usage', storage: 'space memory', nfc: 'tap pay', security: 'password pin fingerprint', apps: 'uninstall', about: 'model android version', date: 'clock timezone',
};

/**
 * Those whose name begins with every word typed, then those meant by other words for them. While an app or a person is found
 * by a few letters, no setting is put among them.
 */
export function meant<T>(all: T[], query: string, nameOf: (t: T) => string, others: (t: T) => string, busy: boolean): T[] {
  const typed = wordsOf(query);
  const long = typed.join('').length;
  if (long < 2 || (busy && long < SURE)) return [];
  const holds = (text: string, exact = false) => {
    const words = wordsOf(text);
    return typed.every((t) => words.some((w) => (exact ? w === t : w.startsWith(t))));
  };
  const named = all.filter((t) => holds(nameOf(t)));
  return [...named, ...all.filter((t) => !named.includes(t) && holds(`${nameOf(t)} ${others(t)}`, long < SURE))];
}
