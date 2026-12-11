import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Glass } from '../components/Glass';
import { useThemedStyles } from '../theme/ThemeContext';
import type { LauncherTheme } from '../theme/themes';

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

/** The iOS-style round glass keypad. Holding 0 types "+". */
export function Keypad({ size, onKey }: { size: number; onKey: (key: string) => void }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={[styles.grid, { width: size * 3 + GAP * 2, rowGap: GAP * 0.7 }]}>
      {KEYS.map(([key, letters]) => (
        <Pressable
          key={key}
          accessibilityRole="button"
          accessibilityLabel={key}
          onPress={() => onKey(key)}
          onLongPress={key === '0' ? () => onKey('+') : undefined}
          style={({ pressed }) => [{ width: size, height: size }, pressed && styles.pressed]}
        >
          {({ pressed }) => (
            <Glass radius={size / 2} intensity={0.9} inset={pressed} style={styles.key}>
              <Text style={[styles.digit, { fontSize: size * 0.42 }, (key === '*' || key === '#') && styles.symbol]}>
                {key}
              </Text>
              {letters ? <Text style={[styles.letters, { fontSize: size * 0.13 }]}>{letters}</Text> : null}
            </Glass>
          )}
        </Pressable>
      ))}
    </View>
  );
}

const GAP = 26;

const makeStyles = ({ colors: c, style }: LauncherTheme) =>
  StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: GAP, alignSelf: 'center' },
  key: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  digit: { color: c.text, fontWeight: '400', lineHeight: undefined },
  symbol: { marginTop: -4 },
  letters: { color: style === 'soft' ? c.textMuted : 'rgba(255,255,255,0.8)', fontWeight: '700', letterSpacing: 2, marginTop: -4 },
  pressed: style === 'soft' ? {} : { opacity: 0.55 },
});
