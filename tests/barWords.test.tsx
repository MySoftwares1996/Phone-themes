// The words of the status bar, black or white: each of the app's screens has its own say. One JavaScript serves all of
// them, and Android's setting goes to the screen that is in front.
import type { ReactElement } from 'react';
import { AppState, StatusBar } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

let mockFront: 'dialer' | 'incall' | null = null;
let mockSays: (screen: 'dialer' | 'incall' | null) => void = () => {};
jest.mock('../src/dialer/native', () => ({
  front: () => mockFront,
  onFront: (handler: typeof mockSays) => {
    mockSays = handler;
    return () => {};
  },
}));

let resumed: (state: string) => void = () => {};
jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, handler: typeof resumed) => {
  resumed = handler;
  return { remove: () => {} };
}) as never);
const told = jest.spyOn(StatusBar, 'setBarStyle').mockImplementation(() => {});

import { BarWords } from '../src/design/BarWords';

const open: ReactTestRenderer[] = [];
const show = async (page: ReactElement) => {
  let t!: ReactTestRenderer;
  await act(async () => void (t = create(page)));
  open.push(t);
  return t;
};
const go = async (t: ReactTestRenderer) => {
  open.splice(open.indexOf(t), 1);
  await act(async () => t.unmount());
};
/** Another screen of the app is in front from now on, as Android tells it. */
const comes = (screen: typeof mockFront) => {
  mockFront = screen;
  if (screen) mockSays(screen);
  resumed('active');
};
const last = () => told.mock.lastCall?.[0];

beforeEach(async () => {
  jest.useFakeTimers();
  mockFront = null;
  told.mockClear();
});
afterEach(async () => {
  while (open.length) await go(open[0]);
  jest.useRealTimers();
});

test('the phone app waiting behind, with its black words, leaves the home screen its white ones', async () => {
  const home = await show(<BarWords />);
  expect(last()).toBe('light-content');
  // Opened: it is there before Android says so.
  await show(<BarWords of="dialer" dark />);
  expect(last()).toBe('light-content');
  comes('dialer');
  expect(last()).toBe('dark-content');
  comes(null);
  expect(last()).toBe('light-content');
  // Each time the home screen is drawn again, and after each unlocking.
  await act(async () => home.update(<BarWords />));
  const lock = await show(<BarWords of="over" />);
  await go(lock);
  expect(told.mock.calls.slice(-3).map(([style]) => style)).toEqual(['light-content', 'light-content', 'light-content']);
  comes('dialer');
  expect(last()).toBe('dark-content');
});

test('told late that the phone app is gone, the home screen still gets its white words', async () => {
  await show(<BarWords />);
  await show(<BarWords of="dialer" dark />);
  comes('dialer');
  // The home screen is in front already; only then does the phone app say that it goes.
  resumed('active');
  expect(last()).toBe('dark-content');
  mockFront = null;
  mockSays(null);
  jest.advanceTimersByTime(100);
  expect(last()).toBe('light-content');
});

test('a light page over the home screen has black words, and white ones again when it closes', async () => {
  const wall = await show(<BarWords />);
  const settings = await show(<BarWords dark />);
  expect(last()).toBe('dark-content');
  // An editor that is dark, over that page.
  const editor = await show(<BarWords />);
  expect(last()).toBe('light-content');
  await go(editor);
  expect(last()).toBe('dark-content');
  // The page itself turns dark, and light again; what lies under it does not count.
  await act(async () => settings.update(<BarWords dark={false} />));
  expect(last()).toBe('light-content');
  await act(async () => settings.update(<BarWords dark />));
  await act(async () => wall.update(<BarWords dark={false} />));
  expect(last()).toBe('dark-content');
  await go(settings);
  expect(last()).toBe('light-content');
});

test('a centre or the lock screen over a light page is never told black words', async () => {
  await show(<BarWords />);
  const settings = await show(<BarWords dark />);
  told.mockClear();
  const centre = await show(<BarWords of="over" />);
  resumed('active');
  expect(told).not.toHaveBeenCalled();
  // Left for the home screen: the page behind closes with it.
  await go(settings);
  expect(last()).toBe('light-content');
  await go(centre);
  expect(last()).toBe('light-content');
});

test('the call screen is dark, whatever the phone app behind it asks for', async () => {
  await show(<BarWords />);
  await show(<BarWords of="dialer" dark />);
  await show(<BarWords of="incall" />);
  comes('incall');
  expect(last()).toBe('light-content');
  comes('dialer');
  expect(last()).toBe('dark-content');
});
