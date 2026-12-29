/** Shortcuts per page: four columns of four rows, as it fits the screen above the home bar. The rest go on further pages. */
export const PER_PAGE = 16;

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
export function arrange(tiles: string[], missing: string[] = []): Places {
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
    pages: Array.from({ length: Math.max(1, Math.ceil(rest.length / PER_PAGE)) }, (_, i) => rest.slice(i * PER_PAGE, (i + 1) * PER_PAGE)),
  };
}
