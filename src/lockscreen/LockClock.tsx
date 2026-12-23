import { useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View, type TextStyle } from 'react-native';

import { CLOCK_MAX, COLORS, type ClockColor, type ClockFont, type ClockStyle, type ClockWeight, type ClockAlign } from './config';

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
/** The styles that put hours above minutes. */
const STACKED: ClockStyle[] = ['stacked', 'glass', 'poster', 'dim'];
/**
 * Android draws a text shadow at the text's own opacity when the shadow colour is fully opaque, so a clear text
 * would lose its glow. A shadow colour a hair short of opaque makes Android use the shadow's own opacity instead.
 */
const GLOW = 0.99;

export type ClockLook = {
  style: ClockStyle;
  font: ClockFont;
  color: ClockColor;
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

/** The text style (family, weight, spacing) of a clock font at a weight, for samples in the editor too. */
export function fontFor(font: ClockFont, weight: ClockWeight): TextStyle {
  const base = FONT_STYLE[font];
  if (font === 'bold' || font === 'thin' || font === 'light' || font === 'glass') return { ...base, ...SANS_WEIGHT[weight] };
  return { ...base, fontWeight: weight === 'bold' || weight === 'heavy' ? '700' : '400' };
}

/** The largest size, up to `size`, at which `text` fits across `maxWidth`. */
function fitted(text: string, font: ClockFont, size: number, maxWidth: number): number {
  const units = [...text].reduce((n, ch) => n + (ch === ':' ? 0.5 : 1), 0) * DIGIT_WIDTH[font];
  return Math.max(24, Math.min(size, Math.floor(maxWidth / Math.max(1, units))));
}

/** One run of clock text in the look's colour: plain, a gradient of slices, hollow, glowing or clear glass. */
function Digits({ text, style, look, size, second }: { text: string; style: TextStyle; look: ClockLook; size: number; second?: boolean }) {
  const colors = COLORS.find((c) => c.id === look.color)?.colors ?? ['#FFFFFF'];
  const lineHeight = Math.round(size * (STACKED.includes(look.style) ? 0.92 : 1.12));
  const base: TextStyle = { ...style, fontSize: size, lineHeight, includeFontPadding: false, textAlignVertical: 'center' };

  if (look.style === 'outline' || look.style === 'glass' || look.font === 'glass') {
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
  if (look.style === 'poster') {
    // Two colours: the hours in white, the minutes in the chosen colour.
    return <Text style={[base, { color: second ? mix(colors, 0.5) : '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.18)', textShadowRadius: 18 }]}>{text}</Text>;
  }
  if (look.style === 'dim') {
    return <Text style={[base, { color: mix(colors, 0.5, 0.92) }]}>{text}</Text>;
  }
  if (look.style === 'digital' || look.style === 'terminal') {
    const lit = mix(colors, 0.5);
    return <Text style={[base, { color: lit, textShadowColor: mix(colors, 0.5, 0.6), textShadowRadius: 10 }]}>{text}</Text>;
  }
  if (colors.length === 1) {
    return <Text style={[base, { color: colors[0], textShadowColor: 'rgba(0,0,0,0.18)', textShadowRadius: 18 }]}>{text}</Text>;
  }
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
}: {
  /** The time to the minute (from the screen); with seconds on, the clock keeps its own time instead. */
  now: Date;
  /** The time as text ("9:04"), without seconds. */
  format: (d: Date) => string;
  look: ClockLook;
  maxWidth: number;
  seconds?: boolean;
}) {
  // Only the clock ticks each second, not the whole lock screen (widgets, notifications) around it.
  const tick = useSecondTick(seconds);
  const now = seconds && tick ? tick : minuteNow;
  const text = format(now);
  const textAlign = look.align;
  const alignItems = look.align === 'left' ? 'flex-start' : look.align === 'right' ? 'flex-end' : 'center';
  const font = fontFor(look.font, look.weight);
  const style: TextStyle = { ...font, textAlign };

  if (look.style === 'analog') {
    return (
      <View style={{ alignItems }} accessible accessibilityRole="header" accessibilityLabel={text}>
        <Dial now={now} look={look} seconds={seconds} />
      </View>
    );
  }
  if (STACKED.includes(look.style)) {
    const [hh, mm] = text.split(':');
    const size = Math.min(CLOCK_MAX, ...[hh, mm].map((part) => fitted(part, look.font, look.size, maxWidth)));
    return (
      <View style={{ alignItems }} accessible accessibilityRole="header" accessibilityLabel={text}>
        <Digits text={hh} style={style} look={look} size={size} />
        <Digits text={mm} style={style} look={look} size={size} second />
      </View>
    );
  }
  const size = fitted(text, look.font, look.size, maxWidth);
  const secs = String(now.getSeconds()).padStart(2, '0');
  return (
    <View style={{ alignItems }} accessible accessibilityRole="header" accessibilityLabel={text}>
      {seconds && look.style !== 'digital' && look.style !== 'terminal' ? (
        <Digits text={`${text}:${secs}`} style={style} look={look} size={fitted(`${text}:${secs}`, look.font, look.size, maxWidth)} />
      ) : (
        <Digits text={text} style={style} look={look} size={size} />
      )}
      {seconds && (look.style === 'digital' || look.style === 'terminal') && (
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
