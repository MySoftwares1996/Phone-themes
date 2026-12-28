import { StyleSheet, View, type TextStyle } from 'react-native';
import Svg, { Text as SvgText } from 'react-native-svg';

import { Text } from '../design/systemFont';
import { GlassDigits, hasGlassDigits } from './GlassDigits';
import { RoundDigits } from './RoundDigits';
import { mix } from './mix';
import { COLORS, type ClockColor, type ClockFinish, type ClockFont, type ClockStyle, type ClockWeight } from './config';

export { mix };

/** Android's built-in families: no font files to download, so every style works offline and costs nothing. */
const FONT_STYLE: Record<ClockFont, TextStyle> = {
  bold: { fontWeight: '800', letterSpacing: -4 },
  thin: { fontFamily: 'sans-serif-thin', fontWeight: '100', letterSpacing: -2 },
  light: { fontFamily: 'sans-serif-light', fontWeight: '300', letterSpacing: -3 },
  stretch: { fontFamily: 'sans-serif-condensed', fontWeight: '700', letterSpacing: -2 },
  mono: { fontFamily: 'monospace', fontWeight: '600', letterSpacing: -6 },
  serif: { fontFamily: 'serif', fontWeight: '500', letterSpacing: -3 },
  glass: { fontWeight: '800', letterSpacing: -4 },
};

/** For the plain sans fonts the weight picks Roboto's own cut (Thin, Light, Regular, Bold, Black). */
const SANS_WEIGHT: Record<ClockWeight, TextStyle> = {
  thin: { fontFamily: 'sans-serif-thin', fontWeight: '100' },
  light: { fontFamily: 'sans-serif-light', fontWeight: '300' },
  regular: { fontFamily: 'sans-serif', fontWeight: '400' },
  bold: { fontFamily: 'sans-serif', fontWeight: '800' },
  heavy: { fontFamily: 'sans-serif-black', fontWeight: '900' },
};

/** About how wide one digit is, as a share of the text size (a colon is about half that). */
const DIGIT_WIDTH: Record<ClockFont, number> = {
  bold: 0.56,
  thin: 0.5,
  light: 0.52,
  stretch: 0.44,
  mono: 0.58,
  serif: 0.55,
  glass: 0.56,
};

const SLICES = 14;
/** Texture uses finer slices, so its fade from see-through to solid shows no bands. */
const TEXTURE_SLICES = 24;
export type ClockLook = {
  style: ClockStyle;
  font: ClockFont;
  color: ClockColor;
  finish: ClockFinish;
  clarity: number;
  weight: ClockWeight;
  size: number;
};

function fontFor(font: ClockFont, weight: ClockWeight): TextStyle {
  const base = FONT_STYLE[font];
  if (font === 'bold' || font === 'thin' || font === 'light' || font === 'glass') return { ...base, ...SANS_WEIGHT[weight] };
  if (font === 'stretch' && (weight === 'thin' || weight === 'light')) return { ...base, fontWeight: '300' };
  return { ...base, fontWeight: weight === 'bold' || weight === 'heavy' ? '700' : '400' };
}

/** The largest size, up to `size`, at which `text` fits across `maxWidth`. */
function fitted(text: string, font: ClockFont, size: number, maxWidth: number): number {
  const units = [...text].reduce((n, ch) => n + (ch === ':' ? 0.5 : 1), 0) * DIGIT_WIDTH[font];
  return Math.max(24, Math.min(size, Math.floor(maxWidth / Math.max(1, units))));
}

/**
 * See-through digits that are clearer in one place than another. Slices side by side show a hairline where they
 * meet (most of all when stretched), so the digits are drawn once at their clearest and then thickened with layers
 * that each reach from the top or the foot: nothing meets edge to edge.
 */
function Faded({ text, base, colors, height, alphaAt, glow }: {
  text: string;
  base: TextStyle;
  colors: string[];
  height: number;
  alphaAt: (t: number) => number;
  glow?: TextStyle;
}) {
  const alphas = Array.from({ length: TEXTURE_SLICES }, (_, i) => alphaAt(i / (TEXTURE_SLICES - 1)));
  const clearest = alphas.indexOf(Math.min(...alphas));
  const edge = (i: number) => Math.round((i * height) / TEXTURE_SLICES);
  // What a layer must add over the one inside it to reach this band's strength.
  const layers = alphas.flatMap((a, i) => {
    if (i === clearest) return [];
    const inner = alphas[i < clearest ? i + 1 : i - 1];
    const add = 1 - (1 - a) / (1 - inner);
    if (add < 0.005) return [];
    const top = i < clearest ? 0 : edge(i);
    return [{ i, top, height: i < clearest ? edge(i + 1) : height - edge(i), add }];
  });
  const colorAt = (i: number, a: number) => mix(colors, i / (TEXTURE_SLICES - 1), Math.round(a * 1000) / 1000);
  return (
    <View style={{ height, alignSelf: 'stretch' }}>
      <Text style={[base, { color: colorAt(clearest, alphas[clearest]) }, glow]}>{text}</Text>
      {layers.map((l) => (
        <View key={l.i} style={[styles.slice, { top: l.top, height: l.height }]}>
          <Text style={[base, { color: colorAt(l.i, l.add), marginTop: -l.top }]}>{text}</Text>
        </View>
      ))}
    </View>
  );
}

/**
 * Very tall digits: the text is fitted to the width, then stretched up to `height`. As glass it is drawn in
 * see-through slices, clearest in the middle, with a soft light round the edges. It does not bend the picture
 * behind it (that would need native code). Solid digits with the Texture look let the wallpaper show softly.
 */
function Tall({ text, style, look, maxWidth, height }: { text: string; style: TextStyle; look: ClockLook; maxWidth: number; height: number }) {
  const colors = COLORS.find((c) => c.id === look.color)?.colors ?? ['#FFFFFF'];
  const size = fitted(text, look.font, 170, maxWidth * 0.92);
  const line = Math.round(size * 1.1);
  const base: TextStyle = { ...style, textAlign: 'center', fontSize: size, lineHeight: line, includeFontPadding: false };
  const glass = look.style === 'tallGlass';
  // The preset's own font as pictures with a shiny edge; another font or weight picked by hand is drawn as text.
  if (glass && look.font === 'stretch' && (look.weight === 'thin' || look.weight === 'light') && hasGlassDigits(text)) {
    return <GlassDigits text={text} colors={colors} clarity={look.clarity} maxWidth={maxWidth} height={height} />;
  }
  return (
    <View style={{ height, alignSelf: 'stretch' }}>
      <View style={{ height: line, transformOrigin: 'top', transform: [{ scaleY: height / line }] }}>
        {glass ? (
          <Faded
            text={text}
            base={base}
            colors={colors}
            height={line}
            alphaAt={(t) => Math.min(0.96, (0.75 - 1.6 * t + 1.45 * t * t) * (0.5 + look.clarity))}
            glow={{ textShadowColor: 'rgba(255,255,255,0.4)', textShadowRadius: 2 }}
          />
        ) : look.finish === 'texture' ? (
          // See-through at the top, nearly solid at the foot.
          <Faded text={text} base={base} colors={colors} height={line} alphaAt={(t) => 0.58 + 0.38 * t} />
        ) : colors.length === 1 ? (
          <Text style={[base, { color: colors[0], textShadowColor: 'rgba(0,0,0,0.18)', textShadowRadius: 14 }]}>{text}</Text>
        ) : (
          Array.from({ length: SLICES }, (_, i) => (
            <View key={i} style={[styles.slice, { top: (i * line) / SLICES, height: line / SLICES + 0.5 }]}>
              <Text style={[base, { color: mix(colors, i / (SLICES - 1)), marginTop: (-i * line) / SLICES }]}>{text}</Text>
            </View>
          ))
        )}
      </View>
    </View>
  );
}

/** The styles that are not stretched tall: their own letter shapes, the clock's size and colour. */
function Styled({ text, look, maxWidth, height }: { text: string; look: ClockLook; maxWidth: number; height: number }) {
  const colors = COLORS.find((c) => c.id === look.color)?.colors ?? ['#FFFFFF'];
  const color = colors[0];
  // Never taller than the room the clock is given.
  const most = (lines: number) => Math.min(look.size, Math.floor(height / (lines * 1.15)));
  const common: TextStyle = { textAlign: 'center', includeFontPadding: false };
  if (look.style === 'side') {
    const [hour, minute] = text.split(':');
    const size = most(2);
    const line: TextStyle = { ...common, textAlign: 'left', fontFamily: 'sans-serif-light', fontSize: size, lineHeight: Math.round(size * 1.05), color, paddingLeft: 8 };
    return (
      <View style={{ alignSelf: 'stretch' }}>
        <Text style={line}>{hour.padStart(2, '0')}</Text>
        <Text style={line}>{minute}</Text>
      </View>
    );
  }
  const family = look.style === 'serif' ? 'serif' : look.style === 'digital' ? 'mono' : 'bold';
  const size = fitted(text, family, most(1), maxWidth * 0.95);
  const base: TextStyle = { ...common, fontSize: size, lineHeight: Math.round(size * 1.15), color };
  switch (look.style) {
    case 'outline':
      return (
        <Svg width={maxWidth} height={Math.round(size * 1.15)}>
          <SvgText x={maxWidth / 2} y={size * 0.93} textAnchor="middle" fontSize={size} fontWeight="bold" fill="none" stroke={color} strokeWidth={2.5}>
            {text}
          </SvgText>
        </Svg>
      );
    case 'neon': {
      // A white tube over its own glow; a chosen colour is the colour of the glow.
      const glow = look.color === 'white' ? '#22CCFF' : color;
      const tube: TextStyle = { ...base, fontFamily: 'sans-serif-light', color: '#FFFFFF', textShadowColor: glow };
      return (
        <View style={{ alignSelf: 'stretch' }}>
          <Text style={[tube, { textShadowRadius: 25 }]}>{text}</Text>
          <Text style={[tube, styles.over, { textShadowRadius: 8 }]}>{text}</Text>
        </View>
      );
    }
    case 'duo': {
      const [hour, minute] = text.split(':');
      return (
        <Text style={[base, { fontFamily: 'sans-serif', fontWeight: '800', color: '#FFFFFF' }]}>
          {`${hour}:`}
          <Text style={{ color: look.color === 'white' ? '#FFD36B' : color }}>{minute}</Text>
        </Text>
      );
    }
    case 'serif':
      return <Text style={[base, { fontFamily: 'serif' }]}>{text}</Text>;
    case 'digital':
      return <Text style={[base, { fontFamily: 'monospace', fontWeight: '700' }]}>{text}</Text>;
    default:
      return <RoundDigits text={text} height={most(1)} maxWidth={maxWidth * 0.9} color={color} clarity={look.clarity} />;
  }
}

/**
 * The big lock-screen clock (Tall glass or Tall solid) in the chosen font, weight, colour and height. A gradient is
 * drawn as thin horizontal slices of the same text (React Native has no gradient text without extra native code).
 */
export function LockClock({
  now,
  format,
  look,
  maxWidth,
  maxHeight = 340,
}: {
  now: Date;
  /** The time as text ("9:04"). */
  format: (d: Date) => string;
  look: ClockLook;
  maxWidth: number;
  /** The most the digits may stretch to. */
  maxHeight?: number;
}) {
  const text = format(now);
  const height = Math.round(Math.min(maxHeight, Math.max(120, look.size * 2.2)));
  return (
    <View style={{ alignSelf: 'stretch' }} accessible accessibilityRole="header" accessibilityLabel={text}>
      {look.style === 'tallGlass' || look.style === 'tall' ? (
        <Tall text={text} style={fontFor(look.font, look.weight)} look={look} maxWidth={maxWidth} height={height} />
      ) : (
        <Styled text={text} look={look} maxWidth={maxWidth} height={Math.max(height, maxHeight)} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  over: { position: 'absolute', left: 0, right: 0, top: 0 },
  slice: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
});
