import { Animated, Dimensions, Keyboard } from 'react-native';

import { reduceMotion } from '../design/motionPrefs';
import { firm } from '../design/pace';
import { soft } from '../design/soft';

/** A clearly sideways drag, told early: a little later Android's list has taken the finger for scrolling. */
export const isAcross = (dx: number, dy: number) => Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.2;

/** How fast a short flick is, in dp a millisecond. */
const FLICK = 0.35;

/**
 * The page a swipe leads to: the next one to the side it goes, or the same one after a small or taken back drag. Never
 * further than one, and never past the first or the last.
 */
export function pageAfter(page: number, dx: number, vx: number, span: number, first: number, last: number): number {
  const fast = Math.abs(vx) > FLICK;
  const back = fast && Math.sign(vx) === -Math.sign(dx);
  const goes = (Math.abs(dx) > span * 0.22 && !back) || (fast && !back && Math.abs(dx) > 16);
  return goes ? Math.max(first, Math.min(last, page + (dx < 0 ? 1 : -1))) : page;
}

/** True while the row is being turned: nothing else is read from the phone or drawn again meanwhile. */
export const turning = { now: false };

/** How firmly a page let go is drawn to its place. It slows down all the way and never swings past. */
const PULL = 10;
const SETTLE = { overshootClamping: true, restDisplacementThreshold: 0.0006, restSpeedThreshold: 0.01 } as const;
/** A finger that lay still this long (ms) before it was lifted has thrown nothing. */
const RESTED = 60;

/**
 * Where a swipe leads: one row of pages, with an end on both sides.
 *
 *     0 Notification Center | 1 Control Center | 2, 3 … its further pages of shortcuts
 *
 * There is one position for all of it (`at`, in pages), so nothing can overlap, come from the wrong side or go round.
 */
export class Row {
  readonly at: Animated.Value;
  /** The page it stands on, or is on its way to. */
  page: number;
  first: number;
  last: number;
  /** How far the finger goes for one page: across the screen. */
  width = Dimensions.get('window').width;
  /** Something is open that has the page to itself (the editor, a tool): no turning. */
  still = false;
  private stands: number;
  private moves = false;
  private from: number;
  private movedAt = 0;
  private readonly heard = new Set<() => void>();

  constructor(page: 0 | 1, both: boolean) {
    this.at = new Animated.Value(page);
    this.page = this.stands = this.from = page;
    this.first = both ? 0 : page;
    this.last = both ? 1 : page;
  }

  readonly subscribe = (hear: () => void) => {
    this.heard.add(hear);
    return () => void this.heard.delete(hear);
  };
  /** The page it last came to rest on. */
  readonly resting = () => this.stands;
  /** It is being turned: by a finger, or on its way to a page. */
  readonly moving = () => this.moves;

  /** How many pages Control Center has just now. `shown`: they are on show, and one that is gone cannot stay there. */
  reach(pages: number, shown: boolean) {
    this.last = pages;
    if (shown && this.page > pages) this.jump(pages);
  }

  /** The width of the screen, which changes as the phone is turned. */
  across(width: number) {
    this.width = width;
  }

  hold(still: boolean) {
    this.still = still;
  }

  /** From here on the phone itself moves the pages, also under the finger: they don't stutter while JavaScript is busy. */
  begin() {
    if (!reduceMotion()) Animated.timing(this.at, { toValue: this.page, duration: 0, useNativeDriver: true }).start();
  }

  /** The finger took hold, in the middle of a turn too: it goes on from where it is. */
  take() {
    if (this.page > this.last) this.jump(this.last);
    Keyboard.dismiss();
    this.starts();
    this.movedAt = Date.now();
    this.from = this.page;
    this.at.stopAnimation((now) => {
      this.from = now;
    });
    this.at.extractOffset();
  }

  follow(dx: number) {
    this.movedAt = Date.now();
    if (!reduceMotion()) this.at.setValue(this.pulled(dx));
  }

  /** Let go: `vx` is the finger's speed in dp a millisecond, `far` its whole way, from before it was taken too. */
  release(dx: number, vx: number, far = dx) {
    const speed = Date.now() - this.movedAt > RESTED ? 0 : vx;
    this.settle(pageAfter(this.page, far, speed, this.width, this.first, this.last), this.from + this.pulled(dx), (-speed * 1000) / this.width);
  }

  /** Straight to a page, for a screen reader. */
  go(page: number) {
    const to = Math.max(this.first, Math.min(this.last, page));
    if (to === this.page) return;
    const from = this.page;
    this.at.stopAnimation();
    this.starts();
    this.settle(to, from, 0);
  }

  /** The panel is gone. */
  leave() {
    this.at.stopAnimation();
    turning.now = false;
  }

  private starts() {
    turning.now = true;
    if (this.moves) return;
    this.moves = true;
    this.heard.forEach((hear) => hear());
  }

  /** A pull of the finger in pages, at most one. */
  private pulled(dx: number) {
    return Math.max(-1, Math.min(1, -dx / this.width));
  }

  private settle(to: number, now: number, speed: number) {
    this.page = to;
    this.at.flattenOffset();
    if (reduceMotion()) return this.jump(to);
    const way = to - now;
    // Its own speed is kept, but no more than it can lose on the way.
    const velocity = speed * way > 0 ? Math.sign(way) * Math.min(Math.abs(speed), firm(PULL) * Math.abs(way)) : 0;
    Animated.spring(this.at, { ...soft(PULL), ...SETTLE, toValue: to, velocity }).start(({ finished }) => finished && this.jump(to));
  }

  /** At rest on a page. Said in JavaScript too, which does not know how far the phone's own animation has come. */
  private jump(to: number) {
    this.page = this.from = to;
    this.at.setValue(to);
    turning.now = false;
    if (this.stands === to && !this.moves) return;
    this.stands = to;
    this.moves = false;
    this.heard.forEach((hear) => hear());
  }
}

/** Past an end, the further it is pulled the less it gives: how far the finger is, and how far the page comes. */
const GIVES = [[0.2, 0.065], [0.5, 0.149], [1, 0.26]] as const;

/**
 * Where something lies that moves `wide` to the left with every page from `from` to `to`, beginning at `start`. Pulled
 * `before` its first or `after` its last page it only gives a little.
 */
export function along(at: Animated.Value, { from, to, wide, start = 0, before, after }: { from: number; to: number; wide: number; start?: number; before?: boolean; after?: boolean }) {
  const inputRange = [from];
  const outputRange = [start];
  if (to > from) {
    inputRange.push(to);
    outputRange.push(start - (to - from) * wide);
  }
  const end = outputRange[outputRange.length - 1];
  for (const [pull, give] of GIVES) {
    if (before) {
      inputRange.unshift(from - pull);
      outputRange.unshift(start + give * wide);
    }
    if (after) {
      inputRange.push(to + pull);
      outputRange.push(end - give * wide);
    }
  }
  if (inputRange.length === 1) {
    inputRange.push(from + 1);
    outputRange.push(start);
  }
  return at.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
}
