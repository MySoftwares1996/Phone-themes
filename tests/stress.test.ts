import { groupApps } from '../src/appGroups';
import { searchApps } from '../src/searchApps';
import { decorate, filterHistory, groupByApp, historyStats, readCcSettings, statistics, type HistoryItem } from '../src/controlcenter/logic';
import { findDuplicates } from '../src/dialer/logic/duplicates';
import { toPeople, ContactIndex } from '../src/dialer/logic/contacts';
import { groupCalls, toRows } from '../src/dialer/logic/recents';
import { toCsv } from '../src/dialer/logic/csv';
import { normalizeEventDate, initialsOf } from '../src/dialer/logic/contactForm';
import { describeNumber } from '../src/dialer/logic/number';
import { recentlyAdded } from '../src/recentlyAdded';
import { normalizeLock } from '../src/lockscreen/config';
import { readBackup } from '../src/support/backup';
import { parseBackup } from '../src/dialer/logic/backup';

const mockStore = new Map<string, string>();
jest.mock('../modules/launcher-kit', () => ({
  LauncherKit: { getSetting: (k: string) => mockStore.get(k) ?? '', setSetting: (k: string, v: string) => mockStore.set(k, v) },
}));

const LAKH = 100_000;
const NOW = new Date('2026-12-27T12:00:00').getTime();
const timed = <T>(what: string, run: () => T): T => {
  const start = performance.now();
  const out = run();
  process.stdout.write(`${what}: ${Math.round(performance.now() - start)} ms\n`);
  return out;
};

const history: HistoryItem[] = Array.from({ length: LAKH * 2 }, (_, i) => ({
  id: i, packageName: i % 3 ? 'p.one' : `p.${i % 50}`, appName: 'App', title: `Title ${i}`, text: 'Some words', category: 'other', kind: '',
  postedAt: NOW - i * 1000, viewed: i % 2 === 0, pinned: false, important: i % 9 === 0, archived: i % 11 === 0,
}));

test('a lakh and more of saved notifications', () => {
  const shown = timed('decorate', () => decorate(history, {}));
  expect(timed('group by app', () => groupByApp(shown)).reduce((s, g) => s + g.items.length, 0)).toBe(history.length);
  expect(timed('statistics', () => statistics(shown, NOW)).month).toBe(history.length);
  timed('counts', () => historyStats(shown, NOW));
  expect(timed('search', () => filterHistory(shown, { view: 'all', category: '', today: false, query: 'title 99999' }, NOW)).length).toBeGreaterThan(0);
});

test('a lakh of calls and contacts', () => {
  const entries = Array.from({ length: LAKH }, (_, i) => ({ id: i, contactId: i % 60_000, name: `Person ${i % 500}`, number: `+91 9${String(i % 70_000).padStart(9, '0')}`, starred: false, photoUri: null }));
  const people = timed('merge contacts', () => toPeople(entries));
  expect(people.length).toBe(60_000);
  timed('duplicates', () => findDuplicates(people));
  const index = timed('number index', () => new ContactIndex(entries));
  expect(index.find('09000000042')).not.toBeNull();
  const calls = Array.from({ length: LAKH }, (_, i) => ({ id: i, number: i % 7 ? entries[i % 300].number : '', name: null, type: 1 + (i % 6), date: NOW - i * 60_000, durationSec: i % 4000 }));
  const rows = timed('recents', () => toRows(groupCalls(calls), NOW));
  expect(rows.length).toBeGreaterThan(0);
  expect(timed('csv', () => toCsv(calls, () => 'Ravi')).split('\n').length).toBe(LAKH + 2);
});

test('a great many apps', () => {
  const apps = Array.from({ length: LAKH / 5 }, (_, i) => ({ packageName: `com.x${i}.bank`, label: i % 2 ? `Bank ${i}` : `Thing ${i}` }));
  const groups = timed('group apps', () => groupApps(apps as never));
  expect(groups.reduce((s, g) => s + g.apps.length, 0)).toBe(apps.length);
  timed('search apps', () => searchApps(apps, 'bank 1'));
  recentlyAdded(apps as never, NOW);
  expect(timed('recently added', () => recentlyAdded([...apps, { packageName: 'new.one', label: 'New' }] as never, NOW))).toEqual(['new.one']);
});

test('junk in the saved settings and typed fields never throws', () => {
  const junk = ['', 'null', '[]', '{}', '[null]', '{"data":null}', '"x"', '9'.repeat(5000), '💥', '(((', '--', '+', '31/02/2026', 'a'.repeat(100_000)];
  for (const text of junk) {
    let value: unknown = text;
    try {
      value = JSON.parse(text);
    } catch {}
    expect(() => {
      normalizeLock(value);
      readCcSettings(value);
      readBackup(text);
      parseBackup(text);
      describeNumber(text);
      initialsOf(text);
      normalizeEventDate(text);
    }).not.toThrow();
  }
});

test('days that no month has are refused, and a name cannot become a spreadsheet formula', () => {
  expect(normalizeEventDate('31/02/2026')).toBeNull();
  expect(normalizeEventDate('29/02/2027')).toBeNull();
  expect(normalizeEventDate('29/02/2028')).toBe('2028-02-29');
  expect(normalizeEventDate('29/02')).toBe('--02-29');
  expect(normalizeEventDate('31/04')).toBeNull();
  const call = { id: 1, number: '+919000000000', name: null, type: 1, date: NOW, durationSec: 1 };
  expect(toCsv([call], () => '-2+3').split('\n')[1]).toContain("'-2+3");
  expect(toCsv([call], () => null).split('\n')[1].startsWith('+919000000000,')).toBe(true);
});
