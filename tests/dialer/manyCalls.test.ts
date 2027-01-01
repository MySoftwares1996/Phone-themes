// The Phone app's Recents with many kinds of calls, made up at random: none is lost, none is hidden, each stands once under its own day.
import {bucketOf, groupCalls, isMissed, sameCaller, toRows, type CallEntry} from '../../src/dialer/logic/recents';
import {ContactIndex, type ContactEntry} from '../../src/dialer/logic/contacts';
import {isBlankNumber} from '../../src/dialer/logic/dial';

/** The same numbers each time, from a seed. */
function dice(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const TYPES = [1, 2, 3, 4, 5, 6, 7, 99];
/** One number as phones and people write it. */
const ways = (n: string) => [n, `+91${n}`, `0${n}`, `+91 ${n.slice(0, 5)} ${n.slice(5)}`, `91${n}`, `${n.slice(0, 3)}-${n.slice(3, 6)}-${n.slice(6)}`];
const ODD = ['', '-1', '-2', '-3', '198', '1800 425 0000', '*123#', '100', '+1 202 555 0143', 'sip:someone@example.com'];

function calls(seed: number, count: number, now: number): CallEntry[] {
  const roll = dice(seed);
  const people = Array.from({length: 40}, (_, i) => String(7000000000 + i * 12347));
  let date = now - roll() * 3_600_000;
  return Array.from({length: count}, (_, id) => {
    // Often the same one again, now and then days apart, or two in the same moment.
    date -= roll() < 0.1 ? 0 : roll() < 0.05 ? roll() * 3 * 86_400_000 : roll() * 5_400_000;
    const all = roll() < 0.12 ? ODD : ways(people[Math.floor(roll() * roll() * people.length)]);
    return {id: id + 1, number: all[Math.floor(roll() * all.length)], name: roll() < 0.3 ? 'Someone' : null, type: TYPES[Math.floor(roll() * TYPES.length)], date: Math.round(date), durationSec: Math.floor(roll() * 900)};
  });
}

const NOON = new Date(2027, 0, 1, 12, 0).getTime();
const NOWS = [NOON, new Date(2027, 0, 1, 0, 0, 1).getTime(), new Date(2027, 0, 1, 23, 59, 59).getTime(), new Date(2027, 2, 1, 9, 0).getTime()];

test.each(Array.from({length: 24}, (_, i) => i))('made-up call log %i', (seed) => {
  const now = NOWS[seed % NOWS.length];
  const list = calls(seed, 1000, now);
  const groups = groupCalls(list);
  // Every call is in exactly one row, in the same order.
  expect(groups.flatMap(g => g.ids)).toEqual(list.map(c => c.id));
  expect(groups.reduce((n, g) => n + g.count, 0)).toBe(list.length);
  const byId = new Map(list.map(c => [c.id, c]));
  for (const g of groups) {
    const all = g.ids.map(id => byId.get(id)!);
    expect(g.latest).toBe(all[0]);
    // Every missed call is seen as one: its row is a missed one's.
    expect(all.every(c => isMissed(c.type) === isMissed(g.latest.type))).toBe(true);
    expect(all.every(c => sameCaller(c, all[0]))).toBe(true);
    if (isBlankNumber(g.latest.number)) expect(g.count).toBe(1);
  }
  // Two rows in a row are never the same caller in the same way.
  groups.slice(1).forEach((g, i) => expect(sameCaller(groups[i].latest, g.latest) && isMissed(groups[i].latest.type) === isMissed(g.latest.type)).toBe(false));
  // The "Missed" list has all of them, and the same number as its badge.
  const missed = list.filter(c => isMissed(c.type));
  expect(groupCalls(missed).reduce((n, g) => n + g.count, 0)).toBe(missed.length);
  // Each day's heading once, above its own calls.
  const rows = toRows(groups, now);
  const heads = rows.flatMap(r => (r.kind === 'header' ? [r.bucket] : []));
  expect(new Set(heads).size).toBe(heads.length);
  let at: string | null = null;
  for (const r of rows) {
    if (r.kind === 'header') at = r.bucket;
    else expect(bucketOf(r.group.latest.date, now)).toBe(at);
  }
});

test('whoever is in the contacts is found, however the number is written', () => {
  const rows: ContactEntry[] = Array.from({length: 3000}, (_, i) => ({id: i, name: `Person ${i}`, number: ways(String(7000000000 + i * 12347))[i % 6], starred: false, contactId: i, photoUri: null}));
  const index = new ContactIndex(rows);
  for (let i = 0; i < rows.length; i += 37) for (const way of ways(String(7000000000 + i * 12347))) expect(index.find(way)?.name).toBe(`Person ${i}`);
  for (const odd of ODD) expect(index.find(odd)).toBeFalsy();
});
