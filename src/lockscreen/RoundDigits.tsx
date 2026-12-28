import { useId } from 'react';
import Svg, { Circle, Defs, G, LinearGradient, Mask, Path, Rect, Stop } from 'react-native-svg';

/**
 * Thick rounded digits, as an iPhone’s clock has them, drawn as lines so that they look the same
 * whatever font the phone itself is set to. Each digit sits in a box 60 wide and 100 tall.
 */
const DIGITS = [
  'M30 10C14 10 10 28 10 50S14 90 30 90S50 72 50 50S46 10 30 10Z',
  'M14 27L37 11V90',
  'M11 30C11 3 49 3 49 30C49 47 31 58 12 90H55',
  'M11 21C21 3 49 6 48 28C48 42 37 48 24 48C38 48 50 55 50 69C50 93 20 98 8 78',
  'M40 90V10L9 68H55',
  'M50 10H18L14 50C26 39 50 43 50 66C50 92 20 98 9 80',
  'M47 14C25 6 10 36 10 64C10 81 19 90 30 90C42 90 50 81 50 69C50 57 42 49 31 49C20 49 12 56 11 66',
  'M8 10H50L23 90',
  'M30 48C19 48 13 40 13 29S20 10 30 10S47 18 47 29S41 48 30 48C18 48 10 57 10 69S19 90 30 90S50 81 50 69S42 48 30 48Z',
  'M13 86C35 94 50 64 50 36C50 19 41 10 30 10C18 10 10 19 10 31C10 43 18 51 29 51C40 51 48 44 49 34',
];
const DIGIT = 74;
/** The iPhone's figures are a little wider than they are drawn here. */
const WIDEN = 1.12;
const COLON = 38;

/**
 * `text` ("4:02") at most `height` tall and `maxWidth` wide, as figures of clear glass: the wallpaper shows through
 * them, a light edge runs round each and a shine lies on top. `clarity` (0 clearest, to 1) is how solid the glass is.
 */
export function RoundDigits({ text, height, maxWidth, color, clarity }: { text: string; height: number; maxWidth: number; color: string; clarity: number }) {
  // Each clock drawn has its own names for its mask and shine.
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const chars = [...text];
  const starts: number[] = [];
  let wide = 0;
  for (const c of chars) {
    starts.push(wide);
    wide += c === ':' ? COLON : DIGIT;
  }
  const scale = Math.min(height / 100, maxWidth / (wide * WIDEN));
  const figures = (stroke: string, width: number) =>
    chars.map((c, i) =>
      c === ':' ? (
        [34, 74].map((y) => <Circle key={`${i}-${y}`} cx={starts[i] + COLON / 2} cy={y} r={width / 2 + 0.5} fill={stroke} />)
      ) : (
        <Path key={i} d={DIGITS[Number(c)] ?? ''} x={starts[i] + 8} fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
      ),
    );
  const box = { x: -10, y: -10, width: wide + 20, height: 120 };
  return (
    <Svg preserveAspectRatio="none" width={wide * scale * WIDEN} height={104 * scale} viewBox={`0 -2 ${wide} 104`} style={{ alignSelf: 'center' }}>
      <Defs>
        {/* Only the rim of each figure: the figure, less its inside. */}
        <Mask id={`rim${id}`} maskUnits="userSpaceOnUse" {...box}>
          {figures('#FFFFFF', 19)}
          {figures('#000000', 15.5)}
        </Mask>
        <LinearGradient id={`shine${id}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.95" />
          <Stop offset="0.45" stopColor={color} stopOpacity="0.55" />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0.85" />
        </LinearGradient>
      </Defs>
      {/* The glass itself, see-through. */}
      <G opacity={0.16 + clarity * 0.5}>{figures(color, 17)}</G>
      <Rect {...box} fill={`url(#shine${id})`} mask={`url(#rim${id})`} />
    </Svg>
  );
}
