import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { GlassCircle } from './glass';
import { ink, themed } from '../pixel/md';

const KEYS: [string, string][] = [
  ['1', ''],
  ['2', 'ABC'],
  ['3', 'DEF'],
  ['4', 'GHI'],
  ['5', 'JKL'],
  ['6', 'MNO'],
  ['7', 'PQRS'],
  ['8', 'TUV'],
  ['9', 'WXYZ'],
  ['*', ''],
  ['0', '+'],
  ['#', ''],
];

/** The keypad: round glass keys that light up while pressed. Holding 0 types "+". */
export function Keypad({ size, onKey }: { size: number; onKey: (key: string) => void }) {
  const [down, setDown] = useState<string | null>(null);
  return (
    <View style={[styles.grid, { width: size * 3 + GAP * 2, rowGap: size * 0.2 }]}>
      {KEYS.map(([key, letters]) => (
        <Pressable
          key={key}
          accessibilityRole="button"
          accessibilityLabel={key}
          onPress={() => onKey(key)}
          onPressIn={() => setDown(key)}
          onPressOut={() => setDown(null)}
          onLongPress={key === '0' ? () => onKey('+') : undefined}
        >
          <GlassCircle size={size} pressed={down === key}>
            <Text style={[styles.digit, { fontSize: size * 0.43 }, (key === '*' || key === '#') && styles.symbol]}>
              {key}
            </Text>
            {letters ? <Text style={[styles.letters, { fontSize: size * 0.12 }]}>{letters}</Text> : null}
          </GlassCircle>
        </Pressable>
      ))}
    </View>
  );
}

export const KEY_GAP = 26;
const GAP = KEY_GAP;

const styles = themed(() => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: GAP, alignSelf: 'center' },
  digit: { color: ink.text, fontWeight: '400' },
  symbol: { marginTop: 4 },
  letters: { color: ink.a(0.7), fontWeight: '700', letterSpacing: 2, marginTop: -2 },
}));
