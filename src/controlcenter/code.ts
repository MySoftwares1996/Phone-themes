import type { AppNotification } from '../../modules/launcher-kit';

/** As in ControlCenterClassifier.kt, which sorts the history by the same words. */
const WORDS = /\b(otp|one[- ]?time[- ](password|passcode|code|pin)|verification code|security code|login code)\b/i;
const CODE = /(?<![\d.,])(\d{3}[- ]\d{3}|\d{4,8})(?!\d|[.,]\d)/g;
/** Not the money it is for, nor the end of a card's or a phone's number. */
const NOT_IT = /(rs\.?|inr|₹|\$|€|£|x+|\*+|ending( with| in)?|a\/c( no\.?)?|card|account|call|dial)\s*[:.-]?\s*$/i;
/** So long a code is worth something: only then its message opens by itself. */
const FRESH_MS = 15 * 60_000;

/** The one-time code a message brings, without the space or dash in it; null for every other notification. */
export function codeOf(n: Pick<AppNotification, 'title' | 'text'>): string | null {
  const text = n.text ?? '';
  if (!WORDS.test(`${n.title ?? ''} ${text}`)) return null;
  const word = text.search(WORDS);
  // Of several numbers the one nearest to the word is it.
  const all = [...text.matchAll(CODE)].filter((m) => !NOT_IT.test(text.slice(0, m.index)));
  const near = all.reduce<RegExpMatchArray | null>((best, m) => (!best || Math.abs(m.index - word) < Math.abs(best.index! - word) ? m : best), null);
  return near ? near[1].replace(/\D/g, '') : null;
}

export const isFresh = (n: Pick<AppNotification, 'postTime'>, now: number) => now - n.postTime < FRESH_MS;
