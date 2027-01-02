// The six buttons of a call stand three in a row on every phone, and leave the name its room (the owner's picture of 2 Jan: rows of two).
import {callSizes} from '../../src/dialer/logic/callSizes';

// The page without its bars: the owner's phone first, then lower, narrower and larger ones.
const PHONES = [[359, 732], [320, 512], [360, 584], [360, 683], [393, 790], [411, 834], [480, 900]];
const BOTH = [false, true];
/** The panel with its two rows of buttons, the line to record and "End call", with the room under it. */
const panel = (s: ReturnType<typeof callSizes>, letters: number) => 2 * s.edge + 34 + 2 * (s.circle + 6 + 17 * letters + 2 * s.air) + s.air + s.bar + s.foot;

test.each(PHONES)('three in a row on a page %i by %i, and on its side', (width, height) => {
  for (const big of BOTH)
    for (const letters of [0.85, 1, 1.3, 2])
      for (const [w, h, inside] of [[width, height, width - 36], [height + 56, width - 56, (height + 56) / 2 - 36]]) {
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
      // Name, number, state and a second call's line, and a picture with its rings.
      expect(height - panel(s, letters)).toBeGreaterThanOrEqual(75 + 68 * letters + 64);
      const keys = 4 * (s.key + 2 * s.keyAir) + 8 + s.end + s.keyFoot;
      expect(height - keys).toBeGreaterThanOrEqual(78 + 77 * letters);
    }
});

test.each(PHONES)('on its side everything stays on the screen (%i by %i)', (width, height) => {
  for (const big of BOTH) {
    const s = callSizes({width: height + 56, height: width - 56, big, letters: 1});
    expect(s.side).toBe(true);
    expect(panel(s, 1)).toBeLessThanOrEqual(width - 56);
    expect(4 * (s.key + 2 * s.keyAir) + 8 + s.end + s.keyFoot).toBeLessThanOrEqual(width - 56);
  }
});

test('larger buttons are larger on the phone of the owner, and the usual ones stay as they were', () => {
  expect(callSizes({width: 359, height: 732, big: true, letters: 1})).toMatchObject({place: 107, circle: 82, key: 84, end: 86, answer: 86});
  expect(callSizes({width: 359, height: 732, big: false, letters: 1})).toMatchObject({place: 100, circle: 70, key: 72, end: 74, answer: 74, air: 10, edge: 14, bar: 60, foot: 16, keyAir: 8, keyFoot: 30});
});
