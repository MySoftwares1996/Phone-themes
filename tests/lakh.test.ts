// A lakh of everything, made to look like a real Indian phone's: contacts saved four different ways, two years of calls,
// messages from banks and shops, apps, home screens moved about. Each answer is worked out a second, plainer way and
// must be the same. The times are generous: they catch work that grows much faster than the list.
import type { AppNotification } from '../modules/launcher-kit';
import { groupApps, GROUP_NAMES } from '../src/appGroups';
import { categoryOf, decorate, filterHistory, groupByApp, historyStats, nextRing, reminderSave, reminderShown, startOfDay, statistics, VIEWS, type HistoryItem, type Reminder } from '../src/controlcenter/logic';
import { isLeftover } from '../src/controlcenter/leftovers';
import { ContactIndex, toPeople, type ContactEntry } from '../src/dialer/logic/contacts';
import { toCsv } from '../src/dialer/logic/csv';
import { formatNumber, isBlankNumber, sameNumber } from '../src/dialer/logic/dial';
import { findDuplicates } from '../src/dialer/logic/duplicates';
import { inWindow, nextOccurrence, stepTime, timeLabel } from '../src/dialer/logic/focus';
import { groupCalls, isMissed, toRows as toCallRows, type CallEntry } from '../src/dialer/logic/recents';
import { recordedCalls } from '../src/dialer/logic/recordings';
import { numberKey } from '../src/dialer/logic/spam';
import { withoutHeaders } from '../src/hooks/groupHeaders';
import { searchApps } from '../src/searchApps';
import { answer } from '../src/sums';
import { applyBackup, makeBackup, readBackup } from '../src/support/backup';
import { addIcon, closeEmptyPages, MAX_PAGES, movePage, onPage, pageCount, pageOf, placeWidget, removeIcon, toRows, unitFor, WIDGET_INFO, WIDGET_TYPES, type PlacedWidget } from '../src/widgets/widgetLayout';

const mockStore = new Map<string, string>();
jest.mock('../modules/launcher-kit', () => ({
  LauncherKit: { getSetting: (k: string) => mockStore.get(k) ?? '', setSetting: (k: string, v: string) => void mockStore.set(k, v) },
}));

const LAKH = 100_000;
const DAY = 86_400_000;
const NOW = new Date('2026-12-28T10:30:00').getTime();

/** The same "chance" at every run, so that a failure can be looked at again. */
function chance(seed: number) {
  let a = seed;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, below: (n: number) => Math.floor(next() * n), of: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)] };
}
const quick = <T>(ms: number, run: () => T): T => {
  const start = performance.now();
  const out = run();
  expect(performance.now() - start).toBeLessThan(ms);
  return out;
};

const FIRST = ['Ravi', 'Lakshmi', 'Suresh', 'Anjali', 'Venkat', 'Priya', 'Kiran', 'Sai', 'Naveen', 'Divya', 'Ramesh', 'Swathi', 'రవి', 'लक्ष्मी', 'Élodie', "D'Souza", 'Md. Irfan', 'amma', 'Bujji-2', '9 Star Gas'];
const LAST = ['Kumar', 'Reddy', 'Rao', 'Sharma', 'Naidu', 'Babu', 'Chowdary', 'Office', 'Guntur', 'Electrician', '', 'Garu', 'Jio', 'VJA'];
/** One number as different people and apps write it. */
const written = (digits: string, way: number) => [`+91 ${digits.slice(0, 5)} ${digits.slice(5)}`, `0${digits}`, digits, `+91${digits}`, `0091${digits}`, `${digits.slice(0, 3)}-${digits.slice(3)}`][way % 6];

const r = chance(20261228);
const mobiles = Array.from({ length: 60_000 }, (_, i) => String(6_000_000_000 + ((i * 7919) % 4_000_000_000)));
const contacts: ContactEntry[] = Array.from({ length: LAKH }, (_, i) => {
  const contactId = i % 70_000;
  return {
    id: i, contactId, name: `${FIRST[contactId % FIRST.length]} ${LAST[(contactId * 7) % LAST.length]} ${contactId % 900 === 0 ? '' : contactId}`.trim(),
    number: written(mobiles[(contactId * 3 + Math.floor(i / 70_000)) % mobiles.length], i), starred: contactId % 400 === 0, photoUri: i % 50 ? null : `content://p/${contactId}`,
  };
});
const calls: CallEntry[] = Array.from({ length: LAKH }, (_, i) => ({
  id: LAKH - i,
  // A few people are called most; some calls hide their number.
  number: r.next() < 0.02 ? '' : written(mobiles[r.next() < 0.6 ? r.below(40) : r.below(mobiles.length)], r.below(6)),
  name: null, type: 1 + r.below(6), date: NOW - i * 630_000, durationSec: r.next() < 0.3 ? 0 : r.below(4000),
}));

test('contacts: one person each, in order, found by any way of writing the number', () => {
  const people = quick(8000, () => toPeople(contacts));
  expect(people).toHaveLength(70_000);
  const plain = new Map<number, Set<string>>();
  for (const c of contacts) plain.set(c.contactId, (plain.get(c.contactId) ?? new Set()).add(c.number.replace(/\D/g, '')));
  for (const p of people) expect(p.numbers.length === plain.get(p.contactId)!.size).toBe(true);
  // In the phone's own order of names, ordinary letters or not.
  for (let i = 1; i < people.length; i++) {
    const [a, b] = [people[i - 1].name.toLowerCase(), people[i].name.toLowerCase()];
    if (a.localeCompare(b) > 0) throw new Error(`${a} before ${b}`);
  }
  const index = quick(3000, () => new ContactIndex(contacts));
  for (let i = 0; i < LAKH; i += 3) {
    const found = index.find(written(contacts[i].number.replace(/\D/g, '').slice(-10), i + 2));
    if (!found || !sameNumber(found.number, contacts[i].number)) throw new Error(`not found: ${contacts[i].number}`);
  }
  expect(index.find('100')).toBeNull();
});

test('duplicates: everybody who shares a number, and nobody twice', () => {
  const people = toPeople(contacts);
  const groups = quick(5000, () => findDuplicates(people));
  const seen = new Set<number>();
  for (const g of groups) for (const p of g.people) {
    if (seen.has(p.contactId)) throw new Error('in two groups');
    seen.add(p.contactId);
  }
  const owners = new Map<string, Set<number>>();
  for (const p of people) for (const n of p.numbers) owners.set(numberKey(n), (owners.get(numberKey(n)) ?? new Set()).add(p.contactId));
  const groupOf = new Map(groups.flatMap((g) => g.people.map((p) => [p.contactId, g] as const)));
  for (const ids of owners.values()) if (ids.size > 1) expect(new Set([...ids].map((id) => groupOf.get(id))).size === 1 && groupOf.has([...ids][0])).toBe(true);
  // A group left alone once is not offered again.
  expect(findDuplicates(people, new Set([groups[0].key]))).toHaveLength(groups.length - 1);
});

test('calls: every one of them in the list once, under the right day, and in the spreadsheet', () => {
  const groups = quick(3000, () => groupCalls(calls));
  expect(groups.flatMap((g) => g.ids)).toEqual(calls.map((c) => c.id));
  for (let i = 1; i < groups.length; i++) {
    const [a, b] = [groups[i - 1].latest, groups[i].latest];
    // A missed call keeps a row of its own beside one that was made or answered.
    if (!isBlankNumber(a.number) && sameNumber(a.number, b.number) && isMissed(a.type) === isMissed(b.type)) throw new Error('two rows for calls in a row');
  }
  const rows = quick(2000, () => toCallRows(groups, NOW));
  expect(rows.filter((x) => x.kind === 'header').map((x) => x.kind === 'header' && x.bucket)).toEqual(['today', 'yesterday', 'earlier']);
  const csv = quick(4000, () => toCsv(calls, (c) => (c.id % 9 ? null : '=SUM(1,2) "x"'))).split('\n');
  expect(csv).toHaveLength(LAKH + 2);
  expect(csv.some((line) => /(^|,)=/.test(line))).toBe(false);
});

test('recorded calls: the same answer as asking about every file for every call', () => {
  const files = Array.from({ length: 3000 }, (_, i) => `Call_20260${1 + (i % 9)}11_1010${10 + (i % 50)}_${i % 5 ? written(mobiles[i % 700], i).replace(/[^\d+]/g, '') : `Ravi${i}`}.m4a`);
  const has = recordedCalls(files);
  quick(1500, () => calls.forEach((c) => has(c.number, 'Ravi 25')));
  const labels = files.map((f) => f.slice(21, -4));
  for (const c of calls.slice(0, 1500)) expect(has(c.number)).toBe(labels.some((l) => l.replace(/\D/g, '').length >= 7 && sameNumber(l, c.number)));
  expect([has('1', 'Ravi 25'), has('1', 'Ravi 26'), has('', null)]).toEqual([true, false, false]);
});

const APPS = [
  ['com.whatsapp', 'WhatsApp', 'personal', 'Photo', 'Good morning 🌞 lunch at 1?'], ['com.sbi.lotusintouch', 'YONO SBI', 'banking', 'SBI', 'A/c X1234 debited by Rs.500.00 on 27Dec'],
  ['com.google.android.apps.messaging', 'Messages', 'banking', 'VM-HDFCBK', '482913 is your OTP. Do not share it. Fraud alert'], ['com.phonepe.app', 'PhonePe', 'payments', 'Paid', '₹250 paid to Ravi Kirana'],
  ['in.amazon.mShop.android.shopping', 'Amazon', 'shopping', 'Arriving today', 'Your parcel is out for delivery'], ['com.instagram.android', 'Instagram', 'social', 'anjali', 'liked your reel'],
  ['com.google.android.youtube', 'YouTube', 'other', 'New video', 'T20 highlights'], ['com.google.android.dialer', 'Phone', 'other', 'Missed call', 'Amma'],
] as const;
const history: HistoryItem[] = Array.from({ length: LAKH }, (_, i) => {
  const [packageName, appName, category, title, text] = r.of(APPS);
  return {
    id: i + 1, packageName, appName, title: `${title} ${i}`, text, category, kind: text.includes('OTP') ? 'otp' : title === 'Missed call' ? 'missed_call' : '',
    postedAt: NOW - Math.floor(r.next() * 45 * DAY), viewed: r.next() < 0.7, pinned: r.next() < 0.02, important: r.next() < 0.05, archived: r.next() < 0.1,
  };
}).sort((a, b) => b.postedAt - a.postedAt);

test('notification history: lists, counts and search', () => {
  const all = quick(3000, () => decorate(history, { 5: { category: 'office', priority: 'high' } }));
  expect(all.find((n) => n.id === 5)).toMatchObject({ category: 'office', priority: 'high', important: true });
  // A code to type in is a code, even when the bank warns of fraud in the same message.
  for (const n of history) if (n.kind === 'otp' && categoryOf(n) !== 'otp') throw new Error('a code went missing');
  for (const view of VIEWS) {
    const found = quick(2000, () => filterHistory(all, { view, category: 'otp', today: false, query: ' FRAUD ' }, NOW));
    const plain = all.filter((n) => n.category === 'otp' && (view === 'archived' ? n.archived : view === 'pinned' ? n.pinned : !n.archived && (view === 'all' || (view === 'unread' ? !n.viewed : n.important))));
    expect(found.map((n) => n.id)).toEqual(plain.map((n) => n.id));
  }
  const today = startOfDay(NOW);
  expect(historyStats(all, NOW).today).toBe(all.filter((n) => !n.archived && n.postedAt >= today).length);
  const s = quick(5000, () => statistics(all, NOW));
  expect(s.byDay.reduce((t, d) => t + d.count, 0)).toBe(s.week);
  expect(s.byCategory.reduce((t, [, n]) => t + n, 0)).toBe(s.month);
  expect(s.today).toBe(all.filter((n) => n.postedAt >= today).length);
  const groups = quick(2000, () => groupByApp(all));
  expect(groups.reduce((t, g) => t + g.items.length, 0)).toBe(LAKH);
  for (let i = 1; i < groups.length; i++) expect(groups[i - 1].items[0].postedAt).toBeGreaterThanOrEqual(groups[i].items[0].postedAt);
});

test('Notification Center: group headers and what is left behind after Clear', () => {
  const items = Array.from({ length: LAKH }, (_, i) => {
    const packageName = `app.${r.below(300)}`;
    const empty = r.next() < 0.1;
    return { key: `0|${packageName}|${empty && r.next() < 0.5 ? 2147483647 : i}|x`, packageName, appName: packageName, title: empty ? packageName : `T${i}`, text: empty ? 'Tap to open' : 'words', postTime: NOW - r.below(DAY), clearable: true };
  }) as unknown as AppNotification[];
  const kept = new Set(quick(4000, () => withoutHeaders(items)));
  const real = items.filter((n) => n.text !== 'Tap to open');
  expect(real.every((n) => kept.has(n))).toBe(true);
  for (const n of items.filter((x) => x.text === 'Tap to open').slice(0, 300)) {
    const own = real.filter((o) => o.packageName === n.packageName);
    expect(kept.has(n)).toBe(!own.some((o) => n.key.includes('|2147483647|') || Math.abs(o.postTime - n.postTime) <= 10_000));
  }
  const sweeps = [{ at: NOW, packages: new Set(items.slice(0, 5000).map((n) => n.packageName)), seen: new Set(items.slice(0, 50_000).map((n) => n.key)) }];
  const left = quick(1000, () => items.filter((n) => isLeftover(n, sweeps)));
  expect(left.every((n) => !sweeps[0].seen.has(n.key))).toBe(true);
});

test('reminders: always in the future, on the right day, and unmoved by a change of words', () => {
  for (let i = 0; i < LAKH / 2; i++) {
    const startAt = NOW - r.below(800) * DAY - r.below(DAY);
    const repeat = r.of(['daily', 'weekly', 'monthly'] as const);
    const next = nextRing(startAt, repeat, NOW);
    const [a, b] = [new Date(startAt), new Date(next)];
    if (next <= NOW || next > NOW + 32 * DAY) throw new Error(`${repeat} ${a} rings ${b}`);
    if (a.getHours() !== b.getHours() || a.getMinutes() !== b.getMinutes()) throw new Error('another time of day');
    if (repeat === 'weekly' && a.getDay() !== b.getDay()) throw new Error('another weekday');
    if (repeat === 'monthly' && b.getDate() !== Math.min(a.getDate(), new Date(b.getFullYear(), b.getMonth() + 1, 0).getDate())) throw new Error('another date');
    const saved: Reminder = { id: 1, title: 'x', note: '', priority: 'normal', startAt, repeat, dueAt: next, done: false };
    const opened = reminderShown(saved, NOW);
    const again = reminderSave(saved, opened, opened, repeat, NOW);
    if (again.startAt !== startAt || again.dueAt !== next) throw new Error('moved by opening it');
  }
});

test('Focus times and written numbers', () => {
  for (let i = 0; i < LAKH; i++) {
    const [from, to, now] = [r.below(48) * 30, r.below(48) * 30, r.below(1440)];
    const passed = (now - from + 1440) % 1440;
    if (inWindow(from, to, now) !== (from !== to && passed < (to - from + 1440) % 1440)) throw new Error(`${from} ${to} ${now}`);
    const at = nextOccurrence(from, NOW + i * 60_000);
    if (at <= NOW + i * 60_000 || at > NOW + i * 60_000 + DAY) throw new Error('not the next one');
    if (!/^\d{1,2}:\d\d [ap]m$/.test(timeLabel(stepTime(from, r.of([-30, 30]))))) throw new Error('not a time');
    const n = written(mobiles[i % mobiles.length], i);
    if (!sameNumber(formatNumber(n), n) || numberKey(formatNumber(n)) !== mobiles[i % mobiles.length]) throw new Error(`changed: ${n}`);
  }
});

test('apps: each in one group, and search puts the closest names first', () => {
  const words = ['Bank', 'Pay', 'Photos', 'Ludo', 'News', 'Music', 'Mart', 'Rail', 'Notes', 'Fit', 'Browser', 'Themes', 'Kirana', 'Pooja'];
  const apps = Array.from({ length: 20_000 }, (_, i) => ({ packageName: `com.dev${i}.x${i}`, label: `${r.of(words)} ${r.of(words)} ${i}` }));
  const moves = Object.fromEntries(apps.slice(0, 500).map((a, i) => [a.packageName, i % 3 ? 'Mine' : 'Games']));
  const groups = quick(3000, () => groupApps(apps, moves, ['Mine']));
  expect(groups.flatMap((g) => g.apps).length).toBe(new Set(groups.flatMap((g) => g.apps)).size);
  expect(groups.flatMap((g) => g.apps)).toHaveLength(apps.length);
  expect(groups.every((g) => [...GROUP_NAMES, 'Mine'].includes(g.name))).toBe(true);
  expect(groups.find((g) => g.name === 'Mine')!.apps).toHaveLength(333);
  for (const q of ['b', 'pa', 'music', 'kirana 1', '19999', 'zz']) {
    const found = quick(500, () => searchApps(apps, q));
    expect(found).toHaveLength(apps.filter((a) => a.label.toLowerCase().includes(q)).length);
    const starts = found.map((a) => a.label.toLowerCase().startsWith(q));
    expect(starts.lastIndexOf(true)).toBe(starts.filter(Boolean).length - 1);
  }
});

test('home screens: a lakh of moves, and never a widget lost, doubled or on a screen that is not there', () => {
  const types = WIDGET_TYPES;
  let list: PlacedWidget[] = Array.from({ length: 14 }, (_, i) => ({ id: `w${i}`, type: types[i % types.length], size: WIDGET_INFO[types[i % types.length]].sizes[0], page: i % 3 }));
  const icons = new Set<string>();
  const fits = (screen: PlacedWidget[]) => unitFor(toRows(screen), 372, 620) >= 84;
  for (let i = 0; i < LAKH; i++) {
    const before = list.filter((w) => w.type !== 'shortcuts').map((w) => w.id).sort().join();
    const what = r.below(5);
    if (what < 2) list = placeWidget(list, r.of(list).id, r.below(Math.min(MAX_PAGES, pageCount(list) + 1)), r.below(8));
    else if (what === 2) list = movePage(list, r.below(MAX_PAGES), r.below(MAX_PAGES));
    else if (what === 3) {
      const added = addIcon(list, `app${r.below(40)}`, fits);
      if (added) list = added.list.map((w, n) => (w.type === 'shortcuts' && !list.some((x) => x.id === w.id) ? { ...w, id: `s${i}-${n}` } : w));
    } else {
      const row = list.find((w) => w.type === 'shortcuts');
      if (row) list = removeIcon(list, row.id, r.of(row.apps!));
    }
    list = closeEmptyPages(list);
    if (list.filter((w) => w.type !== 'shortcuts').map((w) => w.id).sort().join() !== before) throw new Error(`move ${i} lost or doubled a widget`);
    const pages = new Set(list.map(pageOf));
    if (pages.size !== pageCount(list) || pages.size > MAX_PAGES + 1) throw new Error(`an empty or extra screen after ${i}`);
    icons.clear();
    for (const w of list) for (const p of w.apps ?? []) {
      if (icons.has(p)) throw new Error(`${p} is there twice`);
      icons.add(p);
    }
    if (i % 1000 === 0) for (const p of pages) expect(toRows(onPage(list, p)).flatMap((x) => (x.kind === 'pair' ? x.items : [x.item]))).toEqual(onPage(list, p));
  }
});

test('sums typed into Search', () => {
  for (let i = 0; i < LAKH / 2; i++) {
    const [a, b, c] = [r.below(9999), 1 + r.below(500), r.below(100)];
    const [x, y] = [r.of(['+', '-', '*']), r.of(['+', '-', '/'])];
    const sum = y === '/' ? `${a}${x}${c}${y}${b}` : `(${a}${x}${b})${y}${c}`;
    const plain = y === '/' ? (x === '+' ? a + c / b : x === '-' ? a - c / b : (a * c) / b) : (x === '+' ? a + b : x === '-' ? a - b : a * b) + (y === '+' ? c : -c);
    const got = answer(sum);
    if (got === null || Math.abs(got - plain) > 1e-6) throw new Error(`${sum} = ${plain}, not ${got}`);
  }
});

test('save and restore: ten thousand notes and years of weights come back as they were', () => {
  mockStore.clear();
  const widgets = Array.from({ length: 10_000 }, (_, i) => ({ id: `w${i}`, type: 'notes', size: 'small', page: i % 5 }));
  mockStore.set('homeWidgets', JSON.stringify(widgets));
  widgets.forEach((w, i) => mockStore.set(`note:${w.id}`, JSON.stringify(`[ ] పాలు ${i}\n"quoted" \\ 🥛`)));
  mockStore.set('weightLog', JSON.stringify(Array.from({ length: LAKH }, (_, i) => ({ day: `2026-${i}`, kg: 70 }))));
  const text = quick(4000, () => JSON.stringify(makeBackup(new Date(NOW))));
  const was = new Map(mockStore);
  mockStore.clear();
  const file = quick(4000, () => readBackup(text));
  quick(6000, () => applyBackup(file!));
  for (const [key, value] of was) if (mockStore.get(key) !== value) throw new Error(`${key} came back changed`);
});
