import { createContext, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { Animated, StyleSheet } from 'react-native';

import { reduceMotion } from '../design/motionPrefs';
import { paced } from '../design/pace';
import { Glide, RESTS, RESTS_PART, soft, Tall } from '../design/soft';
import { Arrives } from './Arrives';

/** How a row goes: a finger has thrown it off, it is swept off to the right after those above it, or it only fades. */
export type Going = 'thrown' | 'swept' | 'faded';

export type SoftEntry = {
  key: string;
  node: ReactNode;
  /** The space above it, where that is not the list's own. With none it belongs to the row above, and moves with it. */
  gap?: number;
  /** It comes out from under this row, and goes back there: the others of a stack. */
  under?: string;
  /** The row that lies beneath it: where a finger throws this one off, that one is simply there. */
  over?: string;
};

/** For what is on a row: it has gone from the list and is only on its way out. */
export const RowLeaves = createContext(false);

type Drawn = SoftEntry & { going?: Going; /** After how many others it goes. */ turn: number };

/** How firmly the rows are drawn to their places, and how they come and go. */
const MOVES = 10.5;
const COMES = 11;
const GOES = 10;
/** One that only fades has nearly gone before others lie where it was: their words are not to be read through each other. */
const FADES = 19;
/** The first one below a gap sets off this long after the row above it went, and each further one a little later. */
const AFTER = { thrown: 60, swept: 130, faded: 130 } as const;
const NEXT = 18;
/** What is new shows this long after those below it have set off to make room for it: the words are not to lie over theirs. */
const ROOM_MS = 130;
/** Swept off one after another, as far as this part of the width. */
const SWEEP = 40;
const SWEPT_FAR = 0.62;
const MOST_TURNS = 8;
/** Out of sight by then, whichever way it went. */
const GONE_MS = 950;
/** A row that has not been measured by then is not waited for. */
const LATE_MS = 600;

/** One row: where it lies, and how much of it is there. */
class Spot {
  readonly y: Glide;
  readonly x = new Animated.Value(0);
  /** From 0, not there, to 1. */
  readonly seen: Animated.Value;
  height: number | undefined;
  placed: boolean;
  going: Going | undefined;

  /** `at`: where it has been lying, under the one that was thrown off it. */
  constructor(at?: number) {
    this.y = new Glide(at ?? 0, MOVES);
    this.placed = at !== undefined;
    this.seen = new Animated.Value(this.placed ? 1 : 0);
  }

  show(at: number, from: number | undefined, atOnce: boolean, delay: number) {
    this.placed = true;
    if (atOnce || reduceMotion()) {
      this.y.put(at);
      return this.seen.setValue(1);
    }
    this.y.put(from ?? at);
    this.y.to(at);
    Animated.spring(this.seen, { ...soft(COMES), ...RESTS_PART, toValue: 1, delay }).start();
  }

  /** Nothing is on it any more: when there is, it comes in anew. */
  empty() {
    if (this.placed) this.seen.setValue(0);
    this.placed = false;
  }

  go(way: Going, turn: number, width: number) {
    this.going = way;
    if (way === 'thrown') return;
    const delay = way === 'swept' ? paced(Math.min(turn, MOST_TURNS) * SWEEP) : 0;
    if (way === 'swept') Animated.spring(this.x, { ...soft(GOES), ...RESTS, toValue: width * SWEPT_FAR, delay }).start();
    Animated.spring(this.seen, { ...soft(way === 'swept' ? GOES : FADES), ...RESTS_PART, toValue: 0, delay }).start();
  }

  /** It is there again after all. */
  back() {
    this.going = undefined;
    Animated.spring(this.x, { ...soft(COMES), ...RESTS, toValue: 0 }).start();
    Animated.spring(this.seen, { ...soft(COMES), ...RESTS_PART, toValue: 1 }).start();
  }
}

/** Where all the rows of a list lie. Kept outside rendering: the phone moves them, and nothing is drawn again for that. */
class Spots {
  private readonly spots = new Map<string, Spot>();
  private rows: Drawn[] = [];
  private shown = false;
  private width = 0;
  private went: Going | undefined;
  private late: ReturnType<typeof setTimeout> | undefined;
  /** All of them together. */
  readonly tall = new Tall();

  constructor(private readonly gap: number) {}

  join(key: string, spot: Spot) {
    this.spots.set(key, spot);
    return () => {
      if (this.spots.get(key) === spot) this.spots.delete(key);
    };
  }

  /** The place of a new row: that of `left`, which a finger has thrown off it, if there is one. */
  under(left: string | undefined) {
    return new Spot(left === undefined ? undefined : this.spots.get(left)?.y.goal);
  }

  measured(spot: Spot, height: number, width: number) {
    this.width = width;
    if (spot.height === height) return;
    spot.height = height;
    if (!spot.going) this.place();
  }

  /** What is in the list now, from the top down. */
  order(rows: Drawn[]) {
    this.rows = rows;
    for (const row of rows) {
      const spot = this.spots.get(row.key);
      if (!spot || spot.going === row.going) continue;
      if (row.going) {
        this.went ??= row.going;
        spot.go(row.going, row.turn, this.width);
      } else spot.back();
    }
    this.place();
  }

  stop() {
    this.tall.stop();
    clearTimeout(this.late);
  }

  /** Everything glides to its place. Not before each row has been measured: until then none can know its own. */
  private place(now = false) {
    clearTimeout(this.late);
    const here = this.rows.flatMap((row) => {
      const spot = row.going ? undefined : this.spots.get(row.key);
      return spot ? [{ row, spot, tall: spot.height ?? 0 }] : [];
    });
    if (!now && here.some(({ spot }) => spot.height === undefined)) {
      this.late = setTimeout(() => this.place(true), LATE_MS);
      return;
    }
    const goals = new Map<string, number>();
    let y = 0;
    for (const { row, tall } of here) {
      if (y > 0 && tall > 0) y += row.gap ?? this.gap;
      goals.set(row.key, y);
      y += tall;
    }
    // Those of a stack come from where the card above them is now, and go back to where it is going.
    const above = (row: Drawn) => (row.under === undefined ? undefined : this.spots.get(row.under));
    const from = new Map(here.filter(({ spot }) => !spot.placed).map(({ row }) => [row.key, above(row)?.placed ? above(row)!.y.where() : undefined]));
    const makesRoom = here.some(({ row, spot, tall }) => tall > 0 && spot.placed && spot.y.goal < goals.get(row.key)!);
    let turn = -1;
    for (const { row, spot, tall } of here) {
      const at = goals.get(row.key)!;
      if (tall === 0) spot.empty();
      else if (!spot.placed) spot.show(at, from.get(row.key), !this.shown, makesRoom && row.under === undefined ? paced(ROOM_MS) : 0);
      else if (reduceMotion()) spot.y.put(at);
      else if (spot.y.goal !== at) {
        if (turn < 0 || row.gap !== 0) turn++;
        spot.y.to(at, paced((this.went ? AFTER[this.went] : 0) + Math.min(turn, MOST_TURNS) * NEXT));
      }
    }
    for (const row of this.rows) {
      const home = row.going === 'faded' && row.under !== undefined ? goals.get(row.under) : undefined;
      if (home !== undefined) this.spots.get(row.key)?.y.to(home);
    }
    this.went = undefined;
    this.shown = true;
    this.tall.to(y);
  }
}

/** What is to be drawn: the rows of now, and among them, where they were, those still on their way out. */
function merged(before: Drawn[], entries: SoftEntry[], wayOf: (key: string) => Going | undefined): Drawn[] {
  const rows: Drawn[] = entries.map((entry) => ({ ...entry, turn: 0 }));
  if (reduceMotion()) return rows;
  const place = new Map(rows.map((row, i) => [row.key, i]));
  // By the row of now that each of them comes after.
  const after = new Map<number, Drawn[]>();
  let last = -1;
  let turn = -1;
  for (const row of before) {
    const now = place.get(row.key);
    if (now !== undefined) {
      last = Math.max(last, now);
      continue;
    }
    const going = row.going ?? wayOf(row.key) ?? 'faded';
    if (!row.going && going === 'swept' && (turn < 0 || row.gap !== 0)) turn++;
    const left = { ...row, going, turn: row.going ? row.turn : Math.max(0, turn) };
    after.set(last, [...(after.get(last) ?? []), left]);
  }
  if (!after.size) return rows;
  return [...(after.get(-1) ?? []), ...rows.flatMap((row, i) => [row, ...(after.get(i) ?? [])])];
}

function SoftRow({ row, order, spots, depth, left }: { row: Drawn; order: number; spots: Spots; depth: number; /** The row it lay under until now. */ left?: string }) {
  const [spot] = useState(() => spots.under(left));
  useLayoutEffect(() => spots.join(row.key, spot), [spots, row.key, spot]);
  // The place on one view and the coming and going on another: as one of the two comes to rest, the phone is told anew
  // how all of its view stands, and the other might not have arrived.
  const [looks] = useState(() => ({
    place: { transform: [{ translateY: spot.y.value }] },
    sight: {
      opacity: spot.seen.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
      transform: [{ translateX: spot.x }, { scale: spot.seen.interpolate({ inputRange: [0, 1], outputRange: [0.93, 1] }) }],
    },
  }));
  const gone = !!row.going;
  return (
    <Animated.View
      onLayout={(e) => spots.measured(spot, e.nativeEvent.layout.height, e.nativeEvent.layout.width)}
      pointerEvents={gone ? 'none' : 'box-none'}
      accessibilityElementsHidden={gone}
      importantForAccessibility={gone ? 'no-hide-descendants' : 'auto'}
      style={[styles.row, { zIndex: depth }, looks.place]}
    >
      <Animated.View pointerEvents="box-none" style={looks.sight}>
        <Arrives order={order}>
          <RowLeaves value={gone}>{row.node}</RowLeaves>
        </Arrives>
      </Animated.View>
    </Animated.View>
  );
}

const NONE: ReadonlyMap<string, Going> = new Map();

/**
 * A list in which nothing jumps. Each row lies in a place of its own and is drawn to it by a spring: when one goes, those
 * below it close the gap one after another while it is still on its way out. What comes fades in where it belongs.
 * `ways`: how those that are missing now went.
 */
export function SoftList({ entries, ways = NONE, gap }: { entries: SoftEntry[]; ways?: ReadonlyMap<string, Going>; gap: number }) {
  const [spots] = useState(() => new Spots(gap));
  const [height] = useState(() => ({ height: spots.tall.value }));
  const [given, setGiven] = useState(entries);
  const [rows, setRows] = useState<Drawn[]>(() => entries.map((entry) => ({ ...entry, turn: 0 })));
  if (given !== entries) {
    setGiven(entries);
    setRows((before) => merged(before, entries, (key) => ways.get(key)));
  }
  useLayoutEffect(() => spots.order(rows), [spots, rows]);
  useEffect(() => () => spots.stop(), [spots]);
  // Once they are out of sight, they are left out.
  const leaving = rows.filter((row) => row.going).map((row) => row.key).join('\n');
  useEffect(() => {
    if (!leaving) return;
    const keys = new Set(leaving.split('\n'));
    const id = setTimeout(() => setRows((now) => now.filter((row) => !(row.going && keys.has(row.key)))), paced(GONE_MS));
    return () => clearTimeout(id);
  }, [leaving]);
  return (
    <Animated.View style={height}>
      {rows.map((row, i) => (
        // Those of a stack lie under the ones above them, and what a finger throws off lies over all of it.
        <SoftRow key={row.key} row={row} order={i} spots={spots} left={rows.find((r) => r.going === 'thrown' && r.over === row.key)?.key} depth={row.going === 'thrown' ? 1000 : row.under === undefined ? 501 : 500 - i} />
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({ row: { position: 'absolute', top: 0, left: 0, right: 0 } });
