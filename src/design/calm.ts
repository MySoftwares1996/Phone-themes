/** By then a screen that is just coming, or going, has come to rest. */
const CALM_MS = 700;

/**
 * For what the home screen reads again whenever it is in front. It hears of that at the very moment a centre is pulled down
 * over it too, or it is come back to, and all of it was read and drawn before the first picture of what the person is
 * waiting for. Gives back how to call it off.
 */
export function whenCalm(run: () => void) {
  const id = setTimeout(run, CALM_MS);
  return () => clearTimeout(id);
}
