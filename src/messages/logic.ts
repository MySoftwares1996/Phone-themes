import { codeOf } from '../controlcenter/code';
import type { Chat, Message, Who } from './native';

export type Kind = 'people' | 'bank' | 'code' | 'offer' | 'more';
export const KINDS: { key: Kind; label: string }[] = [
  { key: 'people', label: 'People' },
  { key: 'bank', label: 'Bank' },
  { key: 'code', label: 'Codes' },
  { key: 'offer', label: 'Offers' },
];

/** The same number, with or without its country. As in Store.kt. */
export function keyOf(number: string) {
  const digits = number.replace(/\D/g, '');
  return digits.length >= 7 ? digits.slice(-10) : number.trim().toLowerCase();
}

/** Can be answered and called: a number, not a sender with a name such as "VM-HDFCBK-S". */
export const isNumber = (sender: string) => /\d/.test(sender) && !/[a-z@]/i.test(sender);
/** Too short to be a person's. */
const isShort = (sender: string) => isNumber(sender) && sender.replace(/\D/g, '').length < 7;

/** "VM-HDFCBK-S" → "HDFCBK": what stands before and after it is for the phone company. */
export function senderName(sender: string) {
  const m = /^[A-Z]{2}-([A-Z0-9]{3,9})(?:-[A-Z])?$/i.exec(sender.trim());
  return m ? m[1].toUpperCase() : sender;
}

export const nameOf = (w: Who) => w.name || senderName(w.number);
export const titleOf = (who: Who[]) => who.map((w) => (who.length > 1 && w.name ? w.name.split(' ')[0] : nameOf(w))).join(', ') || 'Unknown';

const MONEY = /\b(a\/c|acct|account|debited|credited|upi|neft|imps|atm|emi|balance|bal|statement|credit card|debit card|bank|txn|transaction)\b/i;
const OFFER = /(\d+\s?% ?off|\boffers?\b|\bsale\b|\bdeals?\b|\bcoupon\b|\bcashback\b|\bflat\b.*\boff\b|\bfree\b|\bhurry\b|\bshop now\b|\bdiscount\b)/i;

/** What a chat is about, by who writes and what the newest message says. */
export function kindOf(chat: Pick<Chat, 'who' | 'last'>): Kind {
  const who = chat.who[0];
  if (!who || chat.who.length > 1 || who.name || (isNumber(who.number) && !isShort(who.number))) return 'people';
  if (codeOf({ title: '', text: chat.last })) return 'code';
  // India's senders say themselves that they advertise: "-P" at the end.
  if (/-P$/i.test(who.number)) return 'offer';
  if (MONEY.test(chat.last) || /BNK|BANK|BK$|UPI|PAYTM|CARD/i.test(senderName(who.number))) return 'bank';
  return OFFER.test(chat.last) ? 'offer' : 'more';
}

/** Somebody's number that is not in the contacts. */
export const isUnknown = (chat: Pick<Chat, 'who'>) => chat.who.length === 1 && !chat.who[0].name && isNumber(chat.who[0].number) && !isShort(chat.who[0].number);

const midnight = (at: number) => new Date(at).setHours(0, 0, 0, 0);
export const daysAgo = (at: number, now: number) => Math.round((midnight(now) - midnight(at)) / 86_400_000);
export const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** Beside a chat in the list. */
export function listTime(at: number, now: number) {
  const days = daysAgo(at, now);
  if (days <= 0) return clock(at);
  if (days === 1) return 'Yesterday';
  if (days < 7) return new Date(at).toLocaleDateString([], { weekday: 'long' });
  return new Date(at).toLocaleDateString([], { day: 'numeric', month: 'numeric', year: '2-digit' });
}

/** Over a stretch of messages: "Today 11:52". Later days too, for what goes out later. */
export function dayTime(at: number, now: number) {
  const days = daysAgo(at, now);
  const day =
    days === 0 ? 'Today'
    : days === 1 ? 'Yesterday'
    : days === -1 ? 'Tomorrow'
    : Math.abs(days) < 7 ? new Date(at).toLocaleDateString([], { weekday: 'long' })
    : new Date(at).toLocaleDateString([], { day: 'numeric', month: 'short', ...(new Date(at).getFullYear() !== new Date(now).getFullYear() ? { year: 'numeric' as const } : null) });
  return `${day} ${clock(at)}`;
}

/** So long a silence brings the time anew. */
const PAUSE_MS = 3_600_000;
/** An SMS to a group is one to each of them: within this time they are one here. */
const SAME_MS = 60_000;

export type Line = Message & {
  /** The time over it. */
  day: boolean;
  /** Stands apart from the one before: the other one writes, or it is new stretch. */
  gap: boolean;
  /** Others of the group's that say the same. */
  all: string[];
};

const WORST = ['failed', 'sending', 'sent', 'delivered'] as const;

/** Newest first in and out: each with what stands around it. */
export function linesOf(messages: Message[]): Line[] {
  const out: Line[] = [];
  // From the oldest on.
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    const before = out[out.length - 1];
    if (before && m.mine && before.mine && before.id[0] === 's' && m.id[0] === 's' && before.from !== m.from && before.text === m.text && m.at - before.at < SAME_MS && !before.all.includes(m.id)) {
      before.all.push(m.id);
      // Not sent to one of them is not sent.
      if (WORST.indexOf(m.state as 'sent') < WORST.indexOf(before.state as 'sent')) before.state = m.state;
      continue;
    }
    const day = !before || m.at - before.at > PAUSE_MS || daysAgo(before.at, m.at) !== 0;
    out.push({ ...m, day, gap: day || before.mine !== m.mine || (!m.mine && before.from !== m.from), all: [m.id] });
  }
  return out.reverse();
}

export type Bit = { text: string; url?: string };
const LINK = /((?:https?:\/\/|www\.)[^\s<>"]+[^\s<>".,;:!?)\]'])|(\b[\w.+-]+@[\w-]+\.[\w.-]*\w)|(\+?\d[\d -]{8,14}\d)/gi;

/** Words with the links, addresses and telephone numbers in them. */
export function bitsOf(text: string): Bit[] {
  const out: Bit[] = [];
  let from = 0;
  for (const m of text.matchAll(LINK)) {
    if (m[3]) {
      const digits = m[3].replace(/\D/g, '');
      // A telephone number has ten digits, or more with its country; an account or an order number is none.
      if (!(digits.length === 10 && /^[6-9]/.test(digits)) && !(digits.length > 10 && /^(\+|0|1800|91)/.test(m[3]) && digits.length < 14)) continue;
    }
    if (m.index > from) out.push({ text: text.slice(from, m.index) });
    out.push({ text: m[0], url: m[1] ? (/^http/i.test(m[1]) ? m[1] : `https://${m[1]}`) : m[2] ? `mailto:${m[2]}` : `tel:${m[3].replace(/[^\d+]/g, '')}` });
    from = m.index + m[0].length;
  }
  if (from < text.length) out.push({ text: text.slice(from) });
  return out;
}

/** The words with the part that is looked for in the middle, and where it is. */
export function around(text: string, words: string): { before: string; hit: string; after: string } | null {
  const flat = text.replace(/\s+/g, ' ');
  const at = flat.toLowerCase().indexOf(words.toLowerCase());
  if (at < 0) return null;
  const from = at > 36 ? flat.lastIndexOf(' ', at - 20) + 1 : 0;
  return { before: (from > 0 ? '…' : '') + flat.slice(from, at), hit: flat.slice(at, at + words.length), after: flat.slice(at + words.length) };
}

/** Only faces and signs, up to three: shown large and without a bubble. */
export const onlyEmoji = (text: string) => /^(?:\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|\uFE0F|\u200D\p{Extended_Pictographic})*\s?){1,3}$/u.test(text.trim());

/** What an arriving message brings with it, as on an iPhone. */
export function showFor(text: string): 'balloons' | 'confetti' | null {
  if (/happy birthday|పుట్టినరోజు శుభాకాంక్షలు|जन्मदिन (मुबारक|की)/i.test(text)) return 'balloons';
  return /congratulations|\bcongrats\b|happy new year|అభినందనలు|बधाई/i.test(text) ? 'confetti' : null;
}

/** Ready times for "Send later" and "Remind me". */
export function readyTimes(now: Date): { label: string; at: number }[] {
  const at = (days: number, hour: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour).getTime();
  const out = [{ label: 'In 1 hour', at: Math.ceil((now.getTime() + 3_600_000) / 60_000) * 60_000 }];
  if (now.getHours() < 20) out.push({ label: 'Tonight', at: at(0, 21) });
  out.push({ label: 'Midnight', at: at(1, 0) }, { label: 'Tomorrow morning', at: at(1, 8) });
  return out;
}

/** How many SMS it is: shown from the second on. */
export function smsCount(text: string) {
  const plain = /^[\n\r\x20-\x5F\x61-\x7E£¥èéùìòÇØøÅåΔΦΓΛΩΠΨΣΘΞÆæßÉÄÖÑÜ§¿äöñüà€¡¤]*$/.test(text);
  const length = plain ? text.replace(/[\^{}\\[\]~|€]/g, 'xx').length : text.length;
  const [one, more] = plain ? [160, 153] : [70, 67];
  return length <= one ? 1 : Math.ceil(length / more);
}
