import { shared as mockFake } from './helpers';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: require('./helpers').shared.kit }));

import { applyTheme, themeBefore, THEMES, undoTheme } from '../src/settings/themes';

beforeEach(() => mockFake.store.clear());

test('a theme changes the icons, and Undo brings back what was there', () => {
  const update = jest.fn();
  applyTheme('sunset', { theme: 'original', iconShape: 'square' }, update);
  expect(update).toHaveBeenLastCalledWith({ theme: 'sunset', iconShape: THEMES.sunset.iconShape });
  undoTheme(update);
  expect(update).toHaveBeenLastCalledWith({ theme: 'original', iconShape: 'square' });
  expect(themeBefore()).toBeNull();
});
