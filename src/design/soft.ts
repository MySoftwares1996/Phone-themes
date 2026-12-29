import { Animated } from 'react-native';

import { reduceMotion } from './motionPrefs';
import { firm, paced } from './pace';

/**
 * How things move here: drawn to their place by a spring that never swings past it. It gathers speed and loses it again,
 * where a timed movement sets off at full speed; and the phone works it out for every single picture it shows (120 a
 * second), a timed one only for 60. `pull` is how firmly: 14 is there in a third of a second, 10 in half a second (with
 * the speed chosen under Settings → Movement and touch, more or less than that).
 */
export function soft(pull: number) {
  const draws = firm(pull);
  return { stiffness: draws * draws, damping: draws * 2, mass: 1, useNativeDriver: true } as const;
}

/** Near enough to its place: for something counted in dp, and for something that goes from 0 to 1. */
export const RESTS = { restDisplacementThreshold: 0.15, restSpeedThreshold: 3 } as const;
export const RESTS_PART = { restDisplacementThreshold: 0.004, restSpeedThreshold: 0.05 } as const;

/**
 * Something that lies in one place and glides to another. Sent on while it is still on its way it keeps its speed: the
 * phone moves it by itself and does not say how fast, but such a spring can be worked out.
 */
export class Glide {
  readonly value: Animated.Value;
  /** Where it lies, or is going. */
  goal: number;
  private from: number;
  private speed = 0;
  private began = 0;
  /** How firmly it is drawn on the way it is on. */
  private draws = 0;
  /** The phone moves it by itself from then on. */
  private moved = false;

  /** `rests`: how near to its goal is near enough, by what is counted (dp, or a part of 1). */
  constructor(at: number, private pull: number, private readonly rests: typeof RESTS | typeof RESTS_PART = RESTS) {
    this.value = new Animated.Value(at);
    this.goal = this.from = at;
  }

  /** There at once. */
  put(at: number) {
    this.goal = this.from = at;
    this.speed = 0;
    // Told the short way, only the phone would know where it lies now, and a finger on it would be looked for elsewhere.
    if (this.moved) Animated.timing(this.value, { toValue: at, duration: 0, useNativeDriver: true }).start();
    else this.value.setValue(at);
  }

  /** `wait`: how long it stays before it sets off, in ms; nothing for one that is moving already. `pull`: how firmly from now on. */
  to(goal: number, wait = 0, pull = this.pull) {
    if (goal === this.goal) return;
    const now = Date.now();
    const [at, speed] = this.now(now);
    const delay = Math.abs(speed) > 4 ? 0 : wait;
    this.from = at;
    this.speed = speed;
    this.goal = goal;
    this.pull = pull;
    this.draws = firm(pull);
    this.began = now + delay;
    this.moved = true;
    // Stopped first: started over a spring that still runs, the new one takes that one's first speed and not this.
    this.value.stopAnimation();
    Animated.spring(this.value, { ...soft(this.pull), ...this.rests, toValue: goal, velocity: speed, delay }).start();
  }

  /** Where it is at this moment. */
  where() {
    return this.now(Date.now())[0];
  }

  private now(time: number): [at: number, speed: number] {
    const t = (time - this.began) / 1000;
    if (t <= 0) return [this.from, this.speed];
    const a = this.from - this.goal;
    const b = this.speed + this.draws * a;
    const left = Math.exp(-this.draws * t);
    return [this.goal + (a + b * t) * left, (b - this.draws * (a + b * t)) * left];
  }
}

/** What gets shorter does so once that which was at its end has nearly gone (ms). */
const SHORTER_MS = 260;

/**
 * How tall a list is. It gets shorter softly, with all that lies below it, and a page that stood at its end comes down
 * along with it. (React Native's own LayoutAnimation is switched off on Android: with it, this would be a jump.) Laid out
 * anew for every picture, which the phone does not do by itself: for one thing at a time, and a short way.
 */
export class Tall {
  readonly value: Animated.Value;
  private goal = 0;
  private told = false;
  private shorter: ReturnType<typeof setTimeout> | undefined;

  /** `about`: how tall it will be, near enough, until it is told. */
  constructor(about = 0) {
    this.value = new Animated.Value(about);
  }

  /**
   * `grows`: softly taller too. Else at once, for a list that must have the room before what comes is there, and a page
   * that is to go that far.
   */
  to(goal: number, grows = false) {
    if (!this.told) {
      this.told = true;
      this.goal = goal;
      return this.value.setValue(goal);
    }
    if (goal === this.goal) return;
    const [shorter, first] = [goal < this.goal, this.goal === 0];
    this.goal = goal;
    clearTimeout(this.shorter);
    // Sent on while it still shrinks, it goes on with the speed it has.
    const go = () => Animated.spring(this.value, { ...soft(11), ...RESTS, useNativeDriver: false, toValue: goal }).start();
    if (shorter && !reduceMotion()) this.shorter = setTimeout(go, paced(SHORTER_MS));
    else if (grows && !first && !reduceMotion()) go();
    else this.value.stopAnimation((at) => (at > goal && !reduceMotion() ? go() : this.value.setValue(goal)));
  }

  stop() {
    clearTimeout(this.shorter);
    this.value.stopAnimation();
  }
}
