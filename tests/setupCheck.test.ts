jest.mock('../modules/launcher-kit', () => ({
  LauncherKit: {
    ...require('./helpers').shared.kit,
    isDefaultLauncher: () => true,
    supportsChargingAnimation: () => true,
    isLockServiceOn: () => false,
    hasNotificationAccess: () => true,
    isIgnoringBatteryOptimizations: () => false,
  },
}));

import { readChecks } from '../src/components/help/setupCheck';

test('the phone check says what is missing', () => {
  expect(readChecks().filter((c) => !c.ok).map((c) => c.title)).toEqual(['Charging animation permission', 'Battery saving']);
});
