import { loadNc, DEFAULT_NC, saveNc } from '../src/controlcenter/NcLook';
import { movePage, type PlacedWidget } from '../src/widgets/widgetLayout';
import { shared as mockFake } from './helpers';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: require('./helpers').shared.kit }));

test('a whole home screen moves with all its widgets', () => {
  const w = (id: string, page: number): PlacedWidget => ({ id, type: 'clock', size: 'small', page });
  const list = [w('a', 0), w('b', 1), w('c', 1), w('d', 2)];
  expect(movePage(list, 1, 0).map((x) => `${x.id}${x.page}`)).toEqual(['b0', 'c0', 'a1', 'd2']);
  expect(movePage(list, 0, 5)).toBe(list);
});

test('the Notification Center set-up is kept, and nonsense is put right', () => {
  expect(loadNc()).toEqual(DEFAULT_NC);
  saveNc({ stack: false, hidden: ['p'], clear: 'bin' });
  expect(loadNc()).toEqual({ stack: false, hidden: ['p'], clear: 'bin' });
  // Set up while there was a large clock: all else stays as chosen.
  mockFake.store.set('ncLook', JSON.stringify({ clock: 64, face: { style: 'big', color: 'mint' }, faceVersion: 4, stack: false, hidden: ['p'], clear: 'nonsense' }));
  expect(loadNc()).toEqual({ stack: false, hidden: ['p'], clear: 'foot' });
  mockFake.store.set('ncLook', 'not json');
  expect(loadNc()).toEqual(DEFAULT_NC);
});
