import { memo, useId } from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import type { ClockFinish, ClockFont } from './config';

type Glyph = [number, string, number[]][];
/** Each face is read when it is first drawn, and only then. Made by pending/preview/clock-styles/faces.py. */
const FACES: Record<ClockFont, () => unknown> = {
  // Our own lines, as in `figures.ts`; its letters are the soft face's.
  sleek: () => require('./faces/sleek.json'),
  classic: () => require('./faces/classic.json'),
  soft: () => require('./faces/soft.json'),
  tall: () => require('./faces/tall.json'),
  serif: () => require('./faces/serif.json'),
  wide: () => require('./faces/wide.json'),
  stencil: () => require('./faces/stencil.json'),
  slab: () => require('./faces/slab.json'),
  bubble: () => require('./faces/bubble.json'),
  deco: () => require('./faces/deco.json'),
  lines: () => require('./faces/lines.json'),
  tube: () => require('./faces/tube.json'),
  dots: () => require('./faces/dots.json'),
  swing: () => require('./faces/swing.json'),
  brush: () => require('./faces/brush.json'),
  hindi: () => require('./faces/hindi.json'),
  telugu: () => require('./faces/telugu.json'),
};

/**
 * The outline of `text` from x = 0, its figures 1000 tall; null when it has a sign no face knows. `w`: 0 light to
 * 1 heavy, where the face has both. Two of the faces have figures only, and take their letters from another.
 */
export function outline(face: ClockFont, text: string, w = 0.5): { d: string[]; wide: number } | null {
  // The tall face's figures are made for the clock: a "31" of them beside round letters looked like a mistake.
  const words = face === 'sleek' && /\p{L}/u.test(text);
  const glyphs = FACES[words ? 'soft' : face]() as Record<string, Glyph>;
  const d: string[] = [];
  let x = 0;
  for (const ch of text) {
    if (ch === ' ') {
      x += 330;
      d.push('');
      continue;
    }
    const g = glyphs[ch] ?? (FACES.soft() as Record<string, Glyph>)[ch];
    if (!g) return null;
    const [adv, cmds, a] = g[Math.min(g.length - 1, Math.round(w * (g.length - 1)))];
    let i = 0;
    let s = '';
    for (const c of cmds) {
      const n = c === 'Z' ? 0 : c === 'C' ? 3 : c === 'Q' ? 2 : 1;
      s += c;
      for (let k = 0; k < n; k++, i += 2) s += `${k ? ' ' : ''}${a[i] + Math.round(x)} ${a[i + 1]}`;
    }
    d.push(s);
    x += adv;
  }
  return { d, wide: x };
}

/** The light round a neon tube, from far to near: how wide, and how strong. */
const GLOW = [[230, 0.05], [170, 0.07], [115, 0.1], [70, 0.16], [34, 0.4]];

const WHITE = ['#FFFFFF'];

type Look = {
  face: ClockFont;
  text: string;
  /** How tall the figures are at most, and how wide it all is at most. */
  height: number;
  maxWidth: number;
  weight?: number;
  finish?: ClockFinish;
  colors?: string[];
  /** Each figure has a colour of its own, from the `from`th of them on; else they flow from top to bottom. */
  each?: boolean;
  from?: number;
  /** How solid glass is, 0 to 1. */
  clarity?: number;
  /** Narrow figures may be drawn out to `height`, up to so many times. */
  most?: number;
};

/** The size the words come out at. */
export function sizeOf(wide: number, { height, maxWidth, most = 1 }: Pick<Look, 'height' | 'maxWidth' | 'most'>) {
  const across = Math.min(height / 1000, maxWidth / wide);
  return { across, down: Math.min(height / 1000, across * most) };
}

/** Words or figures drawn as outlines. Nothing when it holds a sign that no face has (`outline`). */
export const Face = memo(function Face(look: Look) {
  const { face, text, weight, finish = 'solid', colors = WHITE, each = false, from = 0, clarity = 0.3 } = look;
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const made = outline(face, text, weight);
  if (!made) return null;
  // Room round it for the light, and below the line for a "g" or a comma. It takes no room in the layout.
  const pad = finish === 'neon' ? 130 : 90;
  const low = 260;
  const { across, down } = sizeOf(made.wide, look);
  const w = made.wide + 2 * pad;
  const h = 1000 + low + 2 * pad;
  const all = made.d.join('');
  const cut = text.includes(':') ? text.indexOf(':') : text.length;
  const first = made.d.slice(0, cut).join('');
  const rest = made.d.slice(cut).join('');
  const many = each && colors.length > 1;
  // Coloured glass is laid on thicker than white, or the colour is lost in the picture behind it.
  const body = colors.some((c) => c !== '#FFFFFF') ? 0.56 + clarity * 0.44 : 0.3 + clarity * 0.6;
  // One paint for all of it, or one to each sign: a ":" takes the colour of the figure after it.
  let figure = from;
  const signs = many ? [...text].map((ch) => colors[(ch === ':' ? figure : figure++) % colors.length]) : [];
  const paints = many ? colors.map((c) => [c]) : [colors];
  /** What is filled or drawn round in the paint: `d` is all of it, or (in "Two colours") the part that is coloured. */
  const inked = (start: number, d: string) =>
    many ? made.d.slice(start).map((one, i) => ({ d: one, at: colors.indexOf(signs[start + i]) })) : [{ d, at: 0 }];
  // White light round a white tube would not be seen.
  const glow = (c: string) => (c === '#FFFFFF' ? '#22CCFF' : c);
  const stops = (list: string[], alpha: (t: number) => number) =>
    (list.length === 1 ? [list[0], list[0], list[0]] : list).map((c, i, l) => <Stop key={i} offset={`${i / (l.length - 1)}`} stopColor={c} stopOpacity={`${alpha(i / (l.length - 1))}`} />);
  const fall = { gradientUnits: 'userSpaceOnUse' as const, x1: '0', y1: '0', x2: '0', y2: '1000' };
  // The light falls from the upper left; the far edge catches it again.
  const slant = { gradientUnits: 'userSpaceOnUse' as const, x1: '0', y1: '0', x2: `${made.wide}`, y2: '1000' };
  return (
    <View style={{ width: w * across, height: h * down, marginHorizontal: -pad * across, marginTop: -pad * down, marginBottom: (-pad - low) * down }}>
      <Svg width={w * across} height={h * down} viewBox={`${-pad} ${-pad} ${w} ${h}`} preserveAspectRatio="none">
        <Defs>
          {paints.map((list, k) => (
            <LinearGradient key={k} id={`f${k}${id}`} {...fall}>
              {finish === 'glass'
                ? stops(list, (t) => body + 0.22 * (2 * t - 1) ** 2 * (1 - clarity))
                : finish === 'fade'
                  ? stops(list, (t) => 1 - 0.86 * t ** 1.5)
                  : stops(list, () => 1)}
            </LinearGradient>
          ))}
          {finish === 'glass' && (
            <LinearGradient id={`r${id}`} {...slant}>
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity="1" />
              <Stop offset="0.3" stopColor="#FFFFFF" stopOpacity="0.5" />
              <Stop offset="0.62" stopColor="#FFFFFF" stopOpacity="0.34" />
              <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0.95" />
            </LinearGradient>
          )}
        </Defs>
        {finish === 'glass' ? (
          <>
            {inked(0, all).map((p, i) => <Path key={i} d={p.d} fill={`url(#f${p.at}${id})`} />)}
            {/* The rim lies on the edge itself. Wider bands cut to the shape with a clip path came out in loose pieces
                beside the figures on the owner's phone (screenshot of 31 Dec). */}
            <Path d={all} fill="none" stroke={`url(#r${id})`} strokeWidth={15} strokeLinejoin="round" />
          </>
        ) : finish === 'outline' ? (
          inked(0, all).map((p, i) => <Path key={i} d={p.d} fill="none" stroke={`url(#f${p.at}${id})`} strokeWidth={26} strokeLinejoin="round" />)
        ) : finish === 'neon' ? (
          <>
            {GLOW.map(([wide, o]) =>
              inked(0, all).map((p, i) => <Path key={`${wide} ${i}`} d={p.d} fill="none" stroke={glow(paints[p.at][0])} strokeOpacity={o} strokeWidth={wide} strokeLinejoin="round" />),
            )}
            <Path d={all} fill="#FFFFFF" />
          </>
        ) : finish === 'duo' ? (
          <>
            <Path d={first} fill="#FFFFFF" />
            {inked(cut, rest).map((p, i) => <Path key={i} d={p.d} fill={`url(#f${p.at}${id})`} />)}
          </>
        ) : (
          inked(0, all).map((p, i) => <Path key={i} d={p.d} fill={`url(#f${p.at}${id})`} />)
        )}
      </Svg>
    </View>
  );
});
