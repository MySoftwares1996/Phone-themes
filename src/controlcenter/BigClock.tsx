import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

/** Each numeral as one line on a 56 × 100 field, drawn thick with round ends. */
const DIGITS: Record<string, string> = {
  '0': 'M28 8C14 8 8 22 8 50S14 92 28 92S48 78 48 50S42 8 28 8Z',
  '1': 'M13 24L34 8V92',
  '2': 'M9 29C10 16 17 8 28 8C40 8 47 17 47 28C47 38 42 45 33 55L9 92H49',
  '3': 'M10 18C14 11 20 8 28 8C39 8 46 16 46 27C46 39 37 47 25 47C39 47 48 56 48 69C48 83 39 92 28 92C19 92 12 87 8 80',
  '4': 'M39 92V8L7 67H50',
  '5': 'M45 8H14L11 49C16 43 22 40 29 40C41 40 48 51 48 65C48 81 39 92 27 92C18 92 12 88 8 81',
  '6': 'M41 10C22 16 8 40 8 65C8 82 16 92 28 92C40 92 48 82 48 68C48 55 40 46 29 46C19 46 11 53 8 62',
  '7': 'M8 8H48L22 92',
  '8': 'M28 8C17 8 11 17 11 27S18 47 28 47S45 37 45 27S39 8 28 8ZM28 47C16 47 8 57 8 70S16 92 28 92S48 83 48 70S40 47 28 47Z',
  '9': 'M15 90C34 84 48 60 48 35C48 18 40 8 28 8C16 8 8 18 8 32C8 45 16 54 27 54C37 54 45 47 48 38',
};
const COLON = 'M10 36h.1M10 72h.1';

const HEIGHT = 112;

/** The tall clock of the Notification Center. Shapes, not text, so it looks the same whatever font the phone uses. */
export function BigClock({ time }: { time: string }) {
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={time} style={styles.row}>
      {[...time].map((c, i) => {
        const path = c === ':' || c === '.' ? COLON : DIGITS[c];
        if (!path) return null;
        const wide = path === COLON ? 20 : 56;
        return (
          <Svg key={i} width={(wide / 100) * HEIGHT} height={HEIGHT} viewBox={`0 0 ${wide} 100`}>
            <Path d={path} fill="none" stroke="rgba(255,255,255,0.88)" strokeWidth={13} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 6, marginBottom: 14 },
});
