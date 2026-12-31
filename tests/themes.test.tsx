import { shared as mockFake } from './helpers';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: require('./helpers').shared.kit }));

import { DEFAULT_LOCK, loadLock, saveLock } from '../src/lockscreen/config';
import { applyTheme, themeBefore, THEMES, undoTheme } from '../src/settings/themes';

beforeEach(() => mockFake.store.clear());

test('a theme changes the lock screen and icons, and Undo brings back what was there, photo and all', () => {
  const own = { ...DEFAULT_LOCK, style: 'small' as const, widgets: ['date' as const], wallpaper: 'photo', photo: 'file:///mine.jpg' };
  saveLock(own);
  const update = jest.fn();
  applyTheme('sunset', { theme: 'original', iconShape: 'square' }, update);
  expect(update).toHaveBeenLastCalledWith({ theme: 'sunset', iconShape: THEMES.sunset.iconShape, wallpaper: '' });
  expect(loadLock()).toMatchObject({ style: 'big', font: 'tall', finish: 'glass', color: 'peach', wallpaper: 'petals-coral', widgets: ['date'], photo: own.photo });
  undoTheme(update);
  expect(update).toHaveBeenLastCalledWith({ theme: 'original', iconShape: 'square', wallpaper: '' });
  expect(loadLock()).toEqual(own);
  expect(themeBefore()).toBeNull();
});
