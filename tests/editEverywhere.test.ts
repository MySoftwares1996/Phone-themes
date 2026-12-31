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
  saveNc({ clock: 500, stack: false, hidden: ['p'], face: { ...DEFAULT_NC.face, font: 'tube', finish: 'neon', color: 'rose' }, clear: 'bin' });
  expect(loadNc()).toEqual({ clock: 110, stack: false, hidden: ['p'], face: { ...DEFAULT_NC.face, font: 'tube', finish: 'neon', color: 'rose' }, clear: 'bin' });
  expect(DEFAULT_NC).toMatchObject({ face: { font: 'sleek', finish: 'glass' }, clear: 'foot' });
  // A clock chosen before there were faces becomes the nearest one; from before the rounded glass clock, that one.
  const old = (faceVersion: number) => {
    mockFake.store.set('ncLook', JSON.stringify({ clock: 64, face: { style: 'digital', color: 'mint' }, faceVersion, clear: 'nonsense' }));
    return loadNc();
  };
  expect(old(2)).toMatchObject({ face: { style: 'big', font: 'dots', finish: 'solid', color: 'mint' }, clear: 'foot' });
  expect(old(1).face).toEqual(DEFAULT_NC.face);
  mockFake.store.set('ncLook', 'not json');
  expect(loadNc()).toEqual(DEFAULT_NC);
});
