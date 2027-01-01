import React from 'react';
import { PermissionsAndroid } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { ContactEditor } from '../../src/dialer/contacts/ContactEditor';
import { DialerRoot } from '../../src/dialer/root';

// Faults found in the QA round, against a stand-in for the phone side, with made-up contacts.

const native = () => (jest.requireMock('expo') as { calls: Map<string, jest.Mock> }).calls;

jest.mock('react-native-safe-area-context', () => {
  const { createContext, useContext } = jest.requireActual('react');
  const SafeAreaInsetsContext = createContext({ top: 24, bottom: 16, left: 0, right: 0 });
  return { SafeAreaInsetsContext, SafeAreaProvider: ({ children }: { children: unknown }) => children, useSafeAreaInsets: () => useContext(SafeAreaInsetsContext) };
});
jest.mock('../../src/dialer/data', () => {
  const real = jest.requireActual('../../src/dialer/data');
  return { ...real, useData: () => ({ ...real.useData(), reload: () => {} }) };
});
jest.mock('expo', () => {
  const answers: Record<string, unknown> = {
    saveContact: JSON.stringify({ contactId: 7 }),
    contactAccounts: '[]',
    getRecents: '[]',
    getContacts: '[]',
    getPrefs: JSON.stringify({ onboarded: true }),
    getCallState: null,
    getSims: '[]',
    getBlocked: '[]',
    getRecordings: '[]',
    spamNumbers: '[]',
    getVersionInfo: JSON.stringify({ name: '1.7.2', sdk: 36 }),
    getLastCrash: null,
    getAppLog: '',
    getCallAudio: null,
    getEnded: null,
    readClipboard: null,
  };
  const mockCalls = new Map<string, jest.Mock>();
  const native = new Proxy(
    {},
    {
      get: (_t, name: string) => {
        if (name === 'addListener') return () => ({ remove: () => {} });
        if (name === 'front') return () => 'dialer';
        if (!mockCalls.has(name)) mockCalls.set(name, jest.fn(() => (name === 'open' ? undefined : Promise.resolve(name in answers ? answers[name] : true))));
        return mockCalls.get(name);
      },
    },
  );
  return { calls: mockCalls, requireOptionalNativeModule: () => native };
});

beforeEach(() => {
  jest.useFakeTimers();
  native().clear();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(true);
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const settle = () =>
  act(async () => {
    for (let i = 0; i < 10; i++) {
      await Promise.resolve();
      jest.advanceTimersByTime(200);
    }
  });
const draw = async (element: React.ReactElement) => {
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(element);
  });
  await settle();
  return tree;
};
const find = (tree: renderer.ReactTestRenderer, label: string) =>
  tree.root.findAll((n) => typeof n.props.onPress === 'function' && (n.props.accessibilityLabel === label || n.props.label === label || n.props.title === label))[0];

test('two quick taps on Done save a new contact once', async () => {
  const tree = await draw(<ContactEditor contactId={null} number="+919000000000" onCancel={() => {}} onSaved={() => {}} onDeleted={() => {}} />);
  const done = find(tree, 'Done').props.onPress;
  await act(async () => {
    done();
    done();
  });
  await settle();
  expect(native().get('saveContact')).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
});

test('a settings backup is named by the date here, not the date in London', async () => {
  // 1 January, a little after midnight here; still 31 December in London when east of it.
  jest.setSystemTime(new Date(2027, 0, 1, 0, 30));
  // Whatever time zone the test runs in: London's words for this moment are of the day before.
  jest.spyOn(Date.prototype, 'toISOString').mockReturnValue('2026-12-31T19:00:00.000Z');
  const tree = await draw(<DialerRoot />);
  for (const label of ['Settings', 'Backup and help', 'Back up settings']) {
    await act(async () => find(tree, label).props.onPress({ nativeEvent: {} }));
    await settle();
  }
  expect(native().get('saveBackupFile')!.mock.calls[0][0]).toBe('dialer-backup-2027-01-01.json');
  act(() => tree.unmount());
});
