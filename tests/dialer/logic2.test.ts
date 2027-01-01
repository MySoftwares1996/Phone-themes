import {CALL_INCOMING, CALL_MISSED, CALL_OUTGOING, CallEntry, bucketOf, groupCalls, toRows} from '../../src/dialer/logic/recents';
import {
  complete, displayNameOf, emptyForm, formatEventDate, hasContent, initialsOf, normalizeEventDate, toSaveJson, typeName,
} from '../../src/dialer/logic/contactForm';
import {numberKey} from '../../src/dialer/logic/spam';
import {listTime, relativeTime} from '../../src/dialer/logic/format';

const NOW = new Date(2026, 11, 23, 15, 30).getTime();
const call = (id: number, number: string, date: number, type = CALL_INCOMING): CallEntry => ({id, number, name: null, type, date, durationSec: 5});

describe('numberKey', () => {
  test('every way of writing one number gives the same key', () => {
    const k = numberKey('+91 80000 00072');
    expect(k).toBe('8000000072');
    expect(numberKey('080000 00072')).toBe(k);
    expect(numberKey('8000000072')).toBe(k);
    expect(numberKey('918000000072')).toBe(k);
  });
  test('short codes are kept as they are', () => {
    expect(numberKey('198')).toBe('198');
    expect(numberKey('')).toBe('');
  });
});

describe('time labels', () => {
  test('listTime: clock today, Yesterday, then a date', () => {
    expect(listTime(NOW - 60 * 60 * 1000, NOW)).toMatch(/\d/);
    expect(listTime(new Date(2026, 11, 22, 9, 0).getTime(), NOW)).toBe('Yesterday');
    expect(listTime(new Date(2026, 11, 10, 9, 0).getTime(), NOW)).toMatch(/10/);
  });
  test('relativeTime steps up from now to hours', () => {
    expect(relativeTime(NOW - 10 * 1000, NOW)).toBe('Just now');
    expect(relativeTime(NOW - 5 * 60 * 1000, NOW)).toBe('5 min ago');
    expect(relativeTime(NOW - 3 * 3600 * 1000, NOW)).toBe('3 h ago');
  });
  test('a time in the future never shows as negative', () => {
    expect(relativeTime(NOW + 5000, NOW)).toBe('Just now');
  });
});

describe('recents grouping', () => {
  test('private numbers are never merged', () => {
    const g = groupCalls([call(1, '', NOW), call(2, '', NOW - 1000), call(3, '-1', NOW - 2000)]);
    expect(g).toHaveLength(3);
  });
  test('only consecutive calls from one caller merge', () => {
    const g = groupCalls([call(1, '9876543210', NOW), call(2, '+91 98765 43210', NOW - 1), call(3, '1234567890', NOW - 2), call(4, '9876543210', NOW - 3)]);
    expect(g.map(x => x.count)).toEqual([2, 1, 1]);
    expect(g[0].ids).toEqual([1, 2]);
  });
  test('a missed call is never folded under one that was made or answered since', () => {
    const g = groupCalls([
      call(1, '9876543210', NOW, CALL_OUTGOING), call(2, '9876543210', NOW - 1, CALL_MISSED), call(3, '+91 98765 43210', NOW - 2, 5), call(4, '9876543210', NOW - 3),
    ]);
    expect(g.map(x => [x.latest.id, x.count])).toEqual([[1, 1], [2, 2], [4, 1]]);
  });
  test('headings appear once per day bucket, in order', () => {
    const day = 24 * 3600 * 1000;
    const rows = toRows(groupCalls([call(1, '111', NOW), call(2, '222', NOW - 20 * 3600 * 1000), call(3, '333', NOW - 5 * day)]), NOW);
    const headers = rows.filter(r => r.kind === 'header').map(r => (r as {bucket: string}).bucket);
    expect(headers[0]).toBe('today');
    expect(headers[headers.length - 1]).toBe('earlier');
    expect(new Set(headers).size).toBe(headers.length);
  });
  test('bucketOf draws the line at midnight', () => {
    expect(bucketOf(new Date(2026, 11, 23, 0, 0).getTime(), NOW)).toBe('today');
    expect(bucketOf(new Date(2026, 11, 22, 23, 59).getTime(), NOW)).toBe('yesterday');
    expect(bucketOf(new Date(2026, 11, 21, 23, 59).getTime(), NOW)).toBe('earlier');
  });
  test('empty list gives no rows', () => {
    expect(toRows([], NOW)).toEqual([]);
    expect(groupCalls([])).toEqual([]);
    expect([CALL_MISSED, CALL_OUTGOING]).toHaveLength(2);
  });
});

describe('contact form', () => {
  test('a new form with a number starts with one phone and no content check failure', () => {
    const f = emptyForm('+919000067890');
    expect(f.phones).toHaveLength(1);
    expect(hasContent(f)).toBe(true);
    expect(hasContent(emptyForm())).toBe(false);
  });
  test('complete fills every optional part', () => {
    const f = complete({...emptyForm(), nickname: null, org: null, note: null});
    expect(f.nickname).not.toBeNull();
    expect(f.org).not.toBeNull();
    expect(f.note).not.toBeNull();
  });
  test('display name order and suffix', () => {
    expect(displayNameOf({...emptyForm().name!, prefix: 'Dr', given: 'Vishnu', middle: 'K', family: 'Marri', suffix: 'Accounts'})).toBe('Dr Vishnu K Marri, Accounts');
    expect(displayNameOf(null)).toBe('');
    expect(displayNameOf({...emptyForm().name!, suffix: 'Jr'})).toBe('Jr');
  });
  test('initials work for any script and skip numbers', () => {
    expect(initialsOf('Asha Test')).toBe('AT');
    expect(initialsOf('madonna')).toBe('M');
    expect(initialsOf('Ravi Kumar (City Hospital)')).toBe('RK');
    expect(initialsOf('+91 80000 00072')).toBe('');
    expect(initialsOf('')).toBe('');
    expect(initialsOf('రామ్ రెడ్డి').length).toBeGreaterThan(0);
  });
  test('type names fall back sensibly', () => {
    expect(typeName('phones', 2, null)).toBe('Mobile');
    expect(typeName('phones', 0, ' Work 2 ')).toBe('Work 2');
    expect(typeName('phones', 0, '')).toBe('Custom');
    expect(typeName('phones', 999, null)).toBe('Phone');
    expect(typeName('emails', 999, null)).toBe('Other');
  });
  test('saving marks only what changed and lists removed rows', () => {
    const base = complete({...emptyForm(), contactId: 5, rawContactId: 9, phones: [{id: 1, value: '111', type: 2, label: null}, {id: 2, value: '222', type: 2, label: null}]});
    const edited = {...base, phones: [{id: 1, value: ' 111 ', type: 2, label: null}, {id: -1, value: '333', type: 2, label: null}, {id: -1, value: '   ', type: 2, label: null}]};
    const out = toSaveJson(base, edited) as {phones: {value: string; changed: boolean}[]; removed: number[]};
    expect(out.phones.map(p => p.value)).toEqual(['111', '333']);
    expect(out.phones[0].changed).toBe(false);
    expect(out.phones[1].changed).toBe(true);
    expect(out.removed).toEqual([2]);
  });
  test('event dates read and write both ways', () => {
    expect(formatEventDate('1990-05-21')).toBe('21 May 1990');
    expect(formatEventDate('--05-21')).toBe('21 May');
    expect(formatEventDate('not a date')).toBe('not a date');
    expect(formatEventDate('1990-13-40')).toBe('1990-13-40');
    expect(normalizeEventDate('21/05/1990')).toBe('1990-05-21');
    expect(normalizeEventDate('2026-5-1')).toBe('2026-05-01');
    expect(normalizeEventDate('21.05')).toBe('--05-21');
    expect(normalizeEventDate('31/13/2020')).toBeNull();
    expect(normalizeEventDate('hello')).toBeNull();
  });
});
