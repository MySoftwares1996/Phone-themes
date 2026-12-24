import {cleanPasted, digitsOnly, formatNumber, isBlankNumber, matches, nameToT9, sameNumber} from '../../src/dialer/logic/dial';
import {elapsedSec, formatBytes, formatDuration, formatElapsed} from '../../src/dialer/logic/format';
import {
  CALL_INCOMING, CALL_MISSED, CallEntry, bucketOf, groupCalls, isMissed, sameCaller, toRows,
} from '../../src/dialer/logic/recents';
import {ContactEntry, ContactIndex, toPeople} from '../../src/dialer/logic/contacts';
import {isPromoNumber, spamReportUrl} from '../../src/dialer/logic/spam';
import {toCsv} from '../../src/dialer/logic/csv';

const call = (id: number, number: string, type = CALL_INCOMING, date = 0): CallEntry =>
  ({id, number, name: null, type, date, durationSec: 0});

describe('dial', () => {
  test('T9', () => {
    expect(nameToT9('Ann Lee')).toBe('266533');
    expect(nameToT9('A1')).toBe('21');
  });
  test('matches by number or T9 name', () => {
    expect(matches('2665', 'Ann Lee', '123')).toBe(true);
    expect(matches('987', 'Bob', '+91 98765 43210')).toBe(true);
    expect(matches('', 'Bob', '123')).toBe(false);
  });
  test('digitsOnly / blank', () => {
    expect(digitsOnly('+91 (987) 65-4')).toBe('+919876 54'.replace(' ', ''));
    expect(isBlankNumber('')).toBe(true);
    expect(isBlankNumber('-1')).toBe(false);
    expect(isBlankNumber(null)).toBe(true);
  });
  test('sameNumber across formats', () => {
    expect(sameNumber('+91 98765 43210', '098765 43210')).toBe(true);
    expect(sameNumber('9876543210', '9876543211')).toBe(false);
    expect(sameNumber('', '')).toBe(false);
    expect(sameNumber('123', '123')).toBe(true);
    expect(sameNumber('123', '124')).toBe(false);
  });
  test('formatNumber', () => {
    expect(formatNumber('+919876543210')).toBe('+91 98765 43210');
    expect(formatNumber('9876543210')).toBe('98765 43210');
    expect(formatNumber('+15551234567')).toBe('+1 (555) 123-4567');
    expect(formatNumber('112')).toBe('112');
  });
  test('cleanPasted', () => {
    expect(cleanPasted(' +91 (98) abc 7#*')).toBe('+91987#*');
  });
});

describe('format', () => {
  test('elapsed', () => {
    expect(formatElapsed(11)).toBe('0:11');
    expect(formatElapsed(3725)).toBe('1:02:05');
  });
  test('call timer counts seconds from the connect time in ms', () => {
    const connected = 1_700_000_000_000;
    expect(elapsedSec(connected, connected + 9_051)).toBe(9);
    expect(formatElapsed(elapsedSec(connected, connected + 33_494))).toBe('0:33');
    expect(formatElapsed(elapsedSec(connected, connected + 3_725_000))).toBe('1:02:05');
    expect(elapsedSec(connected, connected - 500)).toBe(0);
    expect(formatElapsed(-5)).toBe('0:00');
  });
  test('duration', () => {
    expect(formatDuration(0)).toBe('Not connected');
    expect(formatDuration(42)).toBe('42s');
    expect(formatDuration(185)).toBe('3m 05s');
    expect(formatDuration(3720)).toBe('1h 02m');
  });
  test('bytes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1572864)).toBe('1.5 MB');
  });
});

describe('recents', () => {
  test('groups consecutive same callers, never private numbers', () => {
    const list = [call(1, '9876543210'), call(2, '+919876543210'), call(3, ''), call(4, ''), call(5, '5551234')];
    const g = groupCalls(list);
    expect(g.map(x => x.count)).toEqual([2, 1, 1, 1]);
    expect(sameCaller(list[2], list[3])).toBe(false);
  });
  test('missed', () => {
    expect(isMissed(CALL_MISSED)).toBe(true);
    expect(isMissed(CALL_INCOMING)).toBe(false);
  });
  test('day buckets', () => {
    const now = new Date(2025, 2, 10, 15).getTime();
    expect(bucketOf(new Date(2025, 2, 10, 1).getTime(), now)).toBe('today');
    expect(bucketOf(new Date(2025, 2, 9, 23).getTime(), now)).toBe('yesterday');
    expect(bucketOf(new Date(2025, 2, 8, 23).getTime(), now)).toBe('earlier');
    const marchFirst = new Date(2025, 2, 1, 9).getTime();
    expect(bucketOf(new Date(2025, 1, 28, 20).getTime(), marchFirst)).toBe('yesterday');
  });
  test('rows have one header per day bucket', () => {
    const now = new Date(2025, 2, 10, 15).getTime();
    const rows = toRows(
      groupCalls([call(1, '111', 1, now - 1000), call(2, '222', 1, now - 2000), call(3, '333', 1, now - 3 * 86400000)]),
      now,
    );
    expect(rows.map(r => (r.kind === 'header' ? r.bucket : 'g'))).toEqual(['today', 'g', 'g', 'earlier', 'g']);
  });
});

describe('contacts', () => {
  const e = (id: number, contactId: number, name: string, number: string, starred = false): ContactEntry =>
    ({id, contactId, name, number, starred, photoUri: null});
  test('toPeople merges numbers, sorts by name, dedupes digits', () => {
    const people = toPeople([
      e(1, 2, 'Zed', '111'), e(2, 1, 'amy', '555 0100'), e(3, 1, 'amy', '5550100'), e(4, 1, 'amy', '5550199', true),
    ]);
    expect(people.map(p => p.name)).toEqual(['amy', 'Zed']);
    expect(people[0].numbers).toEqual(['555 0100', '5550199']);
    expect(people[0].starred).toBe(true);
  });
  test('index finds across formats', () => {
    const idx = new ContactIndex([e(1, 1, 'Meena', '+91 98765 43210')]);
    expect(idx.find('09876543210')?.name).toBe('Meena');
    expect(idx.find('9999999999')).toBeNull();
    expect(idx.find('')).toBeNull();
  });
});

describe('csv', () => {
  test('quotes, formula guard, types', () => {
    const csv = toCsv(
      [{...call(1, '+911234', 1, new Date(2025, 0, 2, 3, 4, 5).getTime()), durationSec: 42}, call(2, '=SUM(A1)', CALL_MISSED)],
      c => (c.id === 1 ? 'Doe, John' : null),
    ).split('\n');
    expect(csv[0]).toBe('Number,Name,Type,Date,Duration (seconds)');
    expect(csv[1]).toBe('+911234,"Doe, John",Incoming,2025-01-02 03:04:05,42');
    expect(csv[2].startsWith("'=SUM(A1),,Missed,")).toBe(true);
  });
});


describe('spam', () => {
  test('140 series is promotional', () => {
    for (const n of ['1409876543', '+911409876543', '01409876543', '+91 140-987-6543']) expect(isPromoNumber(n)).toBe(true);
  });
  test('normal numbers are not', () => {
    for (const n of ['9876543210', '+919876543210', '1600123456', '08012345678', '100', '', null]) expect(isPromoNumber(n)).toBe(false);
  });
  test('report link carries the number only in the pre-filled page', () => {
    const u = spamReportUrl('+91 98765 43210');
    expect(u.startsWith('https://github.com/MySoftwares1996/Dialer/issues/new?')).toBe(true);
    expect(decodeURIComponent(u)).toContain('+91 98765 43210');
  });
});
