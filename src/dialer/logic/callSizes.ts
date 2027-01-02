/** The call page without the bars at its top and foot, in dp. */
export interface CallPage {
  width: number;
  height: number;
  /** Settings > Calls > Larger buttons. */
  big: boolean;
  /** How much larger than usual the phone writes (1: as usual). */
  letters: number;
}

const within = (v: number, least: number, most: number) => Math.min(most, Math.max(least, v));

/**
 * How large the parts of the call page are. Its six buttons stand three in a row on every phone: larger ones had asked for more than one
 * 359 wide has, so the third dropped into a row of its own and the buttons grew up to the name (the owner's picture of 2 Jan). They
 * also leave the name its room where the phone is low. On its side the name stands beside them.
 */
export function callSizes({width, height, big, letters}: CallPage) {
  const side = width > height;
  const low = side || height < 640;
  const wide = side ? width / 2 : width;
  const wish = big ? 84 : 72;

  // Three in a row, 12 away from the edges.
  const place = Math.min(wish + 38, Math.floor((wide - 24) / 3));
  const air = side ? 5 : low ? 6 : 11;
  const foot = side ? 4 : low ? 10 : 20;
  // Time, name, number and a second call's line, over a picture that is not too small, and clear of the buttons.
  const words = side ? 0 : 168 + 84 * letters;
  const rows = height - words - foot;
  const circle = within(Math.floor(rows / 2 - 7 - 17 * letters - 2 * air), side ? 40 : 52, Math.min(wish, place - 14));
  // The picture of whom it is with: what is left, and never larger than this.
  const face = side ? 96 : low ? 120 : 176;

  // The keypad, with End and Hide under it.
  const keyAir = side ? 4 : low ? 6 : 8;
  const end = Math.min(wish, side ? 52 : low ? 64 : 84);
  const keyFoot = side ? 8 : low ? 14 : 28;
  const over = side ? 0 : 44 + 82 * letters;
  const key = within(Math.floor((height - over - 10 - end - keyFoot) / 4) - 2 * keyAir, 40, Math.min(wish + 4, Math.floor((wide - 24) / 3) - 2 * keyAir));

  return {
    side,
    low,
    /** What one button takes of its row, and its circle. */
    place,
    circle,
    /** Free above and below each button, and under all of them. */
    air,
    foot,
    face,
    /** A key of the call keypad, what is free round it, "End" under it and what is free under that. */
    key,
    keyAir,
    end,
    keyFoot,
    /** "Decline" and "Accept" while it rings. */
    answer: Math.min(wish + 4, low ? 74 : 86),
  };
}
