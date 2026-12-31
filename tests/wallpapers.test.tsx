// The wallpapers: every picture is there, a saved choice is always made good, and each hangs so that it fills the screen.
import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { act, create } from 'react-test-renderer';

import { shared as mockFake } from './helpers';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: require('./helpers').shared.kit }));

import { gridOf } from '../src/components/help/wallpaper';
import { Segments } from '../src/components/Segments';
import { DEFAULT_LOCK, loadLock, saveLock } from '../src/lockscreen/config';
import { wallpaperOf } from '../src/lockscreen/LockWallpaper';
import { backdropOf } from '../src/scenery';
import { HOME_DEFAULTS, readHomeOptions } from '../src/settings/homeOptions';
import { applyTheme, isWorn, THEME_IDS, THEMES, undoTheme } from '../src/settings/themes';
import { hang } from '../src/wallpaper/choose';
import { CHOICES, nameOf } from '../src/wallpaper/tiles';
import { CHANGING, glowOf, PICTURE_TALL, pictureOf, placeOf, readChoice, WALLPAPERS } from '../src/wallpaper/wallpapers';

beforeEach(() => mockFake.store.clear());

const HERE = resolve(__dirname, '..');
/** Width and height of a WebP file, from its header. */
function sizeOf(file: string): [number, number] {
  const b = readFileSync(file);
  const kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === 'VP8L') {
    const bits = b.readUInt32LE(21);
    return [1 + (bits & 0x3fff), 1 + ((bits >> 14) & 0x3fff)];
  }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}

test.each(WALLPAPERS.map((w) => [w.id, w] as const))('%s has its three pictures, in the shape the app reckons with', (id, w) => {
  const file = (part: string) => `${HERE}/assets/wallpapers/${id.split('-')[1]}-${part}.webp`;
  for (const part of ['back', 'front', 'small']) expect(existsSync(file(part))).toBe(true);
  const [bw, bh] = sizeOf(file('back'));
  expect(bh / bw).toBeCloseTo(PICTURE_TALL, 2);
  // The front is cut to its own top: what is left of the height is what `cut` says.
  const [fw, fh] = sizeOf(file('front'));
  expect(fh / fw).toBeCloseTo(PICTURE_TALL - w.cut, 2);
  const [sw, sh] = sizeOf(file('small'));
  expect(sh / sw).toBeCloseTo(PICTURE_TALL, 1);
  expect(w.crest).toBeGreaterThan(w.cut);
});

test('all of the pictures together stay small enough to be sent over the air', () => {
  const all = WALLPAPERS.flatMap((w) => ['back', 'front', 'small'].map((part) => readFileSync(`${HERE}/assets/wallpapers/${w.id.split('-')[1]}-${part}.webp`).length));
  expect(all.reduce((a, b) => a + b, 0)).toBeLessThan(5_000_000);
});

test('a saved choice: today’s are kept, the old scenes get the nearest picture, anything else is dropped', () => {
  for (const w of WALLPAPERS) expect(readChoice(w.id)).toBe(w.id);
  for (const c of CHANGING) expect(readChoice(c.id)).toBe(c.id);
  expect(readChoice('ripples')).toBe('glass-burgundy');
  expect(readChoice('aurora-violet')).toBe('petals-violet');
  for (const bad of ['', 'same', 'photo', 'toString', '__proto__', 'constructor', null, undefined, 7, {}, []]) expect(readChoice(bad)).toBeNull();
});

test('the changing ones: another each hour, and one for each part of the day', () => {
  const at = (h: number) => new Date(2027, 2, 1, h);
  expect([6, 12, 18, 23, 3].map((h) => pictureOf('day', at(h)).id)).toEqual(['petals-dawn', 'petals-ocean', 'petals-coral', 'glass-black', 'glass-black']);
  const hours = Array.from({ length: WALLPAPERS.length }, (_, h) => pictureOf('shuffle', at(h)).id);
  expect(new Set(hours).size).toBe(WALLPAPERS.length);
  expect(pictureOf('no such one').id).toBe('glass-burgundy');
});

test('every picture covers every screen, whatever the clock', () => {
  const screens = [[320, 480], [360, 640], [360, 800], [412, 915], [393, 873], [600, 960], [800, 1280], [915, 412], [1280, 800]];
  const clocks = [null, { top: 90, foot: 130 }, { top: 90, foot: 400 }, { top: 300, foot: 640 }, { top: -50, foot: 20 }];
  for (const w of WALLPAPERS) {
    for (const [width, height] of screens) {
      for (const clock of clocks) {
        const p = placeOf(w, width, height, clock);
        expect(p.height).toBeCloseTo(p.width * PICTURE_TALL, 3);
        // Past the edges on every side: it drifts a few dp.
        expect(p.left).toBeLessThanOrEqual(0);
        expect(p.left + p.width).toBeGreaterThanOrEqual(width);
        expect(p.top).toBeLessThanOrEqual(-6);
        expect(p.top + p.height).toBeGreaterThanOrEqual(height + 6 - 1e-6);
      }
    }
  }
});

test('the front of the picture meets the clock’s foot, and never hides the time', () => {
  const clock = { top: 130, foot: 300 };
  for (const w of WALLPAPERS) {
    const p = placeOf(w, 393, 873, clock);
    const crest = p.top + w.crest * p.width;
    const over = (clock.foot - crest) / (clock.foot - clock.top);
    expect(over).toBeLessThanOrEqual(w.over + 1e-6);
    expect(w.over).toBeLessThan(0.4);
  }
});

test('what the home screen shows: the photo chosen, the wallpaper chosen, or the theme’s own', () => {
  const now = new Date(2027, 2, 1, 12);
  const s = { theme: 'forest' as const, wallpaper: '', photo: 'file:///beach.jpg' };
  expect(backdropOf(s, now)).toEqual({ picture: pictureOf('petals-fern'), photo: '' });
  expect(backdropOf({ ...s, wallpaper: 'glass-silver' }, now)).toEqual({ picture: pictureOf('glass-silver'), photo: '' });
  expect(backdropOf({ ...s, wallpaper: 'photo' }, now)).toEqual({ picture: pictureOf('petals-fern'), photo: 'file:///beach.jpg' });
  // The choice is a photo, but there is none any more: a wallpaper, not a black page.
  expect(backdropOf({ ...s, wallpaper: 'photo', photo: '' }, now).photo).toBe('');
});

test('a photo from before there were wallpapers stays up; without one the theme’s own shows', () => {
  expect(readHomeOptions({ photo: 'file:///old.jpg', dayNight: true })).toMatchObject({ wallpaper: 'photo', photo: 'file:///old.jpg' });
  expect(readHomeOptions({ photo: 'file:///old.jpg', wallpaper: 'petals-dawn' })).toMatchObject({ wallpaper: 'petals-dawn', photo: 'file:///old.jpg' });
  expect(readHomeOptions({ photo: 'file:///old.jpg', wallpaper: '' })).toMatchObject({ wallpaper: '', photo: 'file:///old.jpg' });
  expect(readHomeOptions({ wallpaper: 'photo' })).toMatchObject({ wallpaper: '', photo: '' });
  expect(readHomeOptions({})).toMatchObject({ wallpaper: HOME_DEFAULTS.wallpaper, photo: '' });
});

test('a wallpaper is put up on one screen or on both', () => {
  const update = jest.fn();
  saveLock(DEFAULT_LOCK);
  hang('petals-ocean', 'home', update);
  expect(update).toHaveBeenLastCalledWith({ wallpaper: 'petals-ocean' });
  expect(loadLock().wallpaper).toBe('glass-burgundy');
  hang('petals-night', 'lock', update);
  expect(update).toHaveBeenCalledTimes(1);
  expect(loadLock().wallpaper).toBe('petals-night');
  hang('shuffle', 'both', update);
  expect(update).toHaveBeenLastCalledWith({ wallpaper: 'shuffle' });
  // The lock screen’s changes with the hour as well, and to the same picture.
  const now = new Date(2027, 2, 1, 7);
  expect(wallpaperOf(loadLock(), now)).toEqual({ picture: pictureOf('shuffle', now), photo: '' });
});

test('the app comes as the Original theme; a changed clock or wallpaper is no longer the theme, and one tap makes it so', () => {
  let state = { theme: 'original' as (typeof THEME_IDS)[number], iconShape: HOME_DEFAULTS.iconShape, wallpaper: '' };
  const update = (patch: object) => void (state = { ...state, ...patch });
  expect(isWorn('original', state, DEFAULT_LOCK)).toBe(true);
  for (const id of THEME_IDS) {
    applyTheme(id, state, update);
    expect(THEME_IDS.filter((t) => isWorn(t, state, loadLock()))).toEqual([id]);
  }
  saveLock({ ...loadLock(), finish: 'neon' });
  expect(isWorn('midnight', state, loadLock())).toBe(false);
  applyTheme('midnight', state, update);
  expect(isWorn('midnight', state, loadLock())).toBe(true);
  state.wallpaper = 'petals-coral';
  expect(isWorn('midnight', state, loadLock())).toBe(false);
  // Every theme is made of things that exist.
  for (const id of THEME_IDS) expect(readChoice(THEMES[id].wallpaper)).toBe(THEMES[id].wallpaper);
});

test('Undo of a theme put on before there were wallpapers brings the photo back', () => {
  mockFake.store.set('beforeTheme', JSON.stringify({ theme: 'aurora', iconShape: 'circle', photo: 'file:///old.jpg', lock: DEFAULT_LOCK }));
  const update = jest.fn();
  undoTheme(update);
  expect(update).toHaveBeenCalledWith({ theme: 'aurora', iconShape: 'circle', wallpaper: 'photo', photo: 'file:///old.jpg' });
  expect(mockFake.store.get('beforeTheme')).toBe('');
});

test('every choice in the list has a name, once', () => {
  expect(new Set(CHOICES).size).toBe(WALLPAPERS.length + CHANGING.length);
  expect(new Set(CHOICES.map(nameOf)).size).toBe(CHOICES.length);
  expect(nameOf('photo')).toBe('Your photo');
  // The App Library's colours are taken from the picture.
  for (const w of WALLPAPERS) for (const c of glowOf(w)) expect(c).toMatch(/^rgba\(\d+,\d+,\d+,0\.\d+\)$/);
});

test('answers side by side: one is in use, a tap on another chooses it, on the same one does nothing', () => {
  const chosen = jest.fn();
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(<Segments label="Change" options={['both', 'home'] as const} value="both" name={(v) => (v === 'both' ? 'Both' : 'Home')} onChange={chosen} />)));
  const tab = (label: string) => tree.root.findAll((n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel === label)[0];
  expect(tab('Change: Both').props.accessibilityState).toEqual({ selected: true });
  act(() => tab('Change: Both').props.onPress());
  expect(chosen).not.toHaveBeenCalled();
  act(() => tab('Change: Home').props.onPress());
  expect(chosen).toHaveBeenCalledWith('home');
  act(() => tree.unmount());
});

test('as many pictures side by side as fit, four at least, and none past the edge of the screen', () => {
  for (const width of [320, 359, 393, 412, 480, 600, 800]) {
    const { cell, tile } = gridOf(width);
    const across = Math.floor((width - 32 + 8) / (cell + 8));
    expect(across).toBeGreaterThanOrEqual(4);
    expect(across * cell + (across - 1) * 8).toBeLessThanOrEqual(width - 32);
    expect(tile.width).toBeLessThan(cell);
    expect(cell).toBeGreaterThan(48);
  }
});

test('the time is never behind the picture: a clock further down gets a larger picture, or no front over it', () => {
  for (const w of WALLPAPERS) {
    for (const [width, height] of [[359, 789], [393, 873], [320, 640]]) {
      for (const down of [0, 0.12, 0.24, 0.45]) {
        for (const size of [60, 150, 268]) {
          const clock = { top: 100 + height * down, foot: 100 + height * down + size };
          const p = placeOf(w, width, height, clock);
          const over = (clock.foot - p.top - w.crest * p.width) / size;
          if (p.meets) expect(over).toBeLessThanOrEqual(0.24 + 2 / size + 1e-6);
          expect(p.top + p.height).toBeGreaterThanOrEqual(height + 6 - 1e-6);
        }
      }
      // At the top, where it comes, the picture still reaches the clock on the usual phone.
      expect(placeOf(w, 359, 789, { top: 105, foot: 373 }).meets).toBe(true);
    }
  }
});
