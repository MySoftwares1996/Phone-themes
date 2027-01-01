import {useEffect, useRef, useState} from 'react';
import {Animated, StyleSheet} from 'react-native';

import {reduceMotion} from '../../design/motionPrefs';
import {Aurora} from '../components/ui';
import {Blob} from '../theme';

/** A colour of the sky behind a call: the night behind, and three soft glows. */
type Colour = {base: string; blobs: Blob[]};
const colour = (base: string, a: string, b: string, c: string): Colour => ({
  base,
  blobs: [
    [-90, 40, 320, a, 0.8],
    [180, 260, 300, b, 0.7],
    [-60, 600, 320, c, 0.6],
  ],
});

/** In the order the owner was shown them: ocean blue, emerald, sunset, deep plum, graphite, and indigo night. */
export const SKIES: Colour[] = [
  colour('#061A33', '#1E7BFF', '#19B6D8', '#2747C9'),
  colour('#052019', '#12A86B', '#2FC9A0', '#8BBF3A'),
  colour('#2A0F1E', '#FF7A45', '#E0457B', '#8A3FD1'),
  colour('#1C0B2E', '#7B3FE4', '#C0399F', '#3A2A9C'),
  colour('#101216', '#5A6478', '#3B4456', '#2B3A4F'),
  colour('#0D1030', '#5B5BFF', '#C04BD8', '#16C5B0'),
];
export const HOLD_MS = 8000;
const FADE_MS = 3000;

/** One colour coming in over the one before it. */
function FadeIn({children}: {children: React.ReactNode}) {
  const [shown] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(shown, {toValue: 1, duration: FADE_MS, useNativeDriver: true}).start();
  }, [shown]);
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, {opacity: shown}]}>
      {children}
    </Animated.View>
  );
}

/** Where the sky was when the call screen was last left: out of the pill it comes back in the same colour as the picture that grows over it. */
let was = {turn: 0, at: 0};
const KEPT_MS = 60_000;

/** The sky behind the call screen, passing slowly from one colour to the next. Still where motion is turned off. */
export function Sky() {
  const [from] = useState(() => (Date.now() - was.at < KEPT_MS ? was.turn : 0));
  const [turn, setTurn] = useState(from);
  const on = useRef(turn);
  useEffect(() => {
    on.current = turn;
  }, [turn]);
  useEffect(() => () => void (was = {turn: on.current, at: Date.now()}), []);
  useEffect(() => {
    if (reduceMotion()) return;
    const id = setInterval(() => setTurn((t) => t + 1), HOLD_MS);
    return () => clearInterval(id);
  }, []);
  const now = SKIES[turn % SKIES.length];
  const before = SKIES[Math.max(from, turn - 1) % SKIES.length];
  return (
    <>
      <Aurora base={before.base} blobs={before.blobs} />
      {turn === from ? null : (
        <FadeIn key={turn}>
          <Aurora base={now.base} blobs={now.blobs} />
        </FadeIn>
      )}
    </>
  );
}
