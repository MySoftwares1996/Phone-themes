import { StyleSheet, Text, View, type TextStyle } from 'react-native';

import { COLORS, type ClockColor, type ClockFont } from './config';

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

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** The colour `t` (0..1) of the way down a list of colours. */
function mix(colors: string[], t: number): string {
  if (colors.length === 1) return colors[0];
  const at = Math.min(colors.length - 1.0001, Math.max(0, t * (colors.length - 1)));
  const i = Math.floor(at);
  const f = at - i;
  const a = hexToRgb(colors[i]);
  const b = hexToRgb(colors[i + 1]);
  return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * f)).join(',')})`;
}

const SLICES = 14;

/**
 * The big lock-screen clock in the chosen font and colour. A gradient is drawn as thin horizontal slices of the
 * same text, each in its own colour (React Native has no gradient text without extra native code).
 */
export function LockClock({
  text,
  font,
  color,
  tall,
}: {
  text: string;
  font: ClockFont;
  color: ClockColor;
  tall: boolean;
}) {
  const size = tall ? 136 : 104;
  const lineHeight = Math.round(size * 1.12);
  const base: TextStyle = {
    fontSize: size,
    lineHeight,
    textAlign: 'center',
    includeFontPadding: false,
    ...FONT_STYLE[tall && font === 'bold' ? 'stretch' : font],
  };
  const colors = COLORS.find((c) => c.id === color)?.colors ?? ['#FFFFFF'];

  if (font === 'glass') {
    // A clear clock with a bright edge: the wallpaper shows through the digits.
    return (
      <Text
        style={[base, { color: 'rgba(255,255,255,0.22)', textShadowColor: mix(colors, 0.3), textShadowRadius: 3 }]}
        accessibilityRole="header"
      >
        {text}
      </Text>
    );
  }
  if (colors.length === 1) {
    return (
      <Text style={[base, { color: colors[0], textShadowColor: 'rgba(0,0,0,0.18)', textShadowRadius: 18 }]} accessibilityRole="header">
        {text}
      </Text>
    );
  }
  const slice = lineHeight / SLICES;
  return (
    <View style={{ height: lineHeight }} accessible accessibilityRole="header" accessibilityLabel={text}>
      {Array.from({ length: SLICES }, (_, i) => (
        <View key={i} style={[styles.slice, { top: i * slice, height: slice + 0.5 }]}>
          <Text style={[base, { color: mix(colors, i / (SLICES - 1)), marginTop: -i * slice }]}>{text}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  slice: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
});
