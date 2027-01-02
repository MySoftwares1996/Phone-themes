// The Calls page as on the newest iPhone: favourites over the calls, choosing several, the search at the foot, and the dot for calls not seen yet.
import { PermissionsAndroid } from 'react-native';
import renderer, { act } from 'react-test-renderer';

interface Phone { calls: object[]; people: object[]; prefs: Record<string, unknown>; did: [string, ...unknown[]][] }
jest.mock('react-native-safe-area-context', () => {
  const { createContext, useContext } = jest.requireActual('react');
  const SafeAreaInsetsContext = createContext({ top: 24, bottom: 16, left: 0, right: 0 });
  return { SafeAreaInsetsContext, SafeAreaProvider: ({ children }: { children: unknown }) => children, useSafeAreaInsets: () => useContext(SafeAreaInsetsContext) };
});
jest.mock('expo', () => {
  const mockPhone: Phone = { calls: [], people: [], prefs: {}, did: [] };
  const answers: Record<string, () => unknown> = {
    getRecents: () => JSON.stringify(mockPhone.calls),
    getContacts: () => JSON.stringify(mockPhone.people),
    getPrefs: () => JSON.stringify(mockPhone.prefs),
    getCallState: () => null,
    getSims: () => '[]',
    getBlocked: () => '[]',
    getRecordings: () => '[]',
    spamNumbers: () => '[]',
    getVersionInfo: () => JSON.stringify({ name: '1', sdk: 36 }),
    getLastCrash: () => null,
    getAppLog: () => '',
    getEnded: () => null,
    readClipboard: () => null,
    getContactFull: () => {
      const form = jest.requireActual('../../src/dialer/logic/contactForm').emptyForm('+919000000003');
      return JSON.stringify({ ...form, contactId: 2, displayName: 'Bala Test' });
    },
    getContactApps: () => '[]',
  };
  const native = new Proxy({}, {
    get: (_t, name: string) => {
      if (name === 'addListener') return () => ({ remove: () => {} });
      if (name === 'getPhoneStatus') return () => ({ darkTheme: false });
      if (name === 'front') return () => 'dialer';
      return (...args: unknown[]) => {
        if (/^(placeCall|deleteCallLog|missedSeen|setStringPref|setIntPref)$/.test(name)) mockPhone.did.push([name, ...args]);
        return Promise.resolve(name in answers ? answers[name]() : true);
      };
    },
  });
  return { requireOptionalNativeModule: () => native, mockPhone };
});

import { loadPrefs } from '../../src/dialer/prefs';
import { DialerRoot } from '../../src/dialer/root';

const { mockPhone } = jest.requireMock('expo') as { mockPhone: Phone };
const NOON = new Date(2027, 0, 1, 12).getTime();
const ASHA = '+919000000001';
const BALA = '+919000000003';
const call = (id: number, number: string, name: string | null, type: number, ago: number) => ({ id, number, name, type, date: NOON - ago, durationSec: 0 });

let tree: renderer.ReactTestRenderer;
const settle = (ms = 1000) =>
  act(async () => {
    for (let i = 0; i < 10; i++) {
      await Promise.resolve();
      jest.advanceTimersByTime(ms / 10);
    }
  });
const open = async (prefs: Record<string, unknown> = {}) => {
  mockPhone.prefs = { onboarded: true, ...prefs };
  await act(async () => void (await loadPrefs()));
  await act(async () => void (tree = renderer.create(<DialerRoot />)));
  await settle();
};
const words = () => tree.root.findAll((n) => typeof n.type === 'string').flatMap((n) => n.children.filter((c): c is string => typeof c === 'string')).join(' | ');
const named = (label: string | RegExp) =>
  tree.root.findAll((n) => typeof n.props.onPress === 'function' && [n.props.accessibilityLabel, n.props.label, n.props.title].some((x) => typeof x === 'string' && (typeof label === 'string' ? x === label : label.test(x))));
const press = async (label: string | RegExp) => {
  const hit = named(label)[0];
  if (!hit) throw new Error(`Nothing named ${label}`);
  await act(async () => hit.props.onPress({ nativeEvent: {} }));
  await settle();
};
const did = (name: string) => mockPhone.did.filter((d) => d[0] === name);

beforeEach(() => {
  jest.useFakeTimers({ now: NOON });
  jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(true);
  jest.spyOn(console, 'error').mockImplementation(() => {});
  mockPhone.did = [];
  mockPhone.calls = [call(1, ASHA, 'Asha Test', 3, 60_000), call(2, BALA, 'Bala Test', 2, 120_000), call(3, '+919000000009', null, 1, 180_000)];
  mockPhone.people = [
    { id: 1, name: 'Asha Test', number: ASHA, starred: true, contactId: 1, photoUri: null },
    { id: 2, name: 'Bala Test', number: BALA, starred: false, contactId: 2, photoUri: null },
  ];
});
afterEach(() => {
  act(() => tree.unmount());
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('favourites stand over the calls; a tap on a call opens the person, its round button calls', async () => {
  await open();
  expect(words()).toMatch(/Asha \| Add \| Recents \| Today 3 calls.*Asha Test.*Bala Test/);
  await press(/^Bala Test, Outgoing/);
  expect(did('placeCall')).toEqual([]);
  expect(named('Favourite').length).toBeGreaterThan(0); // the person's page
  expect(words()).toMatch(/Bala Test.*Message.*Call.*talk time.*Delete Contact/);
  act(() => tree.unmount());
  await open();
  await press('Call Bala Test');
  expect(did('placeCall')).toEqual([['placeCall', BALA, null]]);
});

test('with “Tap a call to call back” the tap calls, and the page is behind the small i', async () => {
  await open({ row_calls: true });
  expect(named('Details for Bala Test').length).toBeGreaterThan(0);
  await press(/^Bala Test, Outgoing/);
  expect(did('placeCall')).toEqual([['placeCall', BALA, null]]);
});

test('several calls are chosen and go only after a yes', async () => {
  await open();
  await press('Edit');
  expect(words()).toContain('Select Calls');
  await press(/^Asha Test, Missed/);
  expect(words()).toContain('1 Selected');
  await press('Select All');
  expect(words()).toContain('3 Selected');
  await press('Delete');
  expect(words()).toContain('Delete these 3 calls?');
  expect(did('deleteCallLog')).toEqual([]);
  const yes = tree.root.findAll((n) => typeof n.props.onPress === 'function' && n.props.accessibilityRole === 'button' && !n.props.accessibilityLabel && n.findAll((c) => c.props.children === 'Delete').length > 0).at(-1)!;
  await act(async () => yes.props.onPress({ nativeEvent: {} }));
  await settle();
  expect(did('deleteCallLog')).toEqual([['deleteCallLog', '[1,2,3]']]);
  expect(named('Edit').length).toBeGreaterThan(0);
});

test('the search finds people and calls by the name or the number, and a number nobody has', async () => {
  await open();
  await press('Search');
  const field = () => tree.root.findAll((n) => n.props.accessibilityLabel === 'Search contacts and calls' && typeof n.props.onChangeText === 'function')[0];
  const type = async (text: string) => {
    await act(async () => field().props.onChangeText(text));
    await settle();
  };
  const found = () => tree.root.findAll((n) => (n.type as { name?: string })?.name === 'FlatList' || !!(n.props.data && n.props.ListEmptyComponent && n.props.keyboardDismissMode)).map((n) => n.props.data as { kind: string; title?: string; p?: { name: string }; number?: string }[]).at(-1)!;
  const line = () => found().map((i) => i.title ?? i.p?.name ?? i.kind);
  expect(line()).toEqual([]);
  await type('te');
  expect(line()).toEqual(['Contacts', 'Asha Test', 'Bala Test', 'Calls', 'call', 'call']);
  await type('0003');
  expect(line()).toEqual(['Contacts', 'Bala Test', 'Calls', 'call']);
  await type('040 1234');
  expect(line()).toEqual(['number']);
  await type('zz');
  expect(line()).toEqual([]);
  expect(words()).toContain('No Results');
  await press('Close search');
  expect(named('Edit').length).toBeGreaterThan(0);
});

test('calls missed and not seen are counted on the bar until the page was looked at and left', async () => {
  await open({ missed_seen: String(NOON - 600_000) });
  expect(named('Calls, 1 missed').length).toBeGreaterThan(0);
  await settle(2000);
  expect(did('missedSeen')).toHaveLength(1);
  await press('Contacts');
  expect(named('Calls').length).toBeGreaterThan(0);
  expect(Number(did('setStringPref').find((d) => d[1] === 'missed_seen')![2])).toBeGreaterThan(NOON);
});

test('the speed dial stands in Settings, Calls', async () => {
  await open({ speed_2: BALA });
  await press('Settings');
  const page = named('Calls').at(-1)!;
  await act(async () => page.props.onPress({ nativeEvent: {} }));
  await settle();
  expect(words()).toMatch(/Speed Dial.*Bala Test/);
  const views = tree.root.findAll((n) => Array.isArray(n.props.options) && n.props.options.includes('Classic'))[0];
  await act(async () => views.props.onSelect(1));
  expect(did('setIntPref')).toContainEqual(['setIntPref', 'calls_view', 1]);
});
