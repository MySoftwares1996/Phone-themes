import { shared as mockFake } from './helpers';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: require('./helpers').shared.kit }));

import { switchOffLockScreen } from '../src/retiredLockScreen';

test('a lock screen that was on is switched off, so the installed app stops showing it', () => {
  mockFake.store.set('lockScreenOn', 'on');
  switchOffLockScreen();
  expect(mockFake.store.get('lockScreenOn')).toBe('off');
});
