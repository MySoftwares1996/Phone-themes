// Screen record goes by the phone's own switch, not by ColorOS's side bar (the owner, 31 Dec).
import { shared as mockShared } from './helpers';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: jest.requireActual('./helpers').shared.kit }));

import { noSideBar } from '../src/support/recorderWay';

const kept = () => JSON.parse(mockShared.store.get('recentsTune') ?? 'null');

test('the side bar is off, and what else is kept there stays', () => {
  mockShared.store.clear();
  noSideBar();
  expect(kept()).toEqual({ sideBar: false });
  mockShared.store.set('recentsTune', JSON.stringify({ haste: 1.2, sideBar: true }));
  noSideBar();
  expect(kept()).toEqual({ haste: 1.2, sideBar: false });
  mockShared.store.set('recentsTune', 'not to be read');
  noSideBar();
  expect(mockShared.store.get('recentsTune')).toBe('not to be read');
});
