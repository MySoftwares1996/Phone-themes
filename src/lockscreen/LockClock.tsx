import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View, type TextStyle } from 'react-native';

import { Text } from '../design/systemFont';
import { CLOCK_MAX, COLORS, type ClockColor, type ClockFinish, type ClockFont, type ClockStyle, type ClockWeight, type ClockAlign } from './config';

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

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** The colour `t` (0..1) of the way down a list of colours, with the given opacity. */
export function mix(colors: string[], t: number, alpha = 1): string {
  const at = colors.length === 1 ? 0 : Math.min(colors.length - 1.0001, Math.max(0, t * (colors.length - 1)));
  const i = Math.floor(at);
  const f = at - i;
  const a = hexToRgb(colors[i]);
  const b = hexToRgb(colors[Math.min(colors.length - 1, i + 1)]);
  return `rgba(${a.map((v, k) => Math.round(v + (b[k] - v) * f)).join(',')},${alpha})`;
}

const SLICES = 14;
/** Texture uses finer slices, so its fade from see-through to solid shows no bands. */
const TEXTURE_SLICES = 24;
/**
 * Android draws a text shadow at the text's own opacity when the shadow colour is fully opaque, so a clear text
 * would lose its glow. A shadow colour a hair short of opaque makes Android use the shadow's own opacity instead.
 */
const GLOW = 0.99;

export type ClockLook = {
  style: ClockStyle;
  font: ClockFont;
  color: ClockColor;
  finish: ClockFinish;
  clarity: number;
  weight: ClockWeight;
  align: ClockAlign;
  size: number;
};

/** The time, once a second while `on` and the screen is in use; null while off. */
function useSecondTick(on: boolean): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    if (!on) return;
    const first = setTimeout(() => setNow(new Date()), 0);
    const id = setInterval(() => AppState.currentState === 'active' && setNow(new Date()), 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [on]);
  return on ? now : null;
}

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

/** One run of clock text in the look's colour: plain, a gradient of slices, hollow, glowing or clear glass. */
function Digits({ text, style, look, size }: { text: string; style: TextStyle; look: ClockLook; size: number }) {
  const colors = COLORS.find((c) => c.id === look.color)?.colors ?? ['#FFFFFF'];
  const lineHeight = Math.round(size * (look.style === 'stacked' || look.style === 'editorial' ? 0.92 : 1.12));
  const base: TextStyle = { ...style, fontSize: size, lineHeight, includeFontPadding: false, textAlignVertical: 'center' };

  if (look.style === 'outline' || look.font === 'glass') {
    // Clear digits with a bright edge: the wallpaper shows through.
    const hollow = look.style === 'outline';
    return (
      <Text
        style={[
          base,
          {
            color: hollow ? mix(colors, 0.4, 0.06) : 'rgba(255,255,255,0.22)',
            textShadowColor: mix(colors, 0.3, GLOW),
            textShadowRadius: hollow ? 2.5 : 3,
          },
        ]}
      >
        {text}
      </Text>
    );
  }
  if (look.style === 'neon') {
    const tube = mix(colors, 0.5, GLOW);
    return (
      <View>
        <Text style={[base, styles.under, { color: 'rgba(255,255,255,0)', textShadowColor: tube, textShadowRadius: 26 }]}>{text}</Text>
        <Text style={[base, { color: '#FFF4FD', textShadowColor: tube, textShadowRadius: 10 }]}>{text}</Text>
      </View>
    );
  }
  if (look.style === 'digital') {
    const lit = mix(colors, 0.5);
    return <Text style={[base, { color: lit, textShadowColor: mix(colors, 0.5, 0.6), textShadowRadius: 10 }]}>{text}</Text>;
  }
  const texture = look.finish === 'texture';
  if (colors.length === 1 && !texture) {
    return <Text style={[base, { color: colors[0], textShadowColor: 'rgba(0,0,0,0.18)', textShadowRadius: 18 }]}>{text}</Text>;
  }
  // Texture: see-through at the top, nearly solid at the foot.
  if (texture) return <Faded text={text} base={base} colors={colors} height={lineHeight} alphaAt={(t) => 0.58 + 0.38 * t} />;
  const slice = lineHeight / SLICES;
  return (
    <View style={{ height: lineHeight, alignSelf: 'stretch' }}>
      {Array.from({ length: SLICES }, (_, i) => (
        <View key={i} style={[styles.slice, { top: i * slice, height: slice + 0.5 }]}>
          <Text style={[base, { color: mix(colors, i / (SLICES - 1)), marginTop: -i * slice }]}>{text}</Text>
        </View>
      ))}
    </View>
  );
}

/**
 * Very tall digits: the text is fitted to the width, then stretched up to `height`. As glass it is drawn in
 * see-through slices, clearest in the middle, with a soft light round the edges. It does not bend the picture
 * behind it (that would need native code).
 */
function Tall({ text, style, look, maxWidth, height }: { text: string; style: TextStyle; look: ClockLook; maxWidth: number; height: number }) {
  const colors = COLORS.find((c) => c.id === look.color)?.colors ?? ['#FFFFFF'];
  const size = fitted(text, look.font, 170, maxWidth * 0.92);
  const line = Math.round(size * 1.1);
  const base: TextStyle = { ...style, textAlign: 'center', fontSize: size, lineHeight: line, includeFontPadding: false };
  const glass = look.style === 'tallGlass';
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

function Hand({ r, len, w, deg, color }: { r: number; len: number; w: number; deg: number; color: string }) {
  return (
    <View
      style={{
        position: 'absolute',
        left: r - w / 2,
        top: r - len,
        width: w,
        height: len,
        borderRadius: w / 2,
        backgroundColor: color,
        transformOrigin: `${w / 2}px ${len}px`,
        transform: [{ rotate: `${deg}deg` }],
      }}
    />
  );
}

/** A dial with hour, minute and (when shown) second hands, drawn with plain views. */
function Dial({ now, look, seconds }: { now: Date; look: ClockLook; seconds: boolean }) {
  const colors = COLORS.find((c) => c.id === look.color)?.colors ?? ['#FFFFFF'];
  const d = Math.round(Math.min(260, Math.max(110, look.size * 1.45)));
  const r = d / 2;
  const hand = mix(colors, 0.2);
  const accent = mix(colors, colors.length > 1 ? 0.9 : 0, 1);
  const h = (now.getHours() % 12) + now.getMinutes() / 60;
  const m = now.getMinutes() + now.getSeconds() / 60;
  return (
    <View style={[styles.dial, { width: d, height: d, borderRadius: r }]}>
      {Array.from({ length: 12 }, (_, i) => (
        <View
          key={i}
          style={{
            position: 'absolute',
            left: r - (i % 3 === 0 ? 1.5 : 1),
            top: 6,
            width: i % 3 === 0 ? 3 : 2,
            height: i % 3 === 0 ? d * 0.09 : d * 0.05,
            borderRadius: 1.5,
            backgroundColor: i % 3 === 0 ? hand : 'rgba(255,255,255,0.55)',
            transformOrigin: `${i % 3 === 0 ? 1.5 : 1}px ${r - 6}px`,
            transform: [{ rotate: `${i * 30}deg` }],
          }}
        />
      ))}
      <Hand r={r} len={r * 0.52} w={Math.max(4, d * 0.035)} deg={h * 30} color={hand} />
      <Hand r={r} len={r * 0.8} w={Math.max(3, d * 0.022)} deg={m * 6} color={hand} />
      {seconds && <Hand r={r} len={r * 0.86} w={1.5} deg={now.getSeconds() * 6} color={accent} />}
      <View style={{ position: 'absolute', left: r - 5, top: r - 5, width: 10, height: 10, borderRadius: 5, backgroundColor: accent }} />
    </View>
  );
}

/**
 * The big lock-screen clock in the chosen style, font, weight, colour and size. A gradient is drawn as thin
 * horizontal slices of the same text, each in its own colour (React Native has no gradient text without extra
 * native code). The text shrinks to fit the width, so "Fill" never runs off the screen.
 */
export function LockClock({
  now: minuteNow,
  format,
  look,
  maxWidth,
  seconds = false,
  maxHeight = 340,
}: {
  /** The time to the minute (from the screen); with seconds on, the clock keeps its own time instead. */
  now: Date;
  /** The time as text ("9:04"), without seconds. */
  format: (d: Date) => string;
  look: ClockLook;
  maxWidth: number;
  seconds?: boolean;
  /** The most the Tall styles may stretch to. */
  maxHeight?: number;
}) {
  // Only the clock ticks each second, not the whole lock screen (widgets, notifications) around it.
  const tick = useSecondTick(seconds);
  const now = seconds && tick ? tick : minuteNow;
  const text = format(now);
  const textAlign = look.align;
  const alignItems = look.align === 'left' ? 'flex-start' : look.align === 'right' ? 'flex-end' : 'center';
  const font = fontFor(look.font, look.weight);
  const style: TextStyle = { ...font, textAlign };

  if (look.style === 'tall' || look.style === 'tallGlass') {
    const tallHeight = Math.round(Math.min(maxHeight, Math.max(120, look.size * 2.2)));
    return (
      <View style={{ alignSelf: 'stretch' }} accessible accessibilityRole="header" accessibilityLabel={text}>
        <Tall text={text} style={font} look={look} maxWidth={maxWidth} height={tallHeight} />
      </View>
    );
  }
  if (look.style === 'analog') {
    return (
      <View style={{ alignItems }} accessible accessibilityRole="header" accessibilityLabel={text}>
        <Dial now={now} look={look} seconds={seconds} />
      </View>
    );
  }
  if (look.style === 'stacked' || look.style === 'editorial') {
    const [hh, mm] = text.split(':');
    const size = Math.min(CLOCK_MAX, ...[hh, mm].map((part) => fitted(part, look.font, look.size, maxWidth)));
    return (
      <View style={{ alignItems }} accessible accessibilityRole="header" accessibilityLabel={text}>
        <Digits text={hh} style={style} look={look} size={size} />
        <Digits text={mm} style={style} look={look} size={size} />
      </View>
    );
  }
  const size = fitted(text, look.font, look.size, maxWidth);
  const secs = String(now.getSeconds()).padStart(2, '0');
  return (
    <View style={{ alignItems }} accessible accessibilityRole="header" accessibilityLabel={text}>
      {seconds && look.style !== 'digital' ? (
        <Digits text={`${text}:${secs}`} style={style} look={look} size={fitted(`${text}:${secs}`, look.font, look.size, maxWidth)} />
      ) : (
        <Digits text={text} style={style} look={look} size={size} />
      )}
      {seconds && look.style === 'digital' && (
        <Text style={[styles.digitalSeconds, { color: mix(COLORS.find((c) => c.id === look.color)?.colors ?? ['#FFFFFF'], 0.5, 0.85), textAlign }]}>
          :{secs}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  slice: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
  under: { position: 'absolute', left: 0, right: 0, top: 0 },
  dial: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.35)',
    boxShadow: '0 8px 22px rgba(0,0,0,0.25)',
    marginVertical: 8,
  },
  digitalSeconds: { fontFamily: 'monospace', fontSize: 18, marginTop: -6, letterSpacing: 1 },
});
