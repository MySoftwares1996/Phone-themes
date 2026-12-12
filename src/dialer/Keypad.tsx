import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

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

/** The iPhone keypad: round dark-grey keys that light up while pressed. Holding 0 types "+". */
export function Keypad({ size, onKey }: { size: number; onKey: (key: string) => void }) {
  const [down, setDown] = useState<string | null>(null);
  return (
    <View style={[styles.grid, { width: size * 3 + GAP * 2, rowGap: GAP * 0.62 }]}>
      {KEYS.map(([key, letters]) => (
        <Pressable
          key={key}
          accessibilityRole="button"
          accessibilityLabel={key}
          onPress={() => onKey(key)}
          onPressIn={() => setDown(key)}
          onPressOut={() => setDown(null)}
          onLongPress={key === '0' ? () => onKey('+') : undefined}
          style={[
            styles.key,
            { width: size, height: size, borderRadius: size / 2 },
            down === key && styles.keyDown,
          ]}
        >
          <Text style={[styles.digit, { fontSize: size * 0.5 }, (key === '*' || key === '#') && styles.symbol]}>
            {key}
          </Text>
          {letters ? <Text style={[styles.letters, { fontSize: size * 0.135 }]}>{letters}</Text> : null}
        </Pressable>
      ))}
    </View>
  );
}

const GAP = 22;

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: GAP, alignSelf: 'center' },
  key: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#333333' },
  keyDown: { backgroundColor: '#7B7B7D' },
  digit: { color: '#FFFFFF', fontWeight: '300' },
  symbol: { marginTop: 6 },
  letters: { color: '#FFFFFF', fontWeight: '700', letterSpacing: 2.2, marginTop: -3 },
});
