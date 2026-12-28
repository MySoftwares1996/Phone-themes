import { shared as mockFake } from './helpers';

jest.mock('../modules/launcher-kit', () => ({
  LauncherKit: {
    ...require('./helpers').shared.kit,
    isDefaultLauncher: () => true,
    supportsLockScreen: () => true,
    isLockServiceOn: () => false,
    hasNotificationAccess: () => true,
    isIgnoringBatteryOptimizations: () => false,
  },
}));

import { readChecks, stepsLeft } from '../src/components/help/setupCheck';

const missing = () => readChecks().filter((c) => !c.ok && !c.optional).map((c) => c.title);
const offered = () => readChecks().filter((c) => !c.ok && c.optional).map((c) => c.title);
beforeEach(() => mockFake.store.clear());

test('the phone check says what is missing; the lock screen is only offered, and one tap turns it on', () => {
  expect(missing()).toEqual(['Accessibility', 'Battery saving']);
  expect(offered()).toEqual(['Lock screen']);
  expect(stepsLeft(true)).toBe(2);
  readChecks().find((c) => c.title === 'Lock screen')!.fix();
  expect(offered()).toEqual([]);
});

test('Android’s Accessibility switch is asked for only by what is on and needs it, and not in Bank mode', () => {
  mockFake.store.set('bankMode', 'on');
  expect(missing()).toEqual(['Battery saving']);
  mockFake.store.delete('bankMode');
  for (const off of ['topSwipe', 'statusBar', 'chargingAnimationOn']) mockFake.store.set(off, 'off');
  expect(missing()).toEqual(['Battery saving']);
  mockFake.store.set('lockScreenOn', 'on');
  expect(missing()).toEqual(['Accessibility', 'Battery saving']);
});
