// A photo moved and zoomed on the whole screen: what is seen there is what is cut out of it.
import { boxForFaces, boxOf, filling, firstLie, MOST_ZOOM, pinched, settled, type Look } from '../src/wallpaper/framing';

const PAGE = { width: 360, height: 800 };
/** A photo held sideways, with someone at its left. */
const WIDE: Look = { width: 4000, height: 3000, x: 0.2, y: 0.4, faces: 1 };
const TALL: Look = { width: 3000, height: 4000, x: 0.5, y: 0.1, faces: 2 };
const near = (box: readonly number[], want: number[]) => box.forEach((v, i) => expect(v).toBeCloseTo(want[i], 3));

test('it fills the page, and at first the faces are in the middle as far as that goes', () => {
  const size = filling(WIDE, PAGE);
  expect(size.height).toBeCloseTo(800);
  expect(size.width).toBeCloseTo(1066.67, 1);
  // The whole height, and of the width the part with the face in its middle: no further than the photo's own edge.
  near(boxOf(firstLie(WIDE, PAGE), size, PAGE), [0.0313, 0, 0.3375, 1]);
  near(boxOf(firstLie({ ...WIDE, x: 0.05 }, PAGE), size, PAGE), [0, 0, 0.3375, 1]);
  near(boxOf(firstLie({ ...WIDE, x: 0.5 }, PAGE), size, PAGE), [0.33125, 0, 0.3375, 1]);
});

test('no edge can be moved into the page, and it is never smaller than the page or larger than five times that', () => {
  const size = filling(TALL, PAGE);
  for (const lie of [{ x: 9000, y: -9000, zoom: 1 }, { x: -9000, y: 9000, zoom: 2.5 }, { x: 40, y: 40, zoom: 0.4 }, { x: 5, y: 5, zoom: 40 }]) {
    const good = settled(lie, size, PAGE);
    expect(good.zoom).toBeGreaterThanOrEqual(1);
    expect(good.zoom).toBeLessThanOrEqual(MOST_ZOOM);
    const [left, top, width, height] = boxOf(good, size, PAGE);
    for (const v of [left, top, 1 - left - width, 1 - top - height]) expect(v).toBeGreaterThanOrEqual(-1e-9);
    // What is cut out has the page's own shape.
    expect((width * TALL.width) / (height * TALL.height)).toBeCloseTo(PAGE.width / PAGE.height, 5);
  }
});

test('what lies between two fingers stays there as they part', () => {
  const lie = { x: 30, y: -20, zoom: 1.5 };
  const [from, to] = [{ x: 60, y: 100 }, { x: 80, y: 90 }];
  const next = pinched(lie, from, to, 2);
  expect(next.zoom).toBe(3);
  /** The place in the photo under a finger, in widths of it before any zoom. */
  const under = (at: { x: number; y: number }, l: typeof lie) => [(at.x - l.x) / l.zoom, (at.y - l.y) / l.zoom];
  expect(under(to, next)).toEqual(under(from, lie));
});

test('unasked, only a photo whose faces the middle would miss is cut', () => {
  expect(boxForFaces({ ...WIDE, x: 0.5, y: 0.5, faces: 0 }, PAGE)).toBeNull();
  expect(boxForFaces({ ...WIDE, x: 0.51 }, PAGE)).toBeNull();
  near(boxForFaces(WIDE, PAGE)!, [0.0313, 0, 0.3375, 1]);
});
