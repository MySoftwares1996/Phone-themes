import { deflateSync } from 'node:zlib';

import { codeOf } from '../src/controlcenter/code';
import { normalizeLock } from '../src/lockscreen/config';
import { FootSwipe, ListTouch } from '../src/lockscreen/LockScreen';
import { inflate, pixelsOf } from '../src/wallpaper/smallPng';
import { huesOfPixels, manyTonesOf, tonesOf } from '../src/wallpaper/tones';
import { WALLPAPERS } from '../src/wallpaper/wallpapers';

test.each([
  ['482913 is your OTP. Do not share it.', '482913'],
  ['Your verification code is 123-456', '123456'],
  ['Rs 25000 debit: OTP is 7788, valid 10 min', '7788'],
  ['OTP for card ending 4321 is 908172', '908172'],
  ['One-time password: 55512. Amount INR 1,20,000.50', '55512'],
  ['G-804412 is your Google verification code', '804412'],
  ['Meet me at 1830', null],
  ['OTP sent to your phone', null],
  ['Your parcel 48291377 is on the way', null],
])('the code in “%s” is %s', (text, code) => {
  expect(codeOf({ title: 'VK-BANK', text })).toBe(code);
});

test('what was packed comes out again, whichever way it was packed', () => {
  let seed = 7;
  const next = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8;
  for (const size of [1, 40, 900, 5000]) {
    for (const among of [2, 30, 256]) {
      const plain = Uint8Array.from({ length: size }, () => next() % among);
      for (const options of [{ level: 9 }, { level: 0 }, { strategy: 4 }, { strategy: 2 }]) {
        expect(Buffer.from(inflate(new Uint8Array(deflateSync(plain, options)).slice(2), size)).equals(Buffer.from(plain))).toBe(true);
      }
    }
  }
});

// Only here with the test tools, and without types.
const { PNG } = jest.requireActual('pngjs');

const photo = (dot: (x: number, y: number) => number[]) => {
  const png = new PNG({ width: 16, height: 16 });
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) png.data.set(dot(x, y), (y * 16 + x) * 4);
  return { file: PNG.sync.write(png).toString('base64'), data: png.data };
};

test('a photo’s colour is read from its small copy: the one most of it has, none for a grey one', () => {
  const beach = photo((x, y) => (y < 10 ? [40 + x, 110 + y, 210, 255] : [225, 190, 120 + x, 255]));
  const read = pixelsOf(beach.file)!;
  expect([read.width, read.height]).toEqual([16, 16]);
  expect(Buffer.from(read.data).equals(beach.data)).toBe(true);
  // The sea and sky first, the sand second.
  const [blue, sand] = huesOfPixels(read)!;
  expect(blue).toBeGreaterThan(200);
  expect(blue).toBeLessThan(230);
  expect(sand).toBeGreaterThan(30);
  expect(sand).toBeLessThan(50);
  // Red lies on both sides of the circle's end, and is one colour.
  const red = huesOfPixels(pixelsOf(photo((x) => (x % 2 ? [220, 30, 50, 255] : [220, 50, 30, 255])).file)!)!;
  expect(red).toHaveLength(1);
  expect(Math.min(red[0], 360 - red[0])).toBeLessThan(3);
  expect(huesOfPixels(pixelsOf(photo((x) => [x * 15, x * 15, x * 15, 255]).file)!)).toEqual([]);
  // Nothing drawn yet: asked again.
  expect(huesOfPixels(pixelsOf(photo(() => [0, 0, 0, 0]).file)!)).toBeUndefined();
  expect(pixelsOf('bm90IGEgcGljdHVyZQ==')).toBeNull();
});

test('the clock’s colours for every wallpaper are light enough to be read', () => {
  expect(tonesOf(null)).toEqual(['#FFFFFF']);
  expect(manyTonesOf([])).toEqual(['#FFFFFF', '#C9D3E6', '#FFFFFF']);
  for (const w of WALLPAPERS) {
    expect(new Set(manyTonesOf(w.hues)).size).toBe(3);
    for (const colour of [...tonesOf(w.hues[0]), ...manyTonesOf(w.hues)]) {
      expect(colour).toMatch(/^#[0-9A-F]{6}$/);
      const n = parseInt(colour.slice(1), 16);
      expect((Math.max(n >> 16, (n >> 8) & 255, n & 255) + Math.min(n >> 16, (n >> 8) & 255, n & 255)) / 510).toBeGreaterThan(0.7);
    }
  }
  expect(normalizeLock({ version: 6, color: 'wallpaper' }).color).toBe('wallpaper');
  // Lilac was what the clock began with: kept since before, it goes by the wallpaper once. Chosen afterwards, it stays.
  expect(normalizeLock({ version: 6, color: 'lilac' })).toMatchObject({ color: 'wallpaper', spread: 'blend', version: 7 });
  expect(normalizeLock({ version: 6, color: 'gold' }).color).toBe('gold');
  expect(normalizeLock({ version: 7, color: 'lilac' }).color).toBe('lilac');
});

test('a finger that Android takes away at the foot was on its way up', () => {
  const s = new FootSwipe();
  s.begin(180, 780, 791);
  s.move(182, 771);
  expect(s.taken()).toBe(true);
  // Told once, and never for a tap, a swipe to the side, one from further up, or two fingers.
  expect(s.taken()).toBe(false);
  s.begin(180, 780, 791);
  expect(s.taken()).toBe(false);
  s.begin(180, 780, 791);
  s.move(150, 770);
  expect(s.taken()).toBe(false);
  s.begin(180, 600, 791);
  s.move(180, 500);
  expect(s.taken()).toBe(false);
  s.begin(180, 780, 791, 2);
  s.move(180, 700);
  expect(s.taken()).toBe(false);
});

test('a list at its end lets the swipe up go to the page', () => {
  const list = new ListTouch();
  list.setInside(true);
  list.setScrolls(true);
  expect([list.holds(), list.ended()]).toEqual([true, false]);
  list.setScrolls(true, true);
  expect([list.holds(), list.ended()]).toEqual([false, true]);
});
