import type { HomeOptions } from '../settings/homeOptions';
import { storedOptions } from '../settings/stored';

type Movement = HomeOptions['movement'];

/** Settings → Movement and touch → Movement: how fast everything goes, against the way it was made. */
const PACE: Record<Movement, number> = { softest: 0.64, soft: 0.85, quick: 1.4 };
let now: number | undefined;

/** Read once, then told of every change: it is asked for with each movement. */
const pace = () => (now ??= PACE[storedOptions().movement]);
export const setPace = (movement: Movement) => {
  now = PACE[movement];
};

/** How firmly a spring draws. */
export const firm = (pull: number) => pull * pace();
/** How long something takes, in ms. */
export const paced = (ms: number) => Math.round(ms / pace());
/** A spring with the same swing, there sooner or later. */
export const atPace = <T extends { stiffness: number; damping: number }>(spring: T): T => ({ ...spring, stiffness: spring.stiffness * pace() ** 2, damping: spring.damping * pace() });
