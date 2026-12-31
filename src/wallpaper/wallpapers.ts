/**
 * The app's own wallpapers, for the home screen and the lock screen: drawn for it, in the manner of an iPhone's.
 * Each is two pictures that fit together. The clock sits on the back one, and the front one passes over the clock's foot.
 */
export type Wallpaper = {
  id: string;
  name: string;
  family: 'glass' | 'petals' | 'waves';
  /** Its colours from the top down: there before the picture is, and where a picture will not do. */
  colors: readonly [string, string, string];
  /** The colours seen in it, as places on the colour circle, the most there is first: the clock takes its colours from them. */
  hues: readonly number[];
  back: number;
  front: number;
  /** The top of the front with only a breath of its shadow, to lie over the clock: the whole shadow put out the clock's foot. */
  edge: number;
  /** Both together, small, for lists. */
  small: number;
  /** Where the front picture begins (it is cut to its own top), in picture widths. */
  cut: number;
  /** The front's highest point behind the clock, in picture widths. */
  crest: number;
  /** How much of the clock's height it may cover there: a slender tip may cover more than a wide edge. */
  over: number;
  /** How much the home screen darkens it, so that white names stay readable on it. */
  shade: number;
};

/** Every picture is this many times as tall as it is wide: taller than the phone, so that it can slide to meet the clock. */
export const PICTURE_TALL = 2.6;

/** How far the `edge` picture reaches below the crest, in picture widths: past the clock's foot, wherever that is. */
export const EDGE_BELOW = 0.3;

export const WALLPAPERS: Wallpaper[] = [
  {
    id: 'waves-dusk',
    name: 'Dusk',
    family: 'waves',
    colors: ['#2D0F3B', '#8A3754', '#D2A159'],
    hues: [27, 282, 345],
    back: require('../../assets/wallpapers/dusk-back.webp'),
    front: require('../../assets/wallpapers/dusk-front.webp'),
    edge: require('../../assets/wallpapers/dusk-edge.webp'),
    small: require('../../assets/wallpapers/dusk-small.webp'),
    cut: 0.0389,
    crest: 0.8398,
    over: 0.3,
    shade: 0.14,
  },
  {
    id: 'waves-lagoon',
    name: 'Lagoon',
    family: 'waves',
    colors: ['#0A2B39', '#37908B', '#658EE3'],
    hues: [210],
    back: require('../../assets/wallpapers/lagoon-back.webp'),
    front: require('../../assets/wallpapers/lagoon-front.webp'),
    edge: require('../../assets/wallpapers/lagoon-edge.webp'),
    small: require('../../assets/wallpapers/lagoon-small.webp'),
    cut: 0.2704,
    crest: 0.9435,
    over: 0.3,
    shade: 0.12,
  },
  {
    id: 'waves-berry',
    name: 'Berry',
    family: 'waves',
    colors: ['#1C1647', '#8A3C98', '#E57381'],
    hues: [342, 259],
    back: require('../../assets/wallpapers/berry-back.webp'),
    front: require('../../assets/wallpapers/berry-front.webp'),
    edge: require('../../assets/wallpapers/berry-edge.webp'),
    small: require('../../assets/wallpapers/berry-small.webp'),
    cut: 0.2704,
    crest: 0.9435,
    over: 0.3,
    shade: 0.12,
  },
  {
    id: 'waves-moonlight',
    name: 'Moonlight',
    family: 'waves',
    colors: ['#060B1B', '#223A66', '#6599C9'],
    hues: [214],
    back: require('../../assets/wallpapers/moonlight-back.webp'),
    front: require('../../assets/wallpapers/moonlight-front.webp'),
    edge: require('../../assets/wallpapers/moonlight-edge.webp'),
    small: require('../../assets/wallpapers/moonlight-small.webp'),
    cut: 0.2852,
    crest: 0.9472,
    over: 0.3,
    shade: 0.1,
  },
  {
    id: 'petals-rose',
    name: 'Rose',
    family: 'petals',
    colors: ['#2D0819', '#B66985', '#D0648C'],
    hues: [337],
    back: require('../../assets/wallpapers/rose-back.webp'),
    front: require('../../assets/wallpapers/rose-front.webp'),
    edge: require('../../assets/wallpapers/rose-edge.webp'),
    small: require('../../assets/wallpapers/rose-small.webp'),
    cut: 0.3704,
    crest: 0.7926,
    over: 0.32,
    shade: 0.14,
  },
  {
    id: 'petals-marigold',
    name: 'Marigold',
    family: 'petals',
    colors: ['#2E1A05', '#C5A955', '#CE8421'],
    hues: [39],
    back: require('../../assets/wallpapers/marigold-back.webp'),
    front: require('../../assets/wallpapers/marigold-front.webp'),
    edge: require('../../assets/wallpapers/marigold-edge.webp'),
    small: require('../../assets/wallpapers/marigold-small.webp'),
    cut: 0.2185,
    crest: 0.8926,
    over: 0.32,
    shade: 0.18,
  },
  {
    id: 'glass-emerald',
    name: 'Emerald',
    family: 'glass',
    colors: ['#022417', '#277F5A', '#021E13'],
    hues: [155],
    back: require('../../assets/wallpapers/emerald-back.webp'),
    front: require('../../assets/wallpapers/emerald-front.webp'),
    edge: require('../../assets/wallpapers/emerald-edge.webp'),
    small: require('../../assets/wallpapers/emerald-small.webp'),
    cut: 0.2889,
    crest: 0.7278,
    over: 0.36,
    shade: 0.04,
  },
  {
    id: 'glass-copper',
    name: 'Copper',
    family: 'glass',
    colors: ['#54240C', '#984F24', '#381606'],
    hues: [21],
    back: require('../../assets/wallpapers/copper-back.webp'),
    front: require('../../assets/wallpapers/copper-front.webp'),
    edge: require('../../assets/wallpapers/copper-edge.webp'),
    small: require('../../assets/wallpapers/copper-small.webp'),
    cut: 0.4722,
    crest: 0.8157,
    over: 0.36,
    shade: 0.04,
  },
  {
    id: 'glass-burgundy',
    name: 'Burgundy',
    family: 'glass',
    colors: ['#3C0811', '#97282E', '#7D1524'],
    hues: [354],
    back: require('../../assets/wallpapers/burgundy-back.webp'),
    front: require('../../assets/wallpapers/burgundy-front.webp'),
    edge: require('../../assets/wallpapers/burgundy-edge.webp'),
    small: require('../../assets/wallpapers/burgundy-small.webp'),
    cut: 0.3963,
    crest: 0.8278,
    over: 0.36,
    shade: 0.04,
  },
  {
    id: 'glass-glacier',
    name: 'Glacier',
    family: 'glass',
    colors: ['#0A273F', '#3C7AA4', '#377CAA'],
    hues: [204],
    back: require('../../assets/wallpapers/glacier-back.webp'),
    front: require('../../assets/wallpapers/glacier-front.webp'),
    edge: require('../../assets/wallpapers/glacier-edge.webp'),
    small: require('../../assets/wallpapers/glacier-small.webp'),
    cut: 0.4037,
    crest: 0.8398,
    over: 0.36,
    shade: 0.08,
  },
  {
    id: 'glass-silver',
    name: 'Silver',
    family: 'glass',
    colors: ['#303338', '#7C8189', '#646971'],
    hues: [215],
    back: require('../../assets/wallpapers/silver-back.webp'),
    front: require('../../assets/wallpapers/silver-front.webp'),
    edge: require('../../assets/wallpapers/silver-edge.webp'),
    small: require('../../assets/wallpapers/silver-small.webp'),
    cut: 0.3963,
    crest: 0.8278,
    over: 0.36,
    shade: 0.12,
  },
  {
    id: 'glass-black',
    name: 'Black',
    family: 'glass',
    colors: ['#090B10', '#404652', '#4E5563'],
    hues: [220],
    back: require('../../assets/wallpapers/black-back.webp'),
    front: require('../../assets/wallpapers/black-front.webp'),
    edge: require('../../assets/wallpapers/black-edge.webp'),
    small: require('../../assets/wallpapers/black-small.webp'),
    cut: 0.5463,
    crest: 0.8806,
    over: 0.15,
    shade: 0,
  },
  {
    id: 'petals-coral',
    name: 'Coral',
    family: 'petals',
    colors: ['#2D0917', '#AB5D4D', '#D05159'],
    hues: [4],
    back: require('../../assets/wallpapers/coral-back.webp'),
    front: require('../../assets/wallpapers/coral-front.webp'),
    edge: require('../../assets/wallpapers/coral-edge.webp'),
    small: require('../../assets/wallpapers/coral-small.webp'),
    cut: 0.1296,
    crest: 0.8611,
    over: 0.32,
    shade: 0.1,
  },
  {
    id: 'petals-violet',
    name: 'Violet',
    family: 'petals',
    colors: ['#23193D', '#8F6BBE', '#6840BF'],
    hues: [262],
    back: require('../../assets/wallpapers/violet-back.webp'),
    front: require('../../assets/wallpapers/violet-front.webp'),
    edge: require('../../assets/wallpapers/violet-edge.webp'),
    small: require('../../assets/wallpapers/violet-small.webp'),
    cut: 0.0944,
    crest: 0.8407,
    over: 0.32,
    shade: 0.1,
  },
  {
    id: 'petals-ocean',
    name: 'Ocean',
    family: 'petals',
    colors: ['#04112C', '#477EAA', '#3479CF'],
    hues: [211],
    back: require('../../assets/wallpapers/ocean-back.webp'),
    front: require('../../assets/wallpapers/ocean-front.webp'),
    edge: require('../../assets/wallpapers/ocean-edge.webp'),
    small: require('../../assets/wallpapers/ocean-small.webp'),
    cut: 0.1296,
    crest: 0.8611,
    over: 0.32,
    shade: 0.1,
  },
  {
    id: 'petals-fern',
    name: 'Fern',
    family: 'petals',
    colors: ['#284233', '#629C7A', '#3D9E73'],
    hues: [149],
    back: require('../../assets/wallpapers/fern-back.webp'),
    front: require('../../assets/wallpapers/fern-front.webp'),
    edge: require('../../assets/wallpapers/fern-edge.webp'),
    small: require('../../assets/wallpapers/fern-small.webp'),
    cut: 0.0833,
    crest: 0.8204,
    over: 0.32,
    shade: 0.12,
  },
  {
    id: 'petals-dawn',
    name: 'Dawn',
    family: 'petals',
    colors: ['#66465A', '#C09B7A', '#CA826E'],
    hues: [23, 315],
    back: require('../../assets/wallpapers/dawn-back.webp'),
    front: require('../../assets/wallpapers/dawn-front.webp'),
    edge: require('../../assets/wallpapers/dawn-edge.webp'),
    small: require('../../assets/wallpapers/dawn-small.webp'),
    cut: 0.0944,
    crest: 0.8407,
    over: 0.32,
    shade: 0.16,
  },
  {
    id: 'petals-night',
    name: 'Night',
    family: 'petals',
    colors: ['#25292F', '#606876', '#454E5E'],
    hues: [218],
    back: require('../../assets/wallpapers/night-back.webp'),
    front: require('../../assets/wallpapers/night-front.webp'),
    edge: require('../../assets/wallpapers/night-edge.webp'),
    small: require('../../assets/wallpapers/night-small.webp'),
    cut: 0.0833,
    crest: 0.8204,
    over: 0.32,
    shade: 0.08,
  },
];

export const wallpaperById = (id: string): Wallpaper | undefined => WALLPAPERS.find((w) => w.id === id);
/** The one the app comes with. */
const FIRST = wallpaperById('glass-burgundy')!;

/** Choices that are not one picture: another one each hour, or one for each part of the day. */
export const CHANGING = [
  { id: 'day', name: 'Day and night', icon: 'partly-sunny' },
  { id: 'shuffle', name: 'New every hour', icon: 'shuffle' },
] as const;

/** The scenes that came before this set, and the picture nearest to each. */
const BEFORE: Record<string, string> = {
  ripples: 'glass-burgundy',
  aurora: 'petals-fern',
  'aurora-violet': 'petals-violet',
  bloom: 'petals-coral',
  'bloom-citrus': 'petals-dawn',
  horizon: 'glass-black',
  'horizon-nova': 'petals-violet',
  'peaks-dusk': 'petals-coral',
  'peaks-alpine': 'glass-glacier',
  dunes: 'glass-silver',
};

/** A saved choice, made good: a picture of today's set, a changing one, or null for anything else. */
export function readChoice(saved: unknown): string | null {
  if (typeof saved !== 'string') return null;
  const id = Object.prototype.hasOwnProperty.call(BEFORE, saved) ? BEFORE[saved] : saved;
  return wallpaperById(id) || CHANGING.some((c) => c.id === id) ? id : null;
}

export type DayPart = 'morning' | 'day' | 'evening' | 'night';
export function dayPart(now: Date): DayPart {
  const h = now.getHours();
  return h >= 5 && h < 11 ? 'morning' : h >= 11 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'evening' : 'night';
}
const THROUGH_THE_DAY: Record<DayPart, string> = { morning: 'petals-dawn', day: 'petals-ocean', evening: 'petals-coral', night: 'glass-black' };

/** The phone's own clock as a number: a new hour or day begins where it does on the wall, in India on the half hour too. */
export const localMs = (now: Date) => now.getTime() - now.getTimezoneOffset() * 60_000;

/** The picture a choice stands for now. */
export function pictureOf(choice: string, now: Date = new Date()): Wallpaper {
  if (choice === 'shuffle') return WALLPAPERS[Math.floor(localMs(now) / 3_600_000) % WALLPAPERS.length];
  return wallpaperById(choice === 'day' ? THROUGH_THE_DAY[dayPart(now)] : choice) ?? FIRST;
}

/** A little more than the screen, so that the edges stay out of sight while the picture drifts. */
const SPARE = 6;
const WIDER = 1.04;
/** The most of the clock's height that the front may cover: more, and the time was hard to read. */
const MOST_OVER = 0.24;
/** The most a picture is enlarged so that its front reaches down to a clock further down the screen. */
const LARGEST = 1.45;

/**
 * Where a picture lies on a screen: wide enough to cover it, and slid up or down so that the front's highest point
 * meets the clock's foot; for a clock further down it is larger as well. `meets`: the front may be drawn over the clock.
 * With one too far down even for that it may not, or the time would be behind it. With no clock it hangs in the middle.
 */
export function placeOf(w: Pick<Wallpaper, 'crest' | 'over'>, width: number, height: number, clock?: { top: number; foot: number } | null) {
  const least = Math.max(width * WIDER, (height + SPARE * 2) / PICTURE_TALL);
  const line = clock ? clock.foot - (clock.foot - clock.top) * Math.min(w.over, MOST_OVER) : 0;
  const wide = clock ? Math.min(least * LARGEST, Math.max(least, (line + SPARE) / w.crest)) : least;
  const tall = wide * PICTURE_TALL;
  const want = clock ? line - w.crest * wide : (height - tall) / 2;
  const top = Math.min(-SPARE, Math.max(height - tall + SPARE, want));
  return { width: wide, height: tall, left: (width - wide) / 2, top, meets: !!clock && top + w.crest * wide >= line - 2 };
}

const deep = (hex: string, alpha: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${[n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v * 0.66)).join(',')},${alpha})`;
};
export type Glow = readonly [string, string, string];
/** The App Library's own colours over the blurred home screen, taken from the wallpaper so that the two belong together. */
export const glowOf = (w: Pick<Wallpaper, 'colors'>): Glow => [deep(w.colors[1], 0.6), deep(w.colors[0], 0.68), deep(w.colors[2], 0.55)];
/** Over a photo of one's own: smoky glass, which lets the photo's colours through. */
export const PHOTO_GLOW: Glow = ['rgba(54,60,78,0.5)', 'rgba(20,24,36,0.62)', 'rgba(46,52,72,0.46)'];
