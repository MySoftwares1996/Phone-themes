/** Shortcuts per page at the most: four columns of four rows. The rest go on further pages. */
export const PER_PAGE = 16;

/** Between two rows of round buttons, from the name of the one to the other. */
export const ROW_GAP = 8;
/** No smaller than this part of its column. */
const LEAST = 0.84;

/**
 * How large the round buttons are, and how many rows of them go on a page: as large as their column where there is room, a
 * little smaller where there are many, and only then on more pages. `height`: what there is for the two rows beside the bars
 * and those below them. `name`: what each needs for its name.
 */
export function fitRows({ height, column, name, count }: { height: number; column: number; name: number; count: number }) {
  const sizeFor = (rows: number, room: number) => (room - (rows - 2) * ROW_GAP) / rows - name;
  const size = (rows: number, room: number) => Math.min(column, 84, Math.max(column * LEAST, sizeFor(rows, room)));
  const needs = Math.ceil(count / 4);
  // The dots that say which page is on show need room too.
  for (let rows = Math.min(4, Math.max(1, needs)); rows > 1; rows--) {
    const room = needs > rows ? height - DOTS : height;
    if (sizeFor(rows + 2, room) >= column * LEAST) return { size: size(rows + 2, room), rows };
  }
  return { size: size(3, needs > 1 ? height - DOTS : height), rows: 1 };
}
const DOTS = 30;

/**
 * The same on a screen that lies on its side: the two rows beside the bars are together as tall as the `box` above them, and
 * the shortcuts stand beside it all. `height`: what there is for those.
 */
export function fitAcross({ box, height, column, name, count }: { box: number; height: number; column: number; name: number; count: number }) {
  const size = Math.max(38, Math.min(column, 84, (box - ROW_GAP) / 2 - name));
  const fit = (room: number) => Math.max(1, Math.min(4, Math.floor((room + ROW_GAP) / (size + name + ROW_GAP))));
  return { size, rows: Math.ceil(count / 4) > fit(height) ? fit(height - DOTS) : fit(height) };
}

/** The connections, the one most often wanted first. */
const LINKS = ['airplane', 'hotspot', 'wifi', 'mobileData', 'bluetooth', 'vpn', 'location'];
/** These two show how the phone stands, whether chosen or not. */
const SHOWN = ['vpn', 'location'];
/** These have their place beside the bars. */
const BESIDE = ['rotation', 'ringer', 'dnd'];

export type Places = {
  /** The connections box: round and large, four at the most. */
  large: string[];
  /** The other connections, as small signs in the fourth place, which opens the page with all of them. */
  small: string[];
  /** Beside the bars, two rows: one alone in its row is as wide as the row. */
  beside: string[][];
  /** All the others, page by page. */
  pages: string[][];
};

/**
 * Where everything in the Control Center goes, for the shortcuts that are on it. Whatever is put on or taken off, the
 * others move up, in their own order: no place is left empty. `missing`: what this phone does not have.
 */
export function arrange(tiles: string[], missing: string[] = [], perPage = PER_PAGE): Places {
  const links = LINKS.filter((id) => tiles.includes(id) || SHOWN.includes(id));
  const large = links.length > 4 ? links.slice(0, 3) : links;
  const others = tiles.filter((id) => !LINKS.includes(id) && !BESIDE.includes(id) && !missing.includes(id));
  // The bell is always there, as on an iPhone. Do not disturb is as wide as two.
  const first = tiles.includes('rotation') ? ['rotation', 'ringer'] : ['ringer'];
  const quiet = tiles.includes('dnd');
  const near = [...first, ...others].slice(0, quiet ? 2 : 4);
  const rest = others.slice(near.length - first.length);
  const beside = quiet ? [near, ['dnd']] : near.length === 2 ? near.map((id) => [id]) : [near.slice(0, 2), near.slice(2)];
  return {
    large,
    small: links.slice(large.length),
    beside: beside.filter((row) => row.length > 0),
    pages: Array.from({ length: Math.max(1, Math.ceil(rest.length / perPage)) }, (_, i) => rest.slice(i * perPage, (i + 1) * perPage)),
  };
}
