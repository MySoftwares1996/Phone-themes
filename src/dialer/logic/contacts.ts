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
  people.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
  merged.set(entries, people);
  return people;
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
