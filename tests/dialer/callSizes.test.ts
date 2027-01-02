// The six buttons of a call stand three in a row on every phone, and leave the name its room (the owner's picture of 2 Jan: rows of two).
import {callSizes} from '../../src/dialer/logic/callSizes';

// The page without its bars: the owner's phone first, then lower, narrower and larger ones.
const PHONES = [[359, 732], [320, 512], [360, 584], [360, 683], [393, 790], [411, 834], [480, 900]];
const BOTH = [false, true];
/** The two rows of buttons with their words, and the room under them. */
const panel = (s: ReturnType<typeof callSizes>, letters: number) => 2 * (s.circle + 7 + 17 * letters + 2 * s.air) + s.foot;

test.each(PHONES)('three in a row on a page %i by %i, and on its side', (width, height) => {
  for (const big of BOTH)
    for (const letters of [0.85, 1, 1.3, 2])
      for (const [w, h, inside] of [[width, height, width - 24], [height + 56, width - 56, (height + 56) / 2 - 24]]) {
        const s = callSizes({width: w, height: h, big, letters});
        expect(3 * s.place).toBeLessThanOrEqual(inside);
        expect(s.circle).toBeLessThanOrEqual(s.place - 14); // not touching
        expect(3 * (s.key + 2 * s.keyAir)).toBeLessThanOrEqual(w > h ? w / 2 : w);
      }
});

test.each(PHONES)('name and buttons both have their room on a page %i by %i', (width, height) => {
  for (const big of BOTH)
    for (const letters of [0.85, 1]) {
      const s = callSizes({width, height, big, letters});
      // Time, name, number and a second call's line, and a picture.
      expect(height - panel(s, letters)).toBeGreaterThanOrEqual(70 + 84 * letters + 64);
      const keys = 4 * (s.key + 2 * s.keyAir) + 10 + s.end + s.keyFoot;
      expect(height - keys).toBeGreaterThanOrEqual(34 + 82 * letters);
    }
});

test.each(PHONES)('on its side everything stays on the screen (%i by %i)', (width, height) => {
  for (const big of BOTH) {
    const s = callSizes({width: height + 56, height: width - 56, big, letters: 1});
    expect(s.side).toBe(true);
    expect(panel(s, 1)).toBeLessThanOrEqual(width - 56);
    expect(4 * (s.key + 2 * s.keyAir) + 10 + s.end + s.keyFoot).toBeLessThanOrEqual(width - 56);
  }
});

test('larger buttons are larger on the phone of the owner', () => {
  expect(callSizes({width: 359, height: 732, big: true, letters: 1})).toMatchObject({place: 111, circle: 84, key: 88, end: 84, answer: 86, face: 176});
  expect(callSizes({width: 359, height: 732, big: false, letters: 1})).toMatchObject({place: 110, circle: 72, key: 76, end: 72, answer: 76, face: 176});
});
