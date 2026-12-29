import { useEffect, useState, type ReactNode } from 'react';
import { Animated, StyleSheet } from 'react-native';

import { reduceMotion } from './motionPrefs';
import { RESTS, RESTS_PART, soft } from './soft';

const PULL = 12;

/** How tall it is between shut and open. Laid out anew for every picture: the phone by itself moves no layout. */
class Fold {
  readonly height = new Animated.Value(0);
  readonly seen: Animated.Value;
  private natural = 0;
  private moving = false;

  constructor(private open: boolean, private readonly onRest: (open: boolean) => void) {
    this.seen = new Animated.Value(open ? 1 : 0);
  }

  /** What is in it is this tall. At rest nothing hangs on the number, but as it shuts it begins there. */
  measured(natural: number) {
    this.natural = natural;
    if (this.moving && this.open) this.go();
    else if (this.open) this.height.setValue(natural);
  }

  turn(open: boolean) {
    if (open === this.open) return;
    this.open = open;
    this.moving = !reduceMotion();
    if (!this.moving) {
      this.seen.setValue(open ? 1 : 0);
      this.height.setValue(open ? this.natural : 0);
      return this.onRest(open);
    }
    Animated.spring(this.seen, { ...soft(PULL), ...RESTS_PART, toValue: open ? 1 : 0 }).start();
    // Opened for the first time, it is not known yet how far.
    if (!open || this.natural) this.go();
  }

  private go() {
    const { open } = this;
    Animated.spring(this.height, { ...soft(PULL), ...RESTS, useNativeDriver: false, toValue: open ? this.natural : 0 }).start(({ finished }) => {
      if (!finished || open !== this.open) return;
      this.moving = false;
      this.onRest(open);
    });
  }

  stop() {
    this.height.stopAnimation();
  }
}

/**
 * Opens and shuts softly, and what lies below it on the page moves along. Shut, there is nothing in it. `comes`: put on
 * the page open, it unfolds there.
 */
export function Folding({ open, comes, onShut, children }: { open: boolean; comes?: boolean; onShut?: () => void; children: ReactNode }) {
  const [was, setWas] = useState(open);
  const [there, setThere] = useState(open);
  // Only on its way does it have a height of its own; at rest it is as tall as what is in it.
  const [moving, setMoving] = useState(!!comes);
  if (was !== open) {
    setWas(open);
    setThere(true);
    setMoving(true);
  }
  const [fold] = useState(
    () =>
      new Fold(open && !comes, (isOpen) => {
        setMoving(false);
        setThere(isOpen);
      }),
  );
  useEffect(() => fold.turn(open), [fold, open]);
  useEffect(() => () => fold.stop(), [fold]);
  useEffect(() => {
    if (!there) onShut?.();
    // Said once, as it has shut.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [there]);
  const [looks] = useState(() => ({ height: { height: fold.height }, seen: { opacity: fold.seen } }));
  if (!there) return null;
  return (
    <Animated.View style={moving ? [styles.clipped, looks.height] : undefined} pointerEvents={open ? 'box-none' : 'none'}>
      <Animated.View onLayout={(e) => fold.measured(e.nativeEvent.layout.height)} style={looks.seen}>
        {children}
      </Animated.View>
    </Animated.View>
  );
}

export type FoldingRow = { key: string; node: ReactNode };

/** With more than these at once it is another list (something searched for): that is simply there. */
const FEW = 2;

/** The rows of a list: one that is taken out folds up, one that is put in unfolds, and those below it move along. */
export function FoldingRows({ rows }: { rows: FoldingRow[] }) {
  const [given, setGiven] = useState(rows);
  const [fresh, setFresh] = useState<string[]>([]);
  // Those on their way out, each with the row it came after.
  const [leaving, setLeaving] = useState<(FoldingRow & { after?: string })[]>([]);
  const has = (list: FoldingRow[], key?: string) => list.some((row) => row.key === key);
  if (given !== rows) {
    setGiven(rows);
    const came = rows.filter((row) => !has(given, row.key));
    const went = given.flatMap((row, i) => (has(rows, row.key) ? [] : [{ ...row, after: given.slice(0, i).findLast((above) => has(rows, above.key))?.key }]));
    if (came.length) setFresh(came.length > FEW ? [] : came.map((row) => row.key));
    if (came.length || went.length) setLeaving([...leaving.filter((row) => !has(rows, row.key)), ...(went.length > FEW ? [] : went)]);
  }
  const after = (key?: string) => leaving.filter((row) => (has(rows, row.after) ? row.after : undefined) === key);
  return [...after(), ...rows.flatMap((row) => [row, ...after(row.key)])].map((row) => (
    <Folding key={row.key} open={has(rows, row.key)} comes={fresh.includes(row.key)} onShut={() => setLeaving((all) => all.filter((r) => r.key !== row.key))}>
      {row.node}
    </Folding>
  ));
}

const styles = StyleSheet.create({ clipped: { overflow: 'hidden' } });
