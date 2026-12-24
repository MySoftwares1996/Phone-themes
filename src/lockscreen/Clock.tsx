import { useState } from 'react';
import { PixelRatio, StyleSheet, View, type TextStyle } from 'react-native';

import { Text } from '../design/systemFont';
import { shortTime } from '../hooks/useMinute';
import type { ClockStyle, Finish, Look } from './config';

/** The time as hour and minute, in the phone's own clock or the chosen one; no AM or PM. */
export function timeParts(now: Date, format: Look['format']): [string, string] {
  const minute = String(now.getMinutes()).padStart(2, '0');
  if (format === 'auto') {
    // Some languages part the two with a dot or "h", or put words around them: take the numbers, or count them here.
    const [h, m] = shortTime(now).match(/\d+/g) ?? [];
    return h && m ? [h, m] : [String(now.getHours()), minute];
  }
  const hour = format === '24' ? String(now.getHours()).padStart(2, '0') : String(now.getHours() % 12 || 12);
  return [hour, minute];
}

const ONES = ['oh', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['twenty', 'thirty', 'forty', 'fifty'];

/** "eight" and "fourteen": the time said out loud, on a twelve hour clock. */
export function inWords(now: Date): [string, string] {
  const m = now.getMinutes();
  const under100 = (n: number) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10) - 2]}${n % 10 ? `-${ONES[n % 10]}` : ''}`);
  return [ONES[now.getHours() % 12 || 12], m === 0 ? 'o’clock' : m < 10 ? `oh ${ONES[m]}` : under100(m)];
}

const FACES: Partial<Record<ClockStyle, TextStyle>> = {
  thin: { fontFamily: 'sans-serif-thin' },
  bold: { fontFamily: 'sans-serif', fontWeight: '800' },
  serif: { fontFamily: 'serif' },
  mono: { fontFamily: 'monospace' },
  narrow: { fontFamily: 'sans-serif-condensed', fontWeight: '700' },
  hand: { fontFamily: 'cursive', fontWeight: '700' },
  glow: { fontFamily: 'sans-serif', fontWeight: '700' },
};

const ALIGN = { left: 'left', centre: 'center', right: 'right' } as const;

function Hand({ angle, length, width, colour, size }: { angle: number; length: number; width: number; colour: string; size: number }) {
  return (
    <View style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${angle}deg` }] }]}>
      <View style={{ position: 'absolute', left: size / 2 - width / 2, top: size / 2 - length, width, height: length, borderRadius: width, backgroundColor: colour }} />
    </View>
  );
}

type ClockProps = {
  kind: ClockStyle;
  colour: string;
  now: Date;
  format: Look['format'];
  size: number;
  place?: Look['place'];
};

/** A colour moved towards white by `by` (0 to 1). */
export const towardsWhite = (hex: string, by: number) =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - by) + 255 * by).toString(16).padStart(2, '0')).join('')}`;

const SLICES = 28;

/**
 * The clock in the chosen finish. Text cannot be filled with a gradient without another native library, so "Texture"
 * draws the clock in thin horizontal slices, each a little lighter and more solid than the one above it.
 */
export function Clock({ finish = 'contrast', ...props }: ClockProps & { finish?: Finish }) {
  const [height, setHeight] = useState(0);
  // The round clocks have no digits to shade, and 28 copies of their many small parts would slow the phone.
  if (finish !== 'texture' || props.kind === 'dial' || props.kind === 'dots' || props.kind === 'ring') return <Digits {...props} />;
  // White has nothing to shade from, so it starts at a soft violet.
  const top = props.colour === '#FFFFFF' ? '#C9BFFF' : props.colour;
  // Cut on whole pixels, so no line shows between one slice and the next.
  const edge = (i: number) => PixelRatio.roundToNearestPixel((i * height) / SLICES);
  return (
    <View>
      {/* Gives the size; drawn unseen until measured. */}
      <View onLayout={(e) => setHeight(e.nativeEvent.layout.height)} style={height > 0 && styles.unseen}>
        <Digits {...props} />
      </View>
      {height > 0 &&
        Array.from({ length: SLICES }, (_, i) => {
          const t = i / (SLICES - 1);
          return (
            <View
              key={i}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[styles.slice, { top: edge(i), height: edge(i + 1) - edge(i), opacity: 0.68 + t * 0.3 }]}
            >
              <View style={{ position: 'absolute', left: 0, right: 0, top: -edge(i), height }}>
                <Digits {...props} colour={towardsWhite(top, t * 0.8)} />
              </View>
            </View>
          );
        })}
    </View>
  );
}

/**
 * The time in the chosen style. `size` is the height of ordinary digits; every style is drawn to match it, so the
 * same component makes the lock screen's clock and the editor's small pictures of the styles.
 */
function Digits({ kind, colour, now, format, size, place = 'centre' }: ClockProps) {
  const [hour, minute] = timeParts(now, format);
  const align = { textAlign: ALIGN[place] };
  if (kind === 'dial' || kind === 'dots') {
    const d = size * 2.2;
    const thick = Math.max(2, d * 0.025);
    const ring = kind === 'dial' ? thick * 0.6 : 0;
    const inner = d - ring * 2;
    const dot = Math.max(2, d * 0.035);
    return (
      <View accessibilityLabel={`${hour}:${minute}`} style={{ width: d, height: d, borderRadius: d / 2, borderWidth: ring, borderColor: 'rgba(255,255,255,0.65)' }}>
        {kind === 'dots' &&
          Array.from({ length: 12 }, (_, i) => (
            <View
              key={i}
              style={{
                position: 'absolute',
                left: inner / 2 - dot / 2 + Math.sin((i * Math.PI) / 6) * (inner / 2 - dot),
                top: inner / 2 - dot / 2 - Math.cos((i * Math.PI) / 6) * (inner / 2 - dot),
                width: dot,
                height: dot,
                borderRadius: dot / 2,
                backgroundColor: '#FFFFFF',
              }}
            />
          ))}
        <Hand angle={((now.getHours() % 12) + now.getMinutes() / 60) * 30} length={inner * 0.26} width={thick * 1.4} colour="#FFFFFF" size={inner} />
        <Hand angle={now.getMinutes() * 6} length={inner * 0.38} width={thick} colour={colour} size={inner} />
      </View>
    );
  }
  if (kind === 'ring') {
    const d = size * 2.2;
    const TICKS = 72;
    const gone = (now.getHours() * 60 + now.getMinutes()) / 1440;
    const tick = { width: Math.max(2, d * 0.028), height: Math.max(4, d * 0.075) };
    return (
      <View accessible accessibilityLabel={`${hour}:${minute}, ${Math.round(gone * 100)}% of the day`} style={{ width: d, height: d, alignItems: 'center', justifyContent: 'center' }}>
        {Array.from({ length: TICKS }, (_, i) => (
          <View key={i} style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${(i * 360) / TICKS}deg` }] }]}>
            <View style={[tick, { position: 'absolute', left: d / 2 - tick.width / 2, top: 0, borderRadius: tick.width, backgroundColor: i < gone * TICKS ? colour : 'rgba(255,255,255,0.25)' }]} />
          </View>
        ))}
        <Text style={[styles.tight, { color: '#FFFFFF', fontSize: d * 0.26, fontFamily: 'sans-serif-light' }]}>
          {hour}:{minute}
        </Text>
        {d > 80 && <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: d * 0.07 }}>{Math.round(gone * 100)}% of the day</Text>}
      </View>
    );
  }
  if (kind === 'stacked') {
    const line = { fontFamily: 'sans-serif', fontWeight: '800' as const, fontSize: size * 1.15, lineHeight: size * 1.2 };
    return (
      <View>
        <Text style={[styles.tight, line, align, { color: '#FFFFFF' }]}>{hour.padStart(2, '0')}</Text>
        <Text style={[styles.tight, line, align, { color: colour }]}>{minute}</Text>
      </View>
    );
  }
  if (kind === 'boxes') {
    const box = (text: string, filled: boolean) => (
      <View style={{ backgroundColor: filled ? colour : 'rgba(255,255,255,0.22)', borderRadius: size * 0.18, paddingHorizontal: size * 0.14, paddingVertical: size * 0.04 }}>
        <Text style={[styles.tight, { fontWeight: '700', fontSize: size * 0.7, color: filled ? '#1E2247' : '#FFFFFF' }]}>{text}</Text>
      </View>
    );
    return (
      <View style={{ flexDirection: 'row', gap: size * 0.1 }}>
        {box(hour.padStart(2, '0'), true)}
        {box(minute, false)}
      </View>
    );
  }
  if (kind === 'words') {
    const [h, m] = inWords(now);
    const text = { fontSize: size * 0.45, color: colour };
    return (
      <View>
        <Text numberOfLines={1} adjustsFontSizeToFit style={[text, align, { fontWeight: '800' }]}>{h}</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit style={[text, align, { fontFamily: 'sans-serif-thin' }]}>{m}</Text>
      </View>
    );
  }
  return (
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      style={[
        styles.tight,
        FACES[kind],
        align,
        { color: colour, fontSize: size },
        kind === 'glow' && { textShadowColor: colour === '#FFFFFF' ? '#C9BFFF' : colour, textShadowRadius: size * 0.18, textShadowOffset: { width: 0, height: 0 }, paddingHorizontal: size * 0.1 },
        // Tall and narrow: stretched upwards, with room made for the stretch.
        kind === 'narrow' && { transform: [{ scaleY: 1.3 }], marginVertical: size * 0.17 },
      ]}
    >
      {hour}:{minute}
    </Text>
  );
}

const styles = StyleSheet.create({
  tight: { includeFontPadding: false },
  unseen: { opacity: 0 },
  slice: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
});
