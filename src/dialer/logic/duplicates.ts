import type {ContactPerson} from './contacts';
import {numberKey} from './spam';

export interface DuplicateGroup {
  /** Stable id (the sorted contact ids), used to remember "not a duplicate". */
  key: string;
  reason: 'number' | 'name' | 'both';
  /** True when someone in the group shares a phone number. Same-name-only groups are only "maybe" (two people can be called Ravi). */
  likely: boolean;
  people: ContactPerson[];
}

/** Lower case, single spaces, letters and digits only ("Asha  Test." == "asha test"). */
export function nameKey(name: string): string {
  return name.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();
}

/** A name with no letters in it ("+91 90000 67890") is really just a number. */
export function hasRealName(name: string): boolean {
  return /\p{L}/u.test(name);
}

/**
 * People who look like the same person: they share a phone number, or the same full name (two or more characters).
 * Linked through either, so A~B by number and B~C by name end up in one group. Groups you dismissed are left out.
 */
export function findDuplicates(people: ContactPerson[], dismissed: ReadonlySet<string> = new Set()): DuplicateGroup[] {
  const parent = new Map<number, number>();
  const find = (x: number): number => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    parent.set(x, r);
    return r;
  };
  const union = (a: number, b: number) => parent.set(find(a), find(b));
  people.forEach(p => parent.set(p.contactId, p.contactId));

  const byNumber = new Map<string, number[]>();
  const byName = new Map<string, number[]>();
  const add = (m: Map<string, number[]>, k: string, id: number) => {
    const list = m.get(k);
    if (!list) m.set(k, [id]);
    // One person's rows come together, so only the last one can be the same person.
    else if (list[list.length - 1] !== id) list.push(id);
  };
  for (const p of people) {
    for (const n of p.numbers) {
      const k = numberKey(n);
      if (k.length >= 6) add(byNumber, k, p.contactId);
    }
    const nk = nameKey(p.name);
    if (hasRealName(p.name) && nk.length >= 2) add(byName, nk, p.contactId);
  }
  const sharedNumber = new Set<number>();
  const sharedName = new Set<number>();
  byNumber.forEach(ids => ids.length > 1 && ids.forEach(id => { union(ids[0], id); sharedNumber.add(id); }));
  byName.forEach(ids => ids.length > 1 && ids.forEach(id => { union(ids[0], id); sharedName.add(id); }));

  const groups = new Map<number, ContactPerson[]>();
  for (const p of people) {
    const r = find(p.contactId);
    const list = groups.get(r);
    if (list) list.push(p);
    else groups.set(r, [p]);
  }
  const out: DuplicateGroup[] = [];
  groups.forEach(list => {
    if (list.length < 2) return;
    const key = list.map(p => p.contactId).sort((a, b) => a - b).join('-');
    if (dismissed.has(key)) return;
    const n = list.some(p => sharedNumber.has(p.contactId));
    const m = list.some(p => sharedName.has(p.contactId));
    out.push({key, reason: n && m ? 'both' : n ? 'number' : 'name', likely: n, people: list});
  });
  return out.sort((a, b) => Number(b.likely) - Number(a.likely) || b.people.length - a.people.length || a.people[0].name.localeCompare(b.people[0].name));
}

/** Contacts saved with only a number as their name. */
export function unnamed(people: ContactPerson[]): ContactPerson[] {
  return people.filter(p => !hasRealName(p.name));
}
