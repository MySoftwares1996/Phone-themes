/**
 * One set of numbers for the whole interface ("Calm Pixel"): the same corner sizes, gaps, type sizes, touch targets
 * and motion everywhere, so screens made on different days still look like one app. Colours are not here: they come
 * from the wallpaper (src/pixel/md.ts).
 */

/** The 4-point grid: every gap and padding is one of these. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, huge: 32 } as const;

/** Corner sizes: chips and fields, cards and tiles, sheets and panels, and fully round. */
export const radius = { small: 12, medium: 20, large: 28, pill: 999 } as const;

/** Type scale (sp). Nothing is smaller than `label`: it stays readable at the phone's own font size. */
export const type = {
  /** The name of a whole screen (Settings, Widgets). */
  largeTitle: { fontSize: 32, lineHeight: 40, fontWeight: '700' },
  /** The name of a page inside it. */
  pageTitle: { fontSize: 22, lineHeight: 28, fontWeight: '600' },
  /** Dialogs, cards and groups. */
  title: { fontSize: 18, lineHeight: 24, fontWeight: '600' },
  /** Rows in a list, menus and text fields. */
  item: { fontSize: 16, lineHeight: 22, fontWeight: '500' },
  /** Buttons, chips and links. */
  button: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  /** The explanation under something. */
  body: { fontSize: 14, lineHeight: 20, fontWeight: '400' },
  /** App names and small captions. */
  label: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
} as const;

/** The app grid (dp): icons per row, the icon itself, and the space beside the grid and between its rows. */
export const appGrid = { columns: 5, icon: 56, pad: 12, gap: 18 } as const;

/** Smallest touch target (dp). */
export const touch = { min: 48 } as const;

/**
 * Motion, "Glide": a quick start and a long soft stop, as on an iPhone. `enter` for what arrives, `base` for what leaves
 * or moves over, `press` for buttons and switches, and one spring for sheets let go by the finger (no bounce).
 */
export const motion = {
  enter: 550,
  base: 420,
  press: 320,
  curve: [0.16, 1, 0.3, 1],
  sheet: { stiffness: 140, damping: 25, mass: 1 },
} as const;

/** Hit slop that lifts a smaller control to the minimum touch target on every side. */
export function hitSlopFor(size: number) {
  const extra = Math.max(0, Math.ceil((touch.min - size) / 2));
  return { top: extra, bottom: extra, left: extra, right: extra };
}
