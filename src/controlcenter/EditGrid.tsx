import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Animated, PanResponder, PixelRatio, StyleSheet, View } from 'react-native';

import { Minus } from '../components/editParts';
import { reduceMotion } from '../design/motionPrefs';
import { paced } from '../design/pace';
import { usePageHold } from '../design/PageScroll';
import { feel } from '../design/feel';
import { Glide, RESTS_PART, soft, Tall } from '../design/soft';
import { Text } from '../design/systemFont';
import { useLatest } from '../hooks/useLatest';
import { Picture, type TileLook } from './TileViews';
import { under } from './tiles';

const COLUMNS = 4;
/** How firmly the shortcuts are drawn to their places, one to the finger that takes it, and how they come and go. */
const MOVES = 11;
const TAKES = 15;
const COMES = 12;
/** When one goes, the next one sets off this long after it, and each further one a little later (ms). */
const AFTER = 50;
const NEXT = 12;
/** Out of sight by then, once taken off. */
const GONE_MS = 700;
/** One in a row of its own shows this long after the row began to open: it is not to lie over the words below. */
const ROOM_MS = 140;

/** Where a shortcut dragged this far from its place lands. */
export function dropIndex(from: number, dx: number, dy: number, cell: { width: number; height: number }, count: number) {
  if (!cell.width || !cell.height) return from;
  const column = Math.min(COLUMNS - 1, Math.max(0, (from % COLUMNS) + Math.round(dx / cell.width)));
  const row = Math.max(0, Math.floor(from / COLUMNS) + Math.round(dy / cell.height));
  return Math.min(count - 1, row * COLUMNS + column);
}

export function moveTo(list: string[], from: number, to: number) {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** One shortcut: where it lies, how much of it is there, and how far a finger has carried it. */
class Cell {
  readonly x = new Glide(0, MOVES);
  readonly y = new Glide(0, MOVES);
  /** From 0, not there, to 1. */
  readonly seen = new Animated.Value(0);
  readonly far = new Animated.ValueXY();
  /** How much of that counts: all of it in the finger's hold, nothing once it is home. */
  readonly held = new Glide(0, TAKES, RESTS_PART);
  placed = false;
  private on = false;
  private at = { x: 0, y: 0 };

  put(x: number, y: number) {
    this.x.put(x);
    this.y.put(y);
  }

  show(on: boolean, atOnce = reduceMotion(), delay = 0) {
    if (on === this.on) return;
    this.on = on;
    if (atOnce) this.seen.setValue(on ? 1 : 0);
    else Animated.spring(this.seen, { ...soft(COMES), ...RESTS_PART, toValue: on ? 1 : 0, delay }).start();
  }

  /** It comes to the finger softly; caught on its way home it goes on from where it is. */
  take() {
    const some = this.held.where();
    const caught = some > 0.02;
    if (caught || reduceMotion()) this.held.put(1);
    else this.held.to(1, 0, TAKES);
    this.carry(caught ? this.at.x * some : 0, caught ? this.at.y * some : 0);
    return this.at;
  }

  carry(x: number, y: number) {
    this.at = { x, y };
    this.far.setValue(this.at);
  }

  /** Home as firmly as it moves to its place, which may be a new one: the two together are one way, from the finger to there. */
  letGo() {
    if (reduceMotion()) this.held.put(0);
    else this.held.to(0, 0, MOVES);
  }
}

const rowsOf = (count: number) => Math.ceil(count / COLUMNS);
/** One row, near enough, until the phone has said how tall its words are: the page below is not to jump. */
const aboutARow = () => 80 + 14.4 * PixelRatio.getFontScale();

/** Where all of them lie. Kept outside rendering: the phone moves them, and nothing is drawn again for that. */
class Cells {
  readonly tall: Tall;
  private readonly cells = new Map<string, Cell>();
  private ids: string[] = [];
  private size = { width: 0, height: 0 };
  private rows = 0;
  private shown = false;
  /** The one in the finger's hold, and the place it is over. */
  private carried: { id: string; to: number } | undefined;

  constructor(count: number) {
    this.tall = new Tall(rowsOf(count) * aboutARow());
  }

  join(id: string, cell: Cell) {
    this.cells.set(id, cell);
    return () => {
      if (this.cells.get(id) === cell) this.cells.delete(id);
    };
  }

  /** How much room one of them has: told by the grid across, and by each of them down. */
  measured(width: number, height: number) {
    const size = { width: width || this.size.width, height: Math.max(height, this.size.height) };
    if (size.width === this.size.width && size.height === this.size.height) return;
    this.size = size;
    this.place(this.ids, true);
  }

  order(ids: string[]) {
    const fewer = ids.length < this.ids.length;
    this.ids = ids;
    this.place(ids, false, fewer ? paced(AFTER) : 0);
  }

  take(id: string) {
    this.carried = { id, to: this.ids.indexOf(id) };
  }

  /** The others make room under the finger as it goes. */
  over(dx: number, dy: number) {
    if (!this.carried) return;
    const from = this.ids.indexOf(this.carried.id);
    const to = dropIndex(from, dx, dy, this.size, this.ids.length);
    if (from < 0 || to === this.carried.to) return;
    this.carried.to = to;
    this.place(moveTo(this.ids, from, to));
  }

  /** Let go: it goes home to the place it was over, or to the one it came from. The new order, if it is one. */
  drop(stays: boolean) {
    const { id, to } = this.carried ?? { id: '', to: -1 };
    this.carried = undefined;
    const from = this.ids.indexOf(id);
    const moved = stays && from >= 0 && to !== from;
    if (moved) this.ids = moveTo(this.ids, from, to);
    this.place(this.ids);
    this.cells.get(id)?.letGo();
    return moved ? this.ids : undefined;
  }

  /** `atOnce`: the places themselves are new, or not known until now. */
  private place(ids: string[], atOnce = false, wait = 0) {
    const { width, height } = this.size;
    if (!width || !height) return;
    let turn = 0;
    const opens = rowsOf(ids.length) > this.rows ? paced(ROOM_MS) : 0;
    ids.forEach((id, i) => {
      const cell = this.cells.get(id);
      if (!cell || id === this.carried?.id) return;
      const [x, y] = [(i % COLUMNS) * width, Math.floor(i / COLUMNS) * height];
      if (!cell.placed) {
        cell.put(x, y);
        cell.placed = true;
        cell.show(true, !this.shown || reduceMotion(), opens);
      } else if (atOnce || reduceMotion()) cell.put(x, y);
      else if (cell.x.goal !== x || cell.y.goal !== y) {
        const after = wait && wait + paced(Math.min(turn++, 12) * NEXT);
        cell.x.to(x, after);
        cell.y.to(y, after);
      }
    });
    this.shown = true;
    this.rows = rowsOf(ids.length);
    this.tall.to(this.rows * height, true);
  }
}

/** A finger that rests this long on a shortcut lifts it (ms). */
const LIFTS = 220;

/**
 * Carries a shortcut with the finger: `onTake` as it is lifted, `onDrop` with the new order if there is one. A finger that
 * goes up or down at once scrolls the page; sideways there is nothing to scroll, and the shortcut comes along at once.
 */
function carrying(cells: Cells, id: string, cell: Cell, onTake: () => void, onDrop: (ids?: string[]) => void) {
  let from = { x: 0, y: 0 };
  let lifted = false;
  let rests: ReturnType<typeof setTimeout> | undefined;
  const lift = () => {
    clearTimeout(rests);
    lifted = true;
    from = cell.take();
    cells.take(id);
    onTake();
  };
  const drop = (stays: boolean) => {
    clearTimeout(rests);
    if (!lifted) return;
    lifted = false;
    onDrop(cells.drop(stays));
  };
  return PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onShouldBlockNativeResponder: () => false,
    onPanResponderGrant: () => {
      rests = setTimeout(lift, LIFTS);
    },
    onPanResponderMove: (_e, g) => {
      const [across, down] = [Math.abs(g.dx), Math.abs(g.dy)];
      if (!lifted) {
        if (across + down <= 6) return;
        if (across <= down) return clearTimeout(rests);
        lift();
      }
      cell.carry(from.x + g.dx, from.y + g.dy);
      cells.over(g.dx, g.dy);
    },
    onPanResponderRelease: () => drop(true),
    onPanResponderTerminate: () => drop(false),
    onPanResponderTerminationRequest: () => !lifted,
  });
}

function Item({ tile, cells, going, depth, onRemove, onTake, onDrop, onMove }: {
  tile: TileLook;
  cells: Cells;
  going: boolean;
  depth: number;
  onRemove: () => void;
  onTake: () => void;
  onDrop: (ids?: string[]) => void;
  onMove: (by: number) => void;
}) {
  const [cell] = useState(() => new Cell());
  const { id } = tile;
  useLayoutEffect(() => cells.join(id, cell), [cells, id, cell]);
  // Taken off, or put on again while it could still be seen.
  useEffect(() => {
    if (cell.placed) cell.show(!going);
  }, [cell, going]);
  // The page redraws each second.
  const take = useLatest(onTake);
  const drop = useLatest(onDrop);
  const pan = useMemo(() => carrying(cells, id, cell, take, drop), [cells, id, cell, take, drop]);
  // Each movement on a view of its own: as one of them comes to rest, the phone is told anew how all of its view stands.
  const [looks] = useState(() => ({
    down: { transform: [{ translateY: cell.y.value }] },
    across: { transform: [{ translateX: cell.x.value }] },
    held: {
      transform: [
        { translateX: Animated.multiply(cell.far.x, cell.held.value) },
        { translateY: Animated.multiply(cell.far.y, cell.held.value) },
        { scale: cell.held.value.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) },
      ],
    },
    seen: {
      opacity: cell.seen.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
      transform: [{ scale: cell.seen.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }],
    },
  }));
  return (
    <Animated.View
      pointerEvents={going ? 'none' : 'box-none'}
      accessibilityElementsHidden={going}
      importantForAccessibility={going ? 'no-hide-descendants' : 'auto'}
      onLayout={(e) => cells.measured(0, e.nativeEvent.layout.height)}
      style={[styles.place, { zIndex: depth }, looks.down]}
    >
      <Animated.View pointerEvents="box-none" style={[styles.part, looks.across]}>
        <Animated.View pointerEvents="box-none" style={looks.held}>
          <Animated.View {...pan.panHandlers} style={[styles.cell, looks.seen]}>
            <View>
              <View
                style={styles.round}
                accessible
                accessibilityLabel={tile.name}
                accessibilityActions={[{ name: 'increment', label: 'Move later' }, { name: 'decrement', label: 'Move earlier' }]}
                onAccessibilityAction={(e) => onMove(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
              >
                <Picture tile={tile} size={24} color="#FFFFFF" />
              </View>
              <Minus label={tile.name} onPress={onRemove} />
            </View>
            <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.86}>
              {under(tile.id, tile.name)}
            </Text>
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

const idsOf = (tiles: TileLook[]) => tiles.map((t) => t.id).join('\n');

/**
 * The shortcuts as they are on the page: drag one to another place, and the others make room; take it off with "−", and
 * they close the gap.
 */
export function EditGrid({ tiles, onChange }: { tiles: TileLook[]; onChange: (ids: string[]) => void }) {
  const [cells] = useState(() => new Cells(tiles.length));
  const [height] = useState(() => ({ height: cells.tall.value }));
  // The last one picked up lies over the others, also on its way to its place.
  const [top, setTop] = useState('');
  const hold = usePageHold();
  // Those just taken off can still be seen on their way out.
  const [before, setBefore] = useState(tiles);
  const [leaving, setLeaving] = useState<TileLook[]>([]);
  const order = idsOf(tiles);
  if (idsOf(before) !== order) {
    setBefore(tiles);
    if (!reduceMotion()) setLeaving([...leaving, ...before].filter((was) => !tiles.some((t) => t.id === was.id)));
  }
  useLayoutEffect(() => cells.order(order ? order.split('\n') : []), [cells, order]);
  useEffect(() => () => cells.tall.stop(), [cells]);
  const gone = idsOf(leaving);
  useEffect(() => {
    if (!gone) return;
    const those = gone.split('\n');
    const id = setTimeout(() => setLeaving((now) => now.filter((t) => !those.includes(t.id))), paced(GONE_MS));
    return () => clearTimeout(id);
  }, [gone]);

  const ids = tiles.map((t) => t.id);
  const step = (from: number, to: number) => {
    if (to >= 0 && to < ids.length) onChange(moveTo(ids, from, to));
  };
  return (
    <Animated.View style={height} onLayout={(e) => cells.measured(e.nativeEvent.layout.width / COLUMNS, 0)}>
      {[...tiles, ...leaving].map((tile, i) => (
        <Item
          key={tile.id}
          tile={tile}
          cells={cells}
          going={i >= tiles.length}
          depth={i >= tiles.length ? 0 : tile.id === top ? 2 : 1}
          onRemove={() => onChange(ids.filter((id) => id !== tile.id))}
          onTake={() => {
            hold(true);
            feel('hold');
            setTop(tile.id);
          }}
          onDrop={(next) => {
            hold(false);
            if (next) onChange(next);
          }}
          onMove={(by) => step(i, i + by)}
        />
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // As wide as the grid: a screen reader takes what lies beside its row for hidden, and showed it a button further left.
  place: { position: 'absolute', left: 0, right: 0, top: 0 },
  part: { width: '25%' },
  cell: { alignItems: 'center', paddingVertical: 8, gap: 4 },
  round: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)', boxShadow: 'inset 0px 2px 3px -1.5px rgba(255,255,255,0.27)' },
  name: { color: '#fff', fontSize: 13, maxWidth: 76, textAlign: 'center' },
});
