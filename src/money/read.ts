import type { Message } from '../messages/native';

/** One payment a bank (or a payment app) told of in a message. */
export type Payment = { id: string; thread: number; at: number; rupees: number; out: boolean; who: string; ref: string };

const SUM = /(?:\brs\.?|\binr|₹)\s*([\d,]+(?:\.\d{1,2})?)/i;
const OUT = /\b(debited|spent|withdrawn|paid|sent|purchase(?:d)?|deducted|charged)\b/i;
const IN = /\b(credited|received|deposited|refund(?:ed)?|reversed)\b/i;
/** Nothing has moved yet, or nothing did. */
const NOT = /\b(otp|one[- ]time password|verification code|will be (?:auto[- ]?)?(?:debited|deducted|charged)|to be debited|due (?:on|date|by)|overdue|is due|min(?:imum)? (?:amt|amount)|requested|request(?:s)? (?:money|for)|collect request|declined|failed|unsuccessful|could not|not (?:processed|completed)|insufficient|pre-?approved|eligible|apply now|offer|cashback up ?to|win |loan up ?to|mandate|e-?nach|bill (?:is )?generated|statement)\b/i;
/** The card's bill, paid out of the account: what was bought with the card is counted already. */
const CARD_BILL = /\b(?:payment of .{0,40}(?:received|credited).{0,40}credit card|towards (?:your )?(?:.{0,24})credit card|credit card (?:bill )?payment)\b/i;

const ref = (t: string) => /\b(?:upi|ref(?:erence)?|rrn|utr|txn|imps|neft)\b[^\d]{0,24}(\d{9,16})\b/i.exec(t)?.[1] ?? '';

function other(t: string, out: boolean) {
  const ways = out
    ? [/\bto (?:vpa )?([a-z0-9][\w .&'*@/-]{1,40}?)(?= on\b| ref| upi| via|\.|,|;|\(| not you|$)/im, /\bat ([a-z0-9][\w .&'*/-]{1,40}?)(?= on\b| ref| via|\.|,|;|\(|$)/im, /;\s*([a-z][\w .&'*-]{1,40}?) credited/im]
    : [/\bfrom (?:vpa )?([a-z0-9][\w .&'*@/-]{1,40}?)(?= on\b| ref| upi| via|\.|,|;|\(|$)/im, /\bby (?:vpa )?([a-z0-9][\w .&'*@/-]{1,40}?)(?= on\b| ref| upi| via|\.|,|;|\(|$)/im];
  for (const w of ways) {
    const name = w.exec(t)?.[1].trim().replace(/\s+/g, ' ').replace(/@.*$/, '');
    // "from A/c XX12" is an account, not somebody.
    if (name && !/^(?:your |ur |a\/?c\b|acct|account|\w+ bank a\/?c\b|[x*\d]+$|block|report|stop)/i.test(name)) return name;
  }
  return '';
}

/** The payment in a message, or null. Only what a sender with a name wrote counts: a friend's "I paid Rs 500" does not. */
export function paymentOf(m: Pick<Message, 'id' | 'thread' | 'at' | 'text' | 'from' | 'mine'>): Payment | null {
  // India's senders say themselves that they advertise: "-P" at the end.
  if (m.mine || !/[a-z]/i.test(m.from) || /-P$/i.test(m.from.trim())) return null;
  const t = m.text;
  if (NOT.test(t) || CARD_BILL.test(t)) return null;
  const sum = SUM.exec(t);
  if (!sum) return null;
  const rupees = Number(sum[1].replace(/,/g, ''));
  if (!(rupees > 0)) return null;
  const o = OUT.exec(t);
  const i = IN.exec(t);
  if (!o && !i) return null;
  // "debited for Rs 250; RAVI credited": what is said first is about one's own account.
  const out = !!o && (!i || o.index < i.index);
  return { id: m.id, thread: m.thread, at: m.at, rupees, out, who: other(t, out), ref: ref(t) };
}

const NEAR = 4 * 60_000;

/** Newest first. Told of twice (the bank and the payment app) counts once; from one own account to another not at all. */
export function tidy(all: Payment[]): Payment[] {
  const list = [...all].sort((a, b) => b.at - a.at);
  const gone = new Set<Payment>();
  list.forEach((p, i) => {
    if (gone.has(p)) return;
    for (const q of list.slice(i + 1)) {
      if (gone.has(q) || p.rupees !== q.rupees) continue;
      const same = !!p.ref && p.ref === q.ref;
      if (p.out !== q.out) {
        if (same) gone.add(p).add(q);
      } else if (same || (p.at - q.at < NEAR && p.thread !== q.thread && (!p.ref || !q.ref))) gone.add(q);
    }
  });
  return list.filter((p) => !gone.has(p));
}

/** When the money month now running began: on day `first`, at midnight. */
export function monthStart(now: Date, first: number): number {
  const month = now.getMonth() - (now.getDate() < first ? 1 : 0);
  return new Date(now.getFullYear(), month, first).getTime();
}

export type Sums = { spent: number; came: number; today: number };
export function sums(list: Payment[], now: Date): Sums {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const of = (p: Payment[]) => Math.round(p.reduce((n, x) => n + x.rupees, 0));
  const out = list.filter((p) => p.out);
  return { spent: of(out), came: of(list.filter((p) => !p.out)), today: of(out.filter((p) => p.at >= day)) };
}

/** 123456 → "₹1,23,456", as it is written in India. */
export function rupees(n: number) {
  const s = String(Math.round(n));
  const head = s.slice(0, -3);
  return `₹${head ? `${head.replace(/\B(?=(\d\d)+$)/g, ',')},` : ''}${s.slice(-3)}`;
}
