// The list of calls starts from the top when a call came meanwhile: left far down, the missed call was out of sight.
import { FlatList, PermissionsAndroid } from 'react-native';
import renderer, { act } from 'react-test-renderer';

type Hear = (e: { json: string | null }) => void;
interface Phone { calls: object[]; front: string | null; hears: Record<string, Hear[]> }
jest.mock('react-native-safe-area-context', () => {
  const { createContext, useContext } = jest.requireActual('react');
  const SafeAreaInsetsContext = createContext({ top: 24, bottom: 16, left: 0, right: 0 });
  return { SafeAreaInsetsContext, SafeAreaProvider: ({ children }: { children: unknown }) => children, useSafeAreaInsets: () => useContext(SafeAreaInsetsContext) };
});
jest.mock('expo', () => {
  const mockPhone: Phone = { calls: [], front: 'dialer', hears: {} };
  const answers: Record<string, () => unknown> = {
    getRecents: () => JSON.stringify(mockPhone.calls),
    getContacts: () => '[]',
    getPrefs: () => JSON.stringify({ onboarded: true }),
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
  };
  const native = new Proxy({}, {
    get: (_t, name: string) => {
      if (name === 'addListener') return (event: string, f: Hear) => ((mockPhone.hears[event] ??= []).push(f), { remove: () => void (mockPhone.hears[event] = mockPhone.hears[event].filter((x) => x !== f)) });
      if (name === 'getPhoneStatus') return () => ({ darkTheme: false });
      if (name === 'front') return () => mockPhone.front;
      return () => Promise.resolve(name in answers ? answers[name]() : true);
    },
  });
  return { requireOptionalNativeModule: () => native, mockPhone };
});

import { loadPrefs } from '../../src/dialer/prefs';
import { DialerRoot } from '../../src/dialer/root';

const { mockPhone } = jest.requireMock('expo') as { mockPhone: Phone };
const call = (id: number, ago: number) => ({ id, number: `+9190000000${id}`, name: null, type: 3, date: Date.now() - ago, durationSec: 0 });
const pass = (ms: number) =>
  act(async () => {
    for (let i = 0; i < 10; i++) {
      await Promise.resolve();
      jest.advanceTimersByTime(ms / 10);
    }
  });
const say = (event: string, json: string | null = null) => act(async () => mockPhone.hears[event]?.forEach((f) => f({ json })));
const go = async (screen: string | null) => {
  mockPhone.front = screen;
  await say('front', screen);
};

test('from the top after a call that came meanwhile, and after a long while; else where it was left', async () => {
  jest.useFakeTimers({ now: new Date(2027, 0, 1, 12).getTime() });
  jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(true);
  const top = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
  mockPhone.calls = [call(11, 60_000), call(12, 120_000)];
  await act(async () => void (await loadPrefs()));
  let tree!: renderer.ReactTestRenderer;
  await act(async () => void (tree = renderer.create(<DialerRoot />)));
  await pass(3000);
  expect(top).not.toHaveBeenCalled();
  // Away for a moment and back: as it was.
  await go(null);
  await pass(10_000);
  await go('dialer');
  await pass(3000);
  expect(top).not.toHaveBeenCalled();
  // A call missed meanwhile, whether it is read before or after the phone app is back.
  await go(null);
  await pass(10_000);
  mockPhone.calls = [call(13, 2000), ...mockPhone.calls];
  await go('dialer');
  await pass(3000);
  expect(top).toHaveBeenCalledWith({ offset: 0, animated: false });
  top.mockClear();
  // One that comes while the list is looked at leaves it alone.
  await pass(5000);
  mockPhone.calls = [call(14, 500), ...mockPhone.calls];
  await say('dataChanged');
  await pass(3000);
  expect(top).not.toHaveBeenCalled();
  await go(null);
  await pass(6 * 60_000);
  await go('dialer');
  await pass(1000);
  expect(top).toHaveBeenCalled();
  act(() => tree.unmount());
  top.mockRestore();
  jest.useRealTimers();
});

test('each call is read aloud with its kind, for people with a name too; the ring of a missed one moves no name', async () => {
  jest.useFakeTimers({ now: new Date(2027, 0, 1, 12).getTime() });
  jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(true);
  jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
  mockPhone.calls = [{ ...call(21, 60_000), name: 'Asha Rao', type: 1 }, { ...call(22, 120_000), name: 'Ravi Kumar' }, call(23, 180_000)];
  await act(async () => void (await loadPrefs()));
  let tree!: renderer.ReactTestRenderer;
  await act(async () => void (tree = renderer.create(<DialerRoot />)));
  await go('dialer');
  await pass(3000);
  const rows = [...new Set(tree.root.findAll((n) => /^(Asha|Ravi|\+91 90000)/.test(n.props.accessibilityLabel ?? '')).map((n) => n.props.accessibilityLabel as string))];
  expect(rows).toHaveLength(3);
  expect(rows[0]).toMatch(/^Asha Rao, Incoming, \+91 .*, 11:59/);
  expect(rows[1]).toMatch(/^Ravi Kumar, Missed, \+91 .*, 11:58/);
  expect(rows[2]).toMatch(/^\+91 .*, Missed, India · Mobile, 11:57/);
  // As wide as a picture without a ring: what the ring adds, its margin takes back.
  const ring = tree.root.findAll((n) => n.props.style?.borderWidth === 2 && n.props.style?.padding === 2)[0].props.style;
  expect(ring.margin).toBe(-(ring.borderWidth + ring.padding));
  act(() => tree.unmount());
  jest.useRealTimers();
});
