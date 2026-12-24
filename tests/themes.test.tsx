import { shared as mockFake } from './helpers';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: require('./helpers').shared.kit }));

import { DEFAULT_LOOKS, loadLock, saveLock } from '../src/lockscreen/config';
import { applyTheme, themeBefore, THEMES, undoTheme } from '../src/settings/themes';

beforeEach(() => mockFake.store.clear());

test('a theme changes the lock screen and icons, and Undo brings back what was there, photo and all', () => {
  const own = { layout: 'corner' as const, looks: { ...DEFAULT_LOOKS, stacked: { ...DEFAULT_LOOKS.stacked, photo: 'file:///mine.jpg' } } };
  saveLock(own);
  const update = jest.fn();
  applyTheme('sunset', { theme: 'original', iconShape: 'square' }, update);
  expect(update).toHaveBeenLastCalledWith({ theme: 'sunset', iconShape: THEMES.sunset.iconShape });
  expect(loadLock().layout).toBe('stacked');
  expect(loadLock().looks.stacked).toMatchObject({ scene: 2, photo: null });
  undoTheme(update);
  expect(update).toHaveBeenLastCalledWith({ theme: 'original', iconShape: 'square' });
  expect(loadLock()).toEqual(own);
  expect(themeBefore()).toBeNull();
});
