/** The glass of the Control Center. The owner sets how see-through it is: 0 clearest, 1 most frosted. */
export const GLASS_DEFAULT = 0.5;

const white = (alpha: number) => `rgba(255,255,255,${alpha.toFixed(2)})`;

export const readGlass = (saved: unknown) => (typeof saved === 'number' && saved >= 0 && saved <= 1 ? saved : GLASS_DEFAULT);

/** A pane of glass: a milky fill, a thin edge and light caught along the top. */
export function glass(strength: number) {
  return {
    backgroundColor: white(0.04 + strength * 0.3),
    borderWidth: 1,
    borderColor: white(0.24),
    boxShadow: 'inset 0px 1.5px 1px rgba(255,255,255,0.55)',
  } as const;
}

/** Crystal glass, for the light Notification Center: clear panes with a bright edge and a soft shadow under them. */
export function crystal(strength: number) {
  return {
    backgroundColor: white(0.15 + strength * 0.55),
    borderWidth: 1.5,
    borderColor: white(0.95),
    boxShadow: '0px 6px 18px rgba(90,74,138,0.16), inset 0px 2px 3px rgba(255,255,255,0.95), inset 0px -8px 14px rgba(255,255,255,0.35)',
  } as const;
}
