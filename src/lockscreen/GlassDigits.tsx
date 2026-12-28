import { Image, StyleSheet, View } from 'react-native';

import { mix } from './mix';

/** Each glass digit as two pictures: the see-through body (coloured here) and its bright edge. */
const GLYPHS: Record<string, [number, number]> = {
  '0': [require('../../assets/lock/glass-0-fill.png'), require('../../assets/lock/glass-0-rim.png')],
  '1': [require('../../assets/lock/glass-1-fill.png'), require('../../assets/lock/glass-1-rim.png')],
  '2': [require('../../assets/lock/glass-2-fill.png'), require('../../assets/lock/glass-2-rim.png')],
  '3': [require('../../assets/lock/glass-3-fill.png'), require('../../assets/lock/glass-3-rim.png')],
  '4': [require('../../assets/lock/glass-4-fill.png'), require('../../assets/lock/glass-4-rim.png')],
  '5': [require('../../assets/lock/glass-5-fill.png'), require('../../assets/lock/glass-5-rim.png')],
  '6': [require('../../assets/lock/glass-6-fill.png'), require('../../assets/lock/glass-6-rim.png')],
  '7': [require('../../assets/lock/glass-7-fill.png'), require('../../assets/lock/glass-7-rim.png')],
  '8': [require('../../assets/lock/glass-8-fill.png'), require('../../assets/lock/glass-8-rim.png')],
  '9': [require('../../assets/lock/glass-9-fill.png'), require('../../assets/lock/glass-9-rim.png')],
  ':': [require('../../assets/lock/glass-colon-fill.png'), require('../../assets/lock/glass-colon-rim.png')],
};

/** The pictures' widths, for one shared height. */
const HEIGHT = 772;
const widthOf = (ch: string) => (ch === ':' ? 210 : 449);

export const hasGlassDigits = (text: string) => [...text].every((ch) => ch in GLYPHS);

/**
 * Very tall digits with a shiny edge, as pictures: React Native cannot outline text. Narrowed together when they
 * would not fit across.
 */
export function GlassDigits({ text, colors, clarity, maxWidth, height }: { text: string; colors: string[]; clarity: number; maxWidth: number; height: number }) {
  const chars = [...text];
  const scale = height / HEIGHT;
  const natural = chars.reduce((n, ch) => n + widthOf(ch) * scale, 0);
  const squeeze = Math.min(1, (maxWidth * 0.92) / natural);
  return (
    <View style={[styles.row, { height }]}>
      {chars.map((ch, i) => {
        const size = { width: widthOf(ch) * scale * squeeze, height };
        const color = mix(colors, chars.length < 2 ? 0 : i / (chars.length - 1));
        return (
          <View key={i} style={size}>
            <Image source={GLYPHS[ch][0]} resizeMode="stretch" fadeDuration={0} style={[size, { tintColor: color, opacity: Math.min(1, 0.45 + clarity) }]} />
            <Image source={GLYPHS[ch][1]} resizeMode="stretch" fadeDuration={0} style={[styles.rim, size]} />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center' },
  rim: { position: 'absolute', left: 0, top: 0 },
});
