import type { Contact, RecentCall } from '../modules/launcher-kit';
import { searchApps } from './searchApps';
import { formatWhen } from './widgets/people';

/** The people shown at once: one more letter finds the others. */
export const MOST_PEOPLE = 4;

const digits = (number: string) => number.replace(/\D/g, '');
/** The same number is written with and without the country's own. */
const tail = (number: string) => digits(number).slice(-10);

/** When each number was last spoken with (an unanswered call counts too). */
export function lastCalls(calls: RecentCall[]) {
  const at = new Map<string, number>();
  for (const { number, date } of calls) {
    const key = tail(number);
    if (key && date > (at.get(key) ?? 0)) at.set(key, date);
  }
  return at;
}

/**
 * The people whose name holds what was typed, as with the apps: names that start with it first. Among equals the one called
 * last. Three digits or more look for a number.
 */
export function searchPeople(people: Contact[], typed: string, called: Map<string, number>): Contact[] {
  const q = typed.trim();
  if (!q) return [];
  const newest = (a: Contact, b: Contact) => (called.get(tail(b.number)) ?? 0) - (called.get(tail(a.number)) ?? 0);
  const wanted = digits(q);
  if (/^[\d\s()+-]+$/.test(q)) return wanted.length < 3 ? [] : people.filter((p) => digits(p.number).includes(wanted)).sort(newest);
  return searchApps([...people].sort(newest).map((p) => ({ ...p, label: p.name })), q);
}

/** What stands under a name: when they last spoke, else the number. */
export function aboutPerson(person: Contact, called: Map<string, number>, now = Date.now()) {
  const at = called.get(tail(person.number));
  if (!at) return person.number;
  const when = formatWhen(at, now);
  return `Last call: ${/^\d/.test(when) && !when.includes('/') ? `today, ${when}` : when.toLowerCase()}`;
}
