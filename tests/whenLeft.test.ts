// What goes as an app is opened waits until that app covers the screen, so it is not seen leaving.
import { AppState } from 'react-native';

import { SheetController } from '../src/hooks/useHomeSheets';
import { whenLeft } from '../src/whenLeft';

let tell: ((state: string) => void) | null = null;
const off = jest.fn(() => (tell = null));

beforeEach(() => {
  jest.useFakeTimers();
  off.mockClear();
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, hear: (state: string) => void) => {
    tell = hear;
    return { remove: off };
  }) as never);
});
afterEach(() => jest.useRealTimers());

test('nothing moves until another screen has taken over, then it goes unseen', () => {
  const unseen = jest.fn();
  const seen = jest.fn();
  whenLeft(unseen, seen);
  expect(unseen).not.toHaveBeenCalled();
  tell!('active');
  expect(unseen).not.toHaveBeenCalled();
  tell!('background');
  expect(unseen).toHaveBeenCalledTimes(1);
  expect(off).toHaveBeenCalled();
  jest.runAllTimers();
  expect(seen).not.toHaveBeenCalled();
});

test('where nothing takes over, it goes the usual way', () => {
  const unseen = jest.fn();
  const seen = jest.fn();
  whenLeft(unseen, seen);
  jest.advanceTimersByTime(1500);
  expect(seen).toHaveBeenCalledTimes(1);
  expect(unseen).not.toHaveBeenCalled();
  expect(off).toHaveBeenCalled();
});

test('a sheet that is shut is closed at once', () => {
  const sheet = new SheetController(800);
  const changed = jest.fn();
  const rested = jest.fn();
  sheet.setOnChange(changed, rested);
  sheet.shut();
  expect(changed).not.toHaveBeenCalled();
  sheet.isOpen = true;
  sheet.shut();
  expect(sheet.isOpen).toBe(false);
  expect(changed).toHaveBeenCalledWith(false);
  expect(rested).toHaveBeenCalledWith(false);
});
