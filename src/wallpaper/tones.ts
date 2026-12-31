import type { Pixels } from './smallPng';

/** The colour a picture is remembered by, as a place on the colour circle (0 to 360), or null where it has none: a grey one. */
export type Hue = number | null;

const WHITE = ['#FFFFFF'];
/** So little colour is grey. */
const GREY = 0.12;

function hueOf(r: number, g: number, b: number): { hue: number; strong: number; light: number } {
  const most = Math.max(r, g, b);
  const far = most - Math.min(r, g, b);
  const hue = !far ? 0 : most === r ? ((g - b) / far) % 6 : most === g ? (b - r) / far + 2 : (r - g) / far + 4;
  return { hue: (hue * 60 + 360) % 360, strong: most ? far / most : 0, light: most / 255 };
}

export function hueOfColor(hex: string): Hue {
  const n = parseInt(hex.slice(1), 16);
  const { hue, strong } = hueOf(n >> 16, (n >> 8) & 255, n & 255);
  return strong < GREY ? null : hue;
}

/**
 * The colours of a picture's strong places, the one there is most of first: at most three, well apart. None for a grey
 * picture. `undefined`: nothing is on it (yet).
 */
export function huesOfPixels({ width, height, data }: Pixels): number[] | undefined {
  const parts = Array.from({ length: 24 }, () => ({ much: 0, x: 0, y: 0 }));
  let seen = 0;
  let much = 0;
  for (let i = 0; i < width * height; i++) {
    const [r, g, b, a] = data.subarray(i * 4, i * 4 + 4);
    if (a < 200) continue;
    seen++;
    const { hue, strong, light } = hueOf(r, g, b);
    // What is nearly black has no colour to the eye, whatever its numbers say.
    const counts = strong * light;
    if (strong < GREY || light < 0.12) continue;
    much += counts;
    const part = parts[Math.floor(hue / 15) % 24];
    part.much += counts;
    part.x += counts * Math.cos((hue * Math.PI) / 180);
    part.y += counts * Math.sin((hue * Math.PI) / 180);
  }
  if (seen < (width * height) / 2) return undefined;
  if (much / seen < 0.04) return [];
  // Neighbours count together: one colour may lie on both sides of a line between two parts.
  const sum = (of: typeof parts) => of.reduce((n, p) => ({ much: n.much + p.much, x: n.x + p.x, y: n.y + p.y }));
  const groups = parts
    .map((_, i) => sum([parts[(i + 23) % 24], parts[i], parts[(i + 1) % 24]]))
    .filter((g) => g.much / seen > 0.01)
    .sort((a, b) => b.much - a.much)
    .map((g) => ((Math.atan2(g.y, g.x) * 180) / Math.PI + 360) % 360);
  const found: number[] = [];
  for (const hue of groups) {
    if (found.length < 3 && found.every((other) => Math.min(Math.abs(hue - other), 360 - Math.abs(hue - other)) >= 40)) found.push(hue);
  }
  return found;
}

function hex(hue: number, light: number, strong: number): string {
  const a = strong * Math.min(light, 1 - light);
  const part = (n: number) => {
    const k = (n + hue / 30) % 12;
    return Math.round(255 * (light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0');
  };
  return `#${part(0)}${part(8)}${part(4)}`.toUpperCase();
}

/** The clock's one colour for it, light enough to be read on any wallpaper: lighter above, stronger below. */
export const tonesOf = (hue: Hue): string[] => (hue === null ? WHITE : [hex(hue, 0.86, 0.85), hex(hue, 0.74, 0.75)]);

/** Its three colours. A picture with fewer takes the neighbours of its main one on the colour circle. */
export function manyTonesOf(hues: readonly number[]): string[] {
  if (!hues.length) return ['#FFFFFF', '#C9D3E6', '#FFFFFF'];
  const three = hues.slice(0, 3);
  while (three.length < 3) three.push(hues[0] + (three.length === 1 ? 55 : -55));
  return three.map((hue) => hex((hue + 360) % 360, 0.78, 0.9));
}
