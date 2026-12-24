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

import { readChecks } from '../src/components/help/setupCheck';

test('the phone check says what is missing, and turning the lock screen on fixes that line', () => {
  mockFake.store.clear();
  const missing = () => readChecks().filter((c) => !c.ok).map((c) => c.title);
  expect(missing()).toEqual(['Lock screen', 'Lock screen permission', 'Battery saving']);
  readChecks()[1].fix();
  expect(missing()).toEqual(['Lock screen permission', 'Battery saving']);
});
