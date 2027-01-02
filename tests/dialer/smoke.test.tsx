import React from 'react';
import { PermissionsAndroid, StatusBar } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { loadPrefs } from '../../src/dialer/prefs';
import { CallRoot, DialerRoot } from '../../src/dialer/root';

// Draws the phone app's screens against a stand-in for the phone side, with made-up calls and contacts.

const mockState: { call: object | null; prefs: Record<string, unknown>; ready: boolean; dark?: boolean } = { call: null, prefs: {}, ready: true };

jest.mock('react-native-safe-area-context', () => {
  const { createContext, useContext } = jest.requireActual('react');
  const SafeAreaInsetsContext = createContext({ top: 24, bottom: 16, left: 0, right: 0 });
  return { SafeAreaInsetsContext, SafeAreaProvider: ({ children }: { children: unknown }) => children, useSafeAreaInsets: () => useContext(SafeAreaInsetsContext) };
});

jest.mock('expo', () => {
  const answers: Record<string, () => unknown> = {
    getRecents: () =>
      JSON.stringify([
        { id: 1, number: '+919000000001', name: 'Asha Test', type: 3, date: Date.now() - 60_000, durationSec: 0 },
        { id: 2, number: '+919000000002', name: null, type: 2, date: Date.now() - 3_600_000, durationSec: 65 },
      ]),
    getContacts: () =>
      JSON.stringify([
        { id: 1, name: 'Asha Test', number: '+919000000001', starred: true, contactId: 1, photoUri: null },
        { id: 2, name: 'Bala Test', number: '+919000000003', starred: false, contactId: 2, photoUri: null },
      ]),
    getPrefs: () => JSON.stringify(mockState.prefs),
    isDefaultDialer: () => mockState.ready,
    getCallState: () => (mockState.call ? JSON.stringify(mockState.call) : null),
    getSims: () => '[]',
    getBlocked: () => '[]',
    getRecordings: () => '[]',
    spamNumbers: () => '[]',
    getVersionInfo: () => JSON.stringify({ name: '1.7.2', sdk: 36 }),
    getLastCrash: () => null,
    getAppLog: () => '',
    getCallAudio: () => null,
    getEnded: () => null,
    readClipboard: () => null,
  };
  const calls = new Map<string, jest.Mock>();
  const native = new Proxy(
    {},
    {
      get: (_t, name: string) => {
        if (name === 'addListener') return (event: string, f: () => void) => (event === 'onStatusChanged' && ((globalThis as { changed?: (() => void)[] }).changed ??= []).push(f), { remove: () => {} });
        if (name === 'getPhoneStatus') return () => ({ darkTheme: mockState.dark });
        if (name === 'front') return () => 'dialer';
        if (!calls.has(name)) calls.set(name, jest.fn(() => (name === 'open' ? undefined : Promise.resolve(name in answers ? answers[name]() : true))));
        return calls.get(name);
      },
    },
  );
  return { requireOptionalNativeModule: () => native };
});

let errors: jest.SpyInstance;
beforeEach(() => {
  jest.useFakeTimers();
  mockState.call = null;
  mockState.prefs = { onboarded: true };
  mockState.ready = true;
  errors = jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(true);
});
afterEach(() => {
  errors.mockRestore();
  jest.useRealTimers();
});

const settle = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) {
      await Promise.resolve();
      jest.advanceTimersByTime(200);
    }
  });

async function draw(element: React.ReactElement) {
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(element);
  });
  await settle();
  return tree;
}

// Every word on the screen.
const textOf = (tree: renderer.ReactTestRenderer) =>
  tree.root
    .findAll((n) => typeof n.type === 'string')
    .flatMap((n) => n.children.filter((c): c is string => typeof c === 'string'))
    .join(' | ')
    .replace(/\n/g, ' ');
/** `last`: where a page under this one has the same word. */
const press = async (tree: renderer.ReactTestRenderer, label: string, last = false) => {
  const hits = tree.root.findAll((n) => typeof n.props.onPress === 'function' && (n.props.accessibilityLabel === label || n.props.label === label || n.props.title === label));
  expect([label, hits.length > 0]).toEqual([label, true]);
  await act(async () => hits.at(last ? -1 : 0)!.props.onPress({ nativeEvent: {} }));
  await settle();
};
const crashed = (tree: renderer.ReactTestRenderer) => textOf(tree).includes('Something went wrong');

test.each([
  ['Unified', 0, ['Contacts', 'Keypad', 'Calls']],
  ['Classic', 1, ['Contacts', 'Keypad', 'Favourites', 'Recents']],
])('the pages of the bar, the search and the settings draw (%s)', async (_, calls_view, tabs) => {
  mockState.prefs = { onboarded: true, calls_view };
  const tree = await draw(<DialerRoot />);
  expect(crashed(tree)).toBe(false);
  expect(textOf(tree)).toContain('Asha Test');
  for (const tab of tabs) {
    await press(tree, tab);
    expect([tab, crashed(tree)]).toEqual([tab, false]);
  }
  await press(tree, 'Search');
  expect(textOf(tree)).toContain('Often Called');
  await press(tree, 'Close search');
  await press(tree, 'Settings');
  expect(textOf(tree)).toContain('Recordings');
  expect(textOf(tree)).not.toContain('Software Update');
  for (const page of ['Calls', 'Voice clarity', 'Recordings', 'Blocked numbers', 'Clean up contacts', 'Display and sounds', 'Backup and help']) {
    await press(tree, page, true);
    expect([page, crashed(tree)]).toEqual([page, false]);
    await press(tree, 'Back');
  }
  act(() => tree.unmount());
});

test.each([
  ['the welcome', { onboarded: false }],
  ['the lists', { onboarded: true }],
  ['the locked page', { onboarded: true, app_lock: true }],
])('on a light page the words of the status bar are black, on a dark one white: %s', async (_, prefs) => {
  const told = jest.spyOn(StatusBar, 'setBarStyle').mockImplementation(() => {});
  mockState.ready = prefs.onboarded;
  for (const [theme_mode, words] of [[2, 'dark-content'], [1, 'light-content']] as const) {
    mockState.prefs = { ...prefs, theme_mode };
    await act(async () => loadPrefs());
    const tree = await draw(<DialerRoot />);
    expect(told).toHaveBeenLastCalledWith(words);
    act(() => tree.unmount());
  }
  told.mockRestore();
});

test('“Automatic” goes by the phone’s own dark theme: the launcher around the phone app is always dark', async () => {
  const told = jest.spyOn(StatusBar, 'setBarStyle').mockImplementation(() => {});
  mockState.ready = true;
  mockState.prefs = { onboarded: true };
  await act(async () => loadPrefs());
  for (const [dark, words] of [[false, 'dark-content'], [true, 'light-content']] as const) {
    mockState.dark = dark;
    act(() => (globalThis as { changed?: (() => void)[] }).changed!.forEach((f) => f()));
    const tree = await draw(<DialerRoot />);
    expect(told).toHaveBeenLastCalledWith(words);
    act(() => tree.unmount());
  }
  told.mockRestore();
});

test('the welcome screen draws before setup', async () => {
  mockState.prefs = {};
  // Where the phone app is the default one already, the welcome is left out.
  mockState.ready = false;
  const tree = await draw(<DialerRoot />);
  expect(crashed(tree)).toBe(false);
  expect(textOf(tree)).toContain('Welcome to Dialer');
  act(() => tree.unmount());
});

const call = { state: 2, number: '+919000000001', name: 'Asha Test', connectTimeMs: 0, callCount: 1, canMerge: false, isConference: false, canHold: true, heldLabel: null, simLabel: null, participants: [] };

test.each([
  ['ringing', 2, 0],
  ['ringing, with two buttons,', 2, 1],
  ['active', 4, 0],
])('the %s call screen draws', async (_name, state, call_style) => {
  mockState.prefs = { onboarded: true, call_style };
  mockState.call = { ...call, state, connectTimeMs: state === 4 ? Date.now() - 5000 : 0 };
  const tree = await draw(<CallRoot />);
  expect(crashed(tree)).toBe(false);
  expect(textOf(tree)).toContain('Asha Test');
  act(() => tree.unmount());
});
