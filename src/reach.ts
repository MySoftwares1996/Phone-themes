import { useEffect, useSyncExternalStore } from 'react';
import { Animated, AppState } from 'react-native';

import { reduceMotion } from './design/motionPrefs';
import { atPace } from './design/pace';
import { motion } from './design/tokens';
import { readKept } from './settings/kept';

/** How far (share of the screen) the home screen comes down to the thumb. */
const FAR = 0.4;
/** From here down (share of the screen) a swipe down means the page, not a panel: the bottom icons and Search. */
const FROM = 0.78;
/** The finger starts low and has little way to go: the page goes faster than it. */
const AHEAD = 2.2;
const ENOUGH = 22;

const heard = new Set<() => void>();

/** One-hand pull: a swipe down on the bottom icons brings the top of the home screen down to the thumb. */
class Reach {
  readonly y = new Animated.Value(0);
  open = false;
  private height = 800;
  private from = 0;

  get far() {
    return Math.round(this.height * FAR);
  }

  setHeight(height: number) {
    if (height === this.height) return;
    this.height = height;
    this.shut();
  }

  /** Whether a swipe that began at `y` is for the page. */
  takes(y: number, down: boolean) {
    if (this.open) return !down;
    return down && this.height > 500 && y > this.height * FROM && readKept('oneHandPull') !== 'off';
  }

  track(dy: number) {
    this.from = this.open ? this.far : 0;
    this.y.setValue(Math.max(0, Math.min(this.far, this.from + dy * (this.open ? 1.4 : AHEAD))));
  }

  release(dy: number, vy: number) {
    this.settle(this.open ? !(dy < -ENOUGH || vy < -0.2) : dy > ENOUGH || vy > 0.25, vy);
  }

  settle(open: boolean, velocity = 0) {
    this.tell(open);
    this.y.stopAnimation();
    if (reduceMotion()) return this.y.setValue(open ? this.far : 0);
    Animated.spring(this.y, { toValue: open ? this.far : 0, velocity, overshootClamping: true, ...atPace(motion.sheet), useNativeDriver: true }).start();
  }

  /** Back in its place at once: nobody is looking. */
  shut() {
    this.y.stopAnimation();
    this.y.setValue(0);
    this.tell(false);
  }

  private tell(open: boolean) {
    if (open === this.open) return;
    this.open = open;
    heard.forEach((l) => l());
  }
}

export const reach = new Reach();
const subscribe = (l: () => void) => {
  heard.add(l);
  return () => void heard.delete(l);
};
export const useReachOpen = () => useSyncExternalStore(subscribe, () => reach.open);

/** Gone with the home screen: after an app the page stands in its place again. */
export function useReachGoes() {
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s !== 'active' && reach.open && reach.shut());
    return () => sub.remove();
  }, []);
}
