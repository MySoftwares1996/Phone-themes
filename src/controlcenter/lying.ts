/** As wide as what stands in one column gets, in dp: on a screen that lies on its side (a film, a game) it stands in the middle. */
export const COLUMN = 460;
/** And the Control Center there, with its two halves beside each other. */
export const ACROSS = 780;

/** How wide a card is, on a screen that is this wide. */
export const columnOf = (width: number) => Math.min(width, COLUMN);
