import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit, type Contact, type RecentCall, type SimCard } from '../../modules/launcher-kit';

/** Extra room at the top of a page, for a banner floating over it ("Make this your default phone app"). */
export const TopExtra = createContext(0);

/** Where content starts: below the status row (which is at least 28 high, even without a notch inset). */
export function useTopInset() {
  return Math.max(useSafeAreaInsets().top, 28) + useContext(TopExtra);
}


/** "+91 98480 12345", "098480 12345" and "9848012345" are the same line: compare the last 10 digits. */
export function keyOf(number: string) {
  const digits = number.replace(/\D/g, '');
  return digits.length >= 7 ? digits.slice(-10) : number.trim();
}

export type Person = { contact: Contact; label: string };

/** Looks people up by number. */
export function useContactIndex(contacts: Contact[]) {
  return useMemo(() => {
    const map = new Map<string, Person>();
    for (const c of contacts) for (const n of c.numbers) map.set(keyOf(n.number), { contact: c, label: n.label });
    return map;
  }, [contacts]);
}

/** The SIMs that can call (two chips when the phone has two). Re-read when the app comes back. */
export function useSims() {
  const [sims, setSims] = useState<SimCard[]>(() => readSims());
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setSims(readSims()));
    return () => sub.remove();
  }, []);
  return sims;
}

function readSims(): SimCard[] {
  try {
    return LauncherKit?.getSimCards?.() ?? [];
  } catch {
    return [];
  }
}

export function simLabel(slot: number | null | undefined, sims: SimCard[]) {
  return sims.length > 1 && slot ? `SIM ${slot}` : '';
}

// ---------- Keypad matching ----------

const T9: Record<string, string> = {};
(['', '', 'abc', 'def', 'ghi', 'jkl', 'mno', 'pqrs', 'tuv', 'wxyz'] as const).forEach((letters, digit) => {
  for (const l of letters) T9[l] = String(digit);
});

const t9 = (word: string) =>
  word
    .toLowerCase()
    .split('')
    .map((ch) => T9[ch] ?? (/\d/.test(ch) ? ch : ''))
    .join('');

export type KeypadMatch = {
  contact: Contact;
  number: string;
  label: string;
  /** Where the typed digits are in the number (to show them bold), or null when the name matched. */
  at: [number, number] | null;
};

/** Contacts whose number contains the typed digits, or whose name starts with them on the keypad letters. */
export function matchKeypad(typed: string, contacts: Contact[], limit = 20): KeypadMatch[] {
  const digits = typed.replace(/\D/g, '');
  if (digits.length < 2) return [];
  const scored: { m: KeypadMatch; score: number }[] = [];
  for (const c of contacts) {
    let best: { m: KeypadMatch; score: number } | null = null;
    for (const n of c.numbers) {
      const plain = n.number.replace(/\D/g, '');
      const i = plain.indexOf(digits);
      if (i < 0) continue;
      // Bold the digits in the number as written (with its spaces).
      let seen = 0;
      let start = -1;
      let end = -1;
      for (let k = 0; k < n.number.length; k++) {
        if (!/\d/.test(n.number[k])) continue;
        if (seen === i) start = k;
        if (seen === i + digits.length - 1) {
          end = k + 1;
          break;
        }
        seen++;
      }
      const score = i === 0 || plain.endsWith(digits) ? 3 : 2;
      if (!best || score > best.score) best = { m: { contact: c, number: n.number, label: n.label, at: start >= 0 && end > start ? [start, end] : null }, score };
    }
    if (!best) {
      const words = c.name.split(/\s+/).map(t9);
      if (words.some((w) => w.startsWith(digits)) || t9(c.name.replace(/\s+/g, '')).startsWith(digits)) {
        const n = c.numbers[0];
        if (n) best = { m: { contact: c, number: n.number, label: n.label, at: null }, score: 1 };
      }
    }
    if (best) scored.push(best);
  }
  return scored
    .sort((a, b) => b.score - a.score || Number(b.m.contact.starred) - Number(a.m.contact.starred))
    .slice(0, limit)
    .map((s) => s.m);
}

// ---------- Recents ----------

export type RecentGroup = { id: string; first: RecentCall; count: number; calls: RecentCall[] };

/** Calls in a row with the same number (and the same kind: missed or not) show as one line with a count. */
export function groupRecents(recents: RecentCall[]): RecentGroup[] {
  const out: RecentGroup[] = [];
  for (const r of recents) {
    const last = out[out.length - 1];
    const missed = r.type === 'missed';
    if (last && keyOf(last.first.number) === keyOf(r.number) && (last.first.type === 'missed') === missed) {
      last.count++;
      last.calls.push(r);
    } else {
      out.push({ id: r.id, first: r, count: 1, calls: [r] });
    }
  }
  return out;
}

/** People you call often, most of all around this time of day; favourites are left out (they are above). */
export function suggestions(recents: RecentCall[], index: Map<string, Person>, now: number, limit = 3) {
  const since = now - 30 * 86400000;
  const minute = (ms: number) => {
    const d = new Date(ms);
    return d.getHours() * 60 + d.getMinutes();
  };
  const nowMin = minute(now);
  const score = new Map<string, { person: Person; number: string; total: number; nearNow: number }>();
  for (const r of recents) {
    if (r.date < since || r.type === 'missed' || r.type === 'declined') continue;
    const person = index.get(keyOf(r.number));
    if (!person || person.contact.starred) continue;
    const key = person.contact.id;
    const entry = score.get(key) ?? { person, number: r.number, total: 0, nearNow: 0 };
    entry.total++;
    const diff = Math.abs(minute(r.date) - nowMin);
    if (Math.min(diff, 1440 - diff) <= 90) entry.nearNow++;
    score.set(key, entry);
  }
  return [...score.values()]
    .filter((e) => e.total >= 2)
    .sort((a, b) => b.nearNow * 2 + b.total - (a.nearNow * 2 + a.total))
    .slice(0, limit)
    .map((e) => ({ ...e, why: e.nearNow >= 2 ? 'You call often at this time' : 'You call often' }));
}
