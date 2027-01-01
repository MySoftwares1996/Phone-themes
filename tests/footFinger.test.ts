// The first tap after a swipe up must reach the screen (the owner, 1 Jan: "Fix the card tap").
import { Platform } from 'react-native';

import { shared as mockShared } from './helpers';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: jest.requireActual('./helpers').shared.kit }));

import { leaveFinger } from '../src/support/footFinger';

const kept = () => JSON.parse(mockShared.store.get('recentsTune') ?? 'null');
const on = (version: number) => {
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'android' });
  Object.defineProperty(Platform, 'Version', { configurable: true, get: () => version });
  leaveFinger();
};

test('from Android 15 on the phone hears the finger to its end; before, as it was; what else is kept stays', () => {
  mockShared.store.clear();
  mockShared.store.set('recentsTune', JSON.stringify({ sideBar: false }));
  for (const version of [35, 36, 37]) {
    on(version);
    expect(kept()).toEqual({ sideBar: false, listen: false });
  }
  on(34);
  expect(kept()).toEqual({ sideBar: false });
});
