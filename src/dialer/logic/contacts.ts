import {digitsOnly, sameNumber} from './dial';

export interface ContactEntry {
  id: number;
  name: string;
  number: string;
  starred: boolean;
  contactId: number;
  photoUri: string | null;
}

/** One address-book person, merged from all of their phone rows. */
export interface ContactPerson {
  contactId: number;
  name: string;
  numbers: string[];
  photoUri: string | null;
  starred: boolean;
}

// Plain letters, digits and spaces stand in the same order by their codes as by the phone's language rules, which are
// asked of Android one pair at a time: with a full address book that took seconds.
const PLAIN = /^[a-z0-9 ]*$/;

function byName<T extends {name: string}>(list: T[]): T[] {
  return list
    .map(item => {
      const key = item.name.toLowerCase();
      return {item, key, plain: PLAIN.test(key)};
    })
    .sort((a, b) => (a.key === b.key ? 0 : a.plain && b.plain ? (a.key < b.key ? -1 : 1) : a.key.localeCompare(b.key)))
    .map(x => x.item);
}

// Several screens ask for the same list: merged and sorted once (name sorting is slow on a phone).
const merged = new WeakMap<ContactEntry[], ContactPerson[]>();

export function toPeople(entries: ContactEntry[]): ContactPerson[] {
  const done = merged.get(entries);
  if (done) return done;
  const byId = new Map<number, ContactEntry[]>();
  for (const e of entries) {
    const list = byId.get(e.contactId);
    if (list) list.push(e);
    else byId.set(e.contactId, [e]);
  }
  const people: ContactPerson[] = [];
  byId.forEach((rows, contactId) => {
    const seen = new Set<string>();
    const numbers: string[] = [];
    for (const r of rows) {
      const key = r.number.replace(/\D/g, '');
      if (!seen.has(key)) {
        seen.add(key);
        numbers.push(r.number);
      }
    }
    people.push({
      contactId,
      name: rows[0].name,
      numbers,
      photoUri: rows.find(r => r.photoUri)?.photoUri ?? null,
      starred: rows.some(r => r.starred),
    });
  });
  const sorted = byName(people);
  merged.set(entries, sorted);
  return sorted;
}

/** Fast number -> contact lookup (bucketed by the last digits, confirmed with a fuzzy compare). */
export class ContactIndex {
  private buckets = new Map<string, ContactEntry[]>();

  constructor(contacts: ContactEntry[]) {
    for (const c of contacts) {
      const b = ContactIndex.bucket(c.number);
      if (!b) continue;
      const list = this.buckets.get(b);
      if (list) list.push(c);
      else this.buckets.set(b, [c]);
    }
  }

  private static bucket(n: string) {
    return digitsOnly(n).replace(/\D/g, '').slice(-7);
  }

  find(number: string): ContactEntry | null {
    const b = ContactIndex.bucket(number);
    if (!b) return null;
    return this.buckets.get(b)?.find(c => sameNumber(c.number, number)) ?? null;
  }
}
