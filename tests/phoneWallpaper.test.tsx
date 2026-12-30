import { readFileSync } from 'fs';
import { join } from 'path';

import { shadeOf } from '../src/scenery';
import { layersOf, tellLockPicture, tellPhoneWallpaper } from '../src/wallpaper/phone';
import { placeOf, wallpaperById } from '../src/wallpaper/wallpapers';

const mockSet = jest.fn();
const mockLock = jest.fn();
let mockHas = true;
jest.mock('../modules/launcher-kit', () => ({
  LauncherKit: {
    get setPhoneWallpaper() {
      return mockHas ? mockSet : undefined;
    },
    get setLockPicture() {
      return mockHas ? mockLock : undefined;
    },
  },
}));

const copper = wallpaperById('glass-copper')!;
const screen = { width: 360, height: 791 };

beforeEach(() => {
  mockSet.mockClear();
  mockLock.mockClear();
  mockHas = true;
});

test('the phone hangs the home picture at the very place and as dark as the home screen shows it', () => {
  tellPhoneWallpaper({ picture: copper, photo: '' }, screen);
  const [key, layers, dark] = mockSet.mock.calls[0];
  expect(key).toBe('glass-copper|360|791');
  expect(dark).toBe(shadeOf({ picture: copper, photo: '' }));
  const at = placeOf(copper, 360, 791);
  const [back, front] = (layers as string[]).map((l) => l.split('|').slice(1).map(Number));
  expect(back).toEqual([at.left, at.top, at.width, at.height]);
  expect(front[1]).toBeCloseTo(at.top + copper.cut * at.width);
  // Both end at the same foot.
  expect(front[1] + front[3]).toBeCloseTo(at.top + at.height);
});

test('a photo fills the screen, darkened as on the home screen', () => {
  tellPhoneWallpaper({ picture: copper, photo: 'file:///app/wallpaper-1' }, screen);
  expect(mockSet).toHaveBeenCalledWith('file:///app/wallpaper-1|360|791', ['file:///app/wallpaper-1'], 0.3);
});

test('a phone held sideways gets the picture of an upright one', () => {
  tellPhoneWallpaper({ picture: copper, photo: '' }, { width: 791, height: 360 });
  expect(mockSet).toHaveBeenCalledWith('glass-copper|360|791', layersOf({ picture: copper, photo: '' }, 360, 791), copper.shade);
});

test('switched off, the phone’s wallpaper is left alone; an older APK is not asked at all', () => {
  tellPhoneWallpaper(null, screen);
  expect(mockSet).toHaveBeenCalledWith('', [], 0);
  mockHas = false;
  expect(() => tellPhoneWallpaper({ picture: copper, photo: '' }, screen)).not.toThrow();
});

test('what hides the phone’s own lock screen hangs just where this one’s wallpaper does', () => {
  // Lower than on the home screen: it meets the clock.
  const place = { ...placeOf(copper, 360, 791, { top: 120, foot: 300 }) };
  tellLockPicture({ picture: copper, photo: '' }, place, 0.2);
  const [layers, dark] = mockLock.mock.calls[0];
  expect(dark).toBe(0.2);
  expect((layers as string[])[0].split('|').slice(1).map(Number)).toEqual([place.left, place.top, place.width, place.height]);
  expect(layers).toHaveLength(2);
  tellLockPicture({ picture: null, photo: 'file:///app/lock-1' }, null, 0);
  expect(mockLock).toHaveBeenLastCalledWith(['file:///app/lock-1'], 0);
  // Not laid out yet, or an older APK.
  mockLock.mockClear();
  tellLockPicture({ picture: copper, photo: '' }, null, 0);
  mockHas = false;
  tellLockPicture({ picture: copper, photo: '' }, place, 0);
  expect(mockLock).not.toHaveBeenCalled();
});

test('no page of the launcher starts anew as the phone takes its colours from another wallpaper', () => {
  for (const module of ['launcher-kit', 'dialer']) {
    const manifest = readFileSync(join(__dirname, '../modules', module, 'android/src/main/AndroidManifest.xml'), 'utf8');
    for (const [, changes] of manifest.matchAll(/configChanges="([^"]*)"/g)) expect(changes.split('|')).toContain('assetsPaths');
  }
});
