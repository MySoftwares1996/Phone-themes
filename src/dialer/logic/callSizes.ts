/** The call page without the bars at its top and foot, in dp. */
export interface CallPage {
  width: number;
  height: number;
  /** Settings > Calls > Larger buttons. */
  big: boolean;
  /** How much larger than usual the phone writes (1: as usual). */
  letters: number;
}

/** The line to record a call, over the buttons. */
const RECORD = 34;
const within = (v: number, least: number, most: number) => Math.min(most, Math.max(least, v));

/**
 * How large the parts of the call page are. Its six buttons stand three in a row on every phone: larger ones had asked for more than one
 * 359 wide has, so the third dropped into a row of its own and the panel grew up to the name (the owner's picture of 2 Jan). They
 * also leave the name its room where the phone is low. On its side the name stands beside them.
 */
export function callSizes({width, height, big, letters}: CallPage) {
  const side = width > height;
  const low = side || height < 640;
  const wide = side ? width / 2 : width;
  const wish = big ? 82 : 70;

  // The panel stands 12 away from the edges and keeps 6 free inside.
  const place = Math.min(wish + 30, Math.floor((wide - 36) / 3));
  const air = low ? 6 : 10;
  const edge = low ? 8 : 14;
  const bar = low ? 50 : 60;
  const foot = side ? 8 : 16;
  // Name, number, state and a second call's line, under a picture that is not too small, and clear of the panel.
  const words = side ? 0 : 171 + 68 * letters;
  const rows = height - words - 2 * edge - RECORD - air - bar - foot;
  const circle = within(Math.floor(rows / 2 - 6 - 17 * letters - 2 * air), side ? 40 : 52, Math.min(wish, place - 14));

  // The keypad, with End and Hide under it.
  const keyAir = side ? 4 : low ? 6 : 8;
  const end = Math.min(wish + 4, side ? 52 : low ? 64 : 86);
  const keyFoot = side ? 8 : low ? 16 : 30;
  const over = side ? 0 : 88 + 77 * letters;
  const key = within(Math.floor((height - over - 8 - end - keyFoot) / 4) - 2 * keyAir, 40, Math.min(wish + 2, Math.floor((wide - 24) / 3) - 2 * keyAir));

  return {
    side,
    low,
    /** What one button takes of its row, and its circle. */
    place,
    circle,
    /** Free above and below each button, and above "End call". */
    air,
    /** Free inside the panel at its top and foot; the bar "End call"; free under the panel. */
    edge,
    bar,
    foot,
    /** A key of the call keypad, what is free round it, "End" under it and what is free under that. */
    key,
    keyAir,
    end,
    keyFoot,
    /** "Decline" and "Accept" while it rings. */
    answer: Math.min(wish + 4, low ? 74 : 86),
  };
}
