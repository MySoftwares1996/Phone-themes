import { shared as mockFake } from './helpers';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: require('./helpers').shared.kit }));

import { recentlyAdded } from '../src/recentlyAdded';

const apps = (...names: string[]) => names.map((packageName) => ({ packageName })) as never;

beforeEach(() => mockFake.store.clear());

test('nothing is new the first time; an app installed later is, for two weeks', () => {
  expect(recentlyAdded(apps('a', 'b'), 0)).toEqual([]);
  expect(recentlyAdded(apps('a', 'b', 'c'), 1000)).toEqual(['c']);
  expect(recentlyAdded(apps('a'), 2000)).toEqual([]);
  expect(recentlyAdded(apps('a', 'b'), 3000)).toEqual([]);
  expect(recentlyAdded(apps('a', 'b', 'c', 'd'), 4000)).toEqual(['d']);
  expect(recentlyAdded(apps('a', 'b', 'c', 'd'), 15 * 24 * 3600 * 1000)).toEqual([]);
});
