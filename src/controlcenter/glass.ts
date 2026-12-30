/** The glass of the Control Center. The owner sets how see-through it is: 0 clearest, 1 most frosted. */
export const GLASS_DEFAULT = 0.5;

const white = (alpha: number) => `rgba(255,255,255,${alpha.toFixed(2)})`;

export const readGlass = (saved: unknown) => (typeof saved === 'number' && saved >= 0 && saved <= 1 ? saved : GLASS_DEFAULT);

/** A pane of glass: a milky fill, and light that fades in along the top. No line round it. */
export function glass(strength: number) {
  return {
    backgroundColor: white(0.07 + strength * 0.3),
    boxShadow: 'inset 0px 2px 3px -1.5px rgba(255,255,255,0.27)',
  } as const;
}

/** Crystal glass, for the Notification Center's cards: milky, lit softly from above, with a wide faint shadow under them. */
export function crystal(strength: number) {
  return {
    backgroundColor: white(0.09 + strength * 0.2),
    boxShadow: '0px 12px 34px rgba(0,0,0,0.12), inset 0px 2px 3px -1.5px rgba(255,255,255,0.24)',
  } as const;
}
