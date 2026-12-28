import { shared as mockFake } from './helpers';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: require('./helpers').shared.kit }));

import { byUse, recordAppOpened } from '../src/openedApps';

beforeEach(() => mockFake.store.clear());

test('the most opened app comes first, then the one opened last, then the rest as they were', () => {
  const apps = ['never', 'once', 'thrice', 'twice', 'also-never', 'once-later'].map((packageName) => ({ packageName }));
  for (const p of ['thrice', 'thrice', 'twice', 'once', 'twice', 'thrice', 'once-later']) recordAppOpened(p);
  expect(byUse(apps).map((a) => a.packageName)).toEqual(['thrice', 'twice', 'once-later', 'once', 'never', 'also-never']);
});
