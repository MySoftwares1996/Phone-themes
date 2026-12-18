import { alphaRows, arrangeLibrary, letterOf, updateSeen, ADDED_DAYS } from '../src/appLibrary';
import type { GroupSection } from '../src/appGroups';

const app = (packageName: string, label = packageName) => ({ packageName, label });
const group = (id: string): GroupSection['group'] => ({ id, name: id, icon: 'apps', color: '#000000' });

describe('App Library order', () => {
  const a = app('a', 'Alpha');
  const b = app('b', 'Beta');
  const c = app('c', 'Gamma');
  const d = app('d', 'Delta');
  const sections: GroupSection[] = [
    { group: group('social'), apps: [a, b] },
    { group: group('work'), apps: [c] },
    { group: group('other'), apps: [d] },
  ];

  it('starts with Suggestions and Recently added, then the most used group first, Other last', () => {
    const lib = arrangeLibrary(sections, [a, b, c, d], ['c', 'b'], ['d']);
    expect(lib.map((s) => s.group.id)).toEqual(['suggestions', 'added', 'work', 'social', 'other']);
    expect(lib[0].apps.map((x) => x.packageName)).toEqual(['c', 'b']);
    expect(lib[1].apps.map((x) => x.packageName)).toEqual(['d']);
    // inside a group the used app comes first
    expect(lib[3].apps.map((x) => x.packageName)).toEqual(['b', 'a']);
  });

  it('leaves out the top cards when there is nothing for them and keeps the fixed order', () => {
    const lib = arrangeLibrary(sections, [a, b, c, d], [], []);
    expect(lib.map((s) => s.group.id)).toEqual(['social', 'work', 'other']);
  });

  it('shows at most four apps in the top cards', () => {
    const many = ['1', '2', '3', '4', '5', '6'].map((p) => app(p));
    const lib = arrangeLibrary([{ group: group('x'), apps: many }], many, ['1', '2', '3', '4', '5', '6'], []);
    expect(lib[0].apps).toHaveLength(4);
  });
});

describe('Recently added', () => {
  const DAY = 24 * 3600 * 1000;
  it('only remembers the apps the first time', () => {
    expect(updateSeen(null, {}, ['a', 'b'], 1000)).toEqual({ known: ['a', 'b'], added: {} });
  });
  it('marks a new app, never forgets old ones, and lets it age out', () => {
    const first = updateSeen(['a'], {}, ['a', 'b'], 1000);
    expect(first.added).toEqual({ b: 1000 });
    // the list is briefly missing "a": it is still known, so it does not come back as new
    const mid = updateSeen(first.known, first.added, ['b'], 2000);
    const back = updateSeen(mid.known, mid.added, ['a', 'b'], 3000);
    expect(back.added).toEqual({ b: 1000 });
    const later = updateSeen(back.known, back.added, ['a', 'b'], 1000 + ADDED_DAYS * DAY + 1);
    expect(later.added).toEqual({});
  });
});

describe('A to Z list', () => {
  it('puts a heading before each letter and "#" last', () => {
    const rows = alphaRows([app('1', '1Password'), app('b', 'bank'), app('a', 'Alarm'), app('c', 'Camera')]);
    expect(rows.map((r) => ('letter' in r ? `[${r.letter}]` : r.label))).toEqual([
      '[A]', 'Alarm', '[B]', 'bank', '[C]', 'Camera', '[#]', '1Password',
    ]);
    expect(letterOf('  éclair')).toBe('#');
  });
});

describe('Groups by Android category', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { autoGroup } = require('../src/appGroups') as typeof import('../src/appGroups');
  it('uses the category only when the name says nothing', () => {
    expect(autoGroup({ packageName: 'com.example.zzz', label: 'Zed', category: 0 }).id).toBe('games');
    expect(autoGroup({ packageName: 'com.example.zzz', label: 'Zed' }).id).toBe('other');
    expect(autoGroup({ packageName: 'com.example.zzz', label: 'Zed', category: 99 }).id).toBe('other');
    // the name still wins: a bank app marked as a game stays with the banks
    expect(autoGroup({ packageName: 'in.hdfc.bank', label: 'HDFC Bank', category: 0 }).id).toBe('finance');
  });
});

describe('Groups by what the app is', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { autoGroup } = require('../src/appGroups') as typeof import('../src/appGroups');
  const id = (packageName: string, label: string, category?: number) => autoGroup({ packageName, label, category }).id;
  it('puts well-known apps where a person expects them', () => {
    expect(id('com.amazon.avod.thirdpartyclient', 'Amazon Prime Video')).toBe('media');
    expect(id('in.amazon.mShop.android.shopping', 'Amazon')).toBe('shopping');
    expect(id('com.google.android.apps.nbu.paisa.user', 'Google Pay')).toBe('finance');
    expect(id('com.google.android.googlequicksearchbox', 'Voice Search')).toBe('tools');
    expect(id('com.google.android.apps.safetyhub', 'Safety')).toBe('tools');
    expect(id('com.whatsapp', 'WhatsApp', 4)).toBe('comms');
    expect(id('com.phonepe.app', 'PhonePe')).toBe('finance');
    expect(id('com.google.android.apps.maps', 'Maps')).toBe('travel');
    expect(id('com.example.unknown', 'Mystery', 2)).toBe('media');
  });
  it('does not read "com" or "google" in a package name as a hint', () => {
    expect(id('com.google.android.zzz', 'Zed')).toBe('other');
  });
});

