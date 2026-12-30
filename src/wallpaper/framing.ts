/** How a photo of one's own lies on a page: all of it by numbers, so that what is seen is what is cut out of it. */

/** Its size, and the point that matters most in it (the faces), as shares of it. */
export type Look = { width: number; height: number; x: number; y: number; faces: number };
/** Left, top, width and height of the part that is seen, as shares of the photo. */
export type Box = readonly [left: number, top: number, width: number, height: number];
/** Where it lies: its middle, from the middle of the page, and how much larger it is than it must be to fill the page. */
export type Lie = { x: number; y: number; zoom: number };

/** What is to be seen of a photo, and whether the home screen has it blurred. */
export type Cut = { box: Box; blur: boolean };

export const WHOLE: Box = [0, 0, 1, 1];
export const MOST_ZOOM = 5;

const within = (v: number, most: number) => Math.min(most, Math.max(-most, v));

/** The photo's size on the page, where it just fills it. */
export function filling(look: Pick<Look, 'width' | 'height'>, page: { width: number; height: number }) {
  const by = Math.max(page.width / look.width, page.height / look.height);
  return { width: look.width * by, height: look.height * by };
}

/** As near to what was asked for as it goes without a bare edge. */
export function settled(lie: Lie, size: { width: number; height: number }, page: { width: number; height: number }): Lie {
  const zoom = Math.min(MOST_ZOOM, Math.max(1, lie.zoom));
  // Smaller or larger than allowed for a moment: it gives round the middle of the page.
  const back = zoom / lie.zoom;
  return {
    zoom,
    x: within(lie.x * back, Math.max(0, (size.width * zoom - page.width) / 2)),
    y: within(lie.y * back, Math.max(0, (size.height * zoom - page.height) / 2)),
  };
}

/** How it lies at first: with the faces in the middle, as far as that goes. */
export function firstLie(look: Look, page: { width: number; height: number }): Lie {
  const size = filling(look, page);
  return settled({ x: (0.5 - look.x) * size.width, y: (0.5 - look.y) * size.height, zoom: 1 }, size, page);
}

export function boxOf(lie: Lie, size: { width: number; height: number }, page: { width: number; height: number }): Box {
  const width = Math.min(1, page.width / (size.width * lie.zoom));
  const height = Math.min(1, page.height / (size.height * lie.zoom));
  const from = (middle: number, part: number) => Math.min(1 - part, Math.max(0, middle - part / 2));
  return [from(0.5 - lie.x / (size.width * lie.zoom), width), from(0.5 - lie.y / (size.height * lie.zoom), height), width, height];
}

/** Two fingers: what lay between them stays between them, moved and grown as they do. */
export function pinched(lie: Lie, from: { x: number; y: number }, to: { x: number; y: number }, by: number): Lie {
  return { zoom: lie.zoom * by, x: to.x - (from.x - lie.x) * by, y: to.y - (from.y - lie.y) * by };
}

/** Less than this of the photo's own size aside: nobody sees it, and the photo stays as it is. */
const SEEN = 0.04;

/** The part to use when nobody is asked: the faces in view. Null where the middle does as well. */
export function boxForFaces(look: Look, page: { width: number; height: number }): Box | null {
  if (!look.faces) return null;
  const size = filling(look, page);
  const lie = firstLie(look, page);
  return Math.abs(lie.x) > size.width * SEEN || Math.abs(lie.y) > size.height * SEEN ? boxOf(lie, size, page) : null;
}
