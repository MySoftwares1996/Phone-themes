import type { ReactNode } from 'react';
import { Animated, AppState } from 'react-native';

import { LauncherKit } from '../modules/launcher-kit';
import { reduceMotion } from './design/motionPrefs';
import { paced } from './design/pace';
import { RESTS_PART, soft } from './design/soft';
import { storedOptions } from './settings/stored';
import type { Place } from './startApp';

/** An icon that was tapped: what it looks like, and where it lies on the screen. */
export type Lifted = { place: Place; node: ReactNode };

/** How firmly the icon and the home screen are drawn as an app opens, and on the way back. */
const LIFTS = 24;
const RETURNS = 9;
/**
 * The app is asked for this long after the tap (ms). Android halts every movement here the moment it is asked, and would
 * catch the icon half way up; this is as long as the finger takes to leave the glass.
 */
const FIRST_MS = 130;
/** A second tap this soon after is the same one. */
const SAME_MS = 450;
/** No app has come by then. */
const NOTHING_CAME_MS = 1500;

/**
 * An app opens from the home screen: the icon that was tapped comes up towards the eye, all the rest steps back and grows a
 * little darker. Coming home again, it all comes forward and the icon settles into its place. (The way of the app itself is
 * Android's affair: Launching.kt.) `TakeOff` draws it; without that nothing is held up.
 */
class Stage {
  /** 0: the home screen as it is; 1: stepped back. */
  readonly away = new Animated.Value(0);
  lifted: Lifted | null = null;
  private shown = false;
  private gone = false;
  private began = 0;
  private readonly heard = new Set<() => void>();

  readonly subscribe = (hear: () => void) => {
    this.heard.add(hear);
    return () => void this.heard.delete(hear);
  };
  readonly now = () => this.lifted;

  private lift(lifted: Lifted | null) {
    this.lifted = lifted;
    this.heard.forEach((hear) => hear());
  }

  /** Newer apps let the page of the app grow out of the icon themselves, over a picture of the home screen. */
  private get itself() {
    return !!LauncherKit?.openRecents;
  }

  show() {
    this.shown = true;
    const sub = AppState.addEventListener('change', (state) => {
      if (!this.gone) return;
      if (state === 'active') this.back();
      // Out of sight by now: it stands back when the home screen is seen again.
      else if (this.itself) this.away.setValue(1);
    });
    return () => {
      this.shown = false;
      sub.remove();
    };
  }

  open(start: () => void, lifted?: Lifted) {
    if (!this.shown || reduceMotion() || storedOptions().appsOpen === 'phone') return start();
    const now = Date.now();
    if (now - this.began >= 0 && now - this.began < SAME_MS) return;
    this.began = now;
    this.gone = true;
    setTimeout(() => this.gone && AppState.currentState === 'active' && this.back(), NOTHING_CAME_MS);
    if (this.itself) return start();
    this.lift(lifted ?? null);
    Animated.spring(this.away, { ...soft(LIFTS), ...RESTS_PART, toValue: 1 }).start();
    setTimeout(start, paced(FIRST_MS));
  }

  private back() {
    this.gone = false;
    Animated.spring(this.away, { ...soft(RETURNS), ...RESTS_PART, toValue: 0 }).start(({ finished }) => finished && !this.gone && this.lift(null));
  }
}

export const stage = new Stage();
export const takeOff = (start: () => void, lifted?: Lifted) => stage.open(start, lifted);

const from = (still: number, back: number) => stage.away.interpolate({ inputRange: [0, 1], outputRange: [still, back], extrapolate: 'clamp' });
/** What the home screen does meanwhile. Each on a view of its own: another movement on the same view would disturb it. */
export const stepped = {
  icons: { opacity: from(1, 0.55), transform: [{ scale: from(1, 0.92) }] },
  wallpaper: { transform: [{ scale: from(1, 1.07) }] },
  shade: { opacity: from(0, 0.32) },
  lifted: { opacity: stage.away.interpolate({ inputRange: [0, 0.2], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ scale: from(1, 1.42) }] },
};
