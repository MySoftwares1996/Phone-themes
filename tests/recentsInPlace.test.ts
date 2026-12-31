// The theme's recent apps in place of the phone's own: put aside for a question of Android's, and never for good.
const mockTold: boolean[] = [];
jest.mock('../modules/launcher-kit', () => ({ LauncherKit: { setRecentsOverride: (on: boolean) => void mockTold.push(on) } }));

import { AppState } from 'react-native';

import { holdRecents, setRecentsInPlace } from '../src/recentsInPlace';

const heard: ((s: string) => void)[] = [];
beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, l: (s: string) => void) => { heard.push(l); return { remove: () => void heard.splice(heard.indexOf(l), 1) }; }) as never);
  setRecentsInPlace(true);
  mockTold.length = 0;
});
afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });

test('given back once, whoever asks for it twice', () => {
  const end = holdRecents();
  end();
  end();
  expect(mockTold).toEqual([false, true]);
  expect(heard).toHaveLength(0);
});

test('Android never tells how its question ended: the theme’s list is back in time', () => {
  holdRecents();
  jest.advanceTimersByTime(3 * 60_000);
  expect(mockTold).toEqual([false, true]);
});

test('timers stood still meanwhile: back as one of our pages comes', () => {
  const from = Date.now();
  holdRecents();
  heard.forEach((l) => l('active'));
  expect(mockTold).toEqual([false]);
  jest.setSystemTime(from + 4 * 60_000);
  [...heard].forEach((l) => l('active'));
  expect(mockTold).toEqual([false, true]);
});
