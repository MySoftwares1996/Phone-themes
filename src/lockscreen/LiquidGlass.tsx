import { requireNativeView } from 'expo';
import { createContext, useContext, useState, type ComponentType, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { reduceMotion } from '../design/motionPrefs';
import { usePowerSave } from '../hooks/powerSave';
import type { ClockFont, ClockWeight } from './config';
import { outline, sizeOf } from './Face';
import { figures, type Shape } from './figures';

type NativeProps = {
  behind: string;
  parts?: string[];
  words?: string;
  pen?: number;
  clarity?: number;
  colours?: string[];
  ends?: number[];
  plain?: boolean;
  round?: number;
  shade?: number;
  top?: number;
  tall?: number;
  still?: boolean;
  pointerEvents?: 'none' | 'auto';
  style?: StyleProp<ViewStyle>;
};

/** The native glass (LiquidGlass.kt); null where the phone or this build of the app cannot draw it. */
const Native: ComponentType<NativeProps> | null = (() => {
  try {
    return LauncherKit?.liquidGlass?.() ? requireNativeView<NativeProps>('LauncherKit', 'LiquidGlassView') : null;
  } catch {
    return null;
  }
})();

/** The nativeID of what lies behind the glass on this page: glass is only made where something is named. */
const Behind = createContext('');
export const GlassOver = ({ id, children }: { id: string; children: ReactNode }) => <Behind.Provider value={id}>{children}</Behind.Provider>;
/** Whether real glass can be drawn here. Elsewhere (samples, older phones) the drawn one stays. */
export const useLiquid = () => !!useContext(Behind) && !!Native;

/** Room round the figures for their shadow, and for the gel under a finger. It takes no room in the layout. */
const PAD = 14;
const round2 = (n: number) => +n.toFixed(4);

/** Any face's figures or letters as pieces for the glass. */
function lettered(face: ClockFont, text: string, weight: number | undefined, box: { height: number; maxWidth: number; most?: number }): Shape | null {
  const made = outline(face, text, weight);
  if (!made) return null;
  const { across, down } = sizeOf(made.wide, box);
  // Below the line a "g" or a comma reaches further down.
  const parts = made.d.filter(Boolean).map((d) => `f ${round2(across)} ${round2(down)} ${PAD} ${PAD} 0|${d}`);
  return { parts, wide: made.wide * across, high: 1000 * down, pen: 0, ends: [] };
}

type Words = {
  face: ClockFont;
  text: string;
  height: number;
  maxWidth: number;
  /** Narrow figures may be drawn out to `height`, up to so many times. */
  most?: number;
};

function Glass({ shape, low = 0, ...look }: { shape: Shape; low?: number } & Omit<NativeProps, 'behind' | 'parts' | 'pen' | 'style'>) {
  const behind = useContext(Behind);
  const still = usePowerSave() || reduceMotion();
  if (!Native) return null;
  return (
    <Native
      {...look}
      behind={behind}
      parts={shape.parts}
      pen={shape.pen}
      top={PAD}
      tall={shape.high}
      still={still}
      // `top` is a name of React Native's own too, and moved the glass down by as much: a view that stands still takes no place from it.
      style={{ position: 'static', width: shape.wide + 2 * PAD, height: shape.high + low + 2 * PAD, marginHorizontal: -PAD, marginTop: -PAD, marginBottom: -PAD - low }}
    />
  );
}

/** The time in Liquid Glass. `colours`: painted glass; without, it takes the colours of what lies behind it. */
export function GlassTime({ weight, step, clarity, colours, each, from = 0, ...words }: Words & { weight: ClockWeight; step: number; clarity: number; colours?: string[]; each?: boolean; from?: number }) {
  const { text, face } = words;
  const own = face === 'sleek' ? figures(text, { high: words.height, maxWidth: words.maxWidth, weight, pad: PAD }) : null;
  const shape = own ?? lettered(face, text, step, words);
  if (!shape) return null;
  let paints = colours ?? [];
  let ends: number[] = [];
  if (each && paints.length > 1) {
    // One colour to each figure: a ":" takes the one of the figure after it.
    let figure = from;
    paints = [...text].map((ch) => colours![(ch === ':' ? figure : figure++) % colours!.length]);
    ends = own ? own.ends : widths(face, text, step).map((part) => PAD + part * shape.wide);
  }
  return <Glass shape={shape} words={text} clarity={clarity} colours={paints} ends={ends} />;
}

/** Where each sign of a face ends, as a part of the whole. */
function widths(face: ClockFont, text: string, step: number) {
  const signs = [...text];
  const upTo = signs.map((_, i) => outline(face, signs.slice(0, i + 1).join(''), step)?.wide ?? 0);
  return upTo.map((x) => x / (upTo[upTo.length - 1] || 1));
}

/** A word in the light of the glass, for the date: whole, without an edge of its own. */
export function GlassWord({ weight, ...words }: Words & { weight?: number }) {
  const shape = lettered(words.face, words.text, weight, words);
  return shape && <Glass shape={shape} low={shape.high * 0.26} words={words.text} plain pointerEvents="none" />;
}

/** The corners a plate this high can have. Not measured yet: as those of the lowest card. */
export const cornerOf = (radius: number, high: number) => Math.min(radius, high > 0 ? high / 2 : 27);

/**
 * A plate of the same glass that fills what it stands in, behind its contents: round buttons and cards. The glass takes
 * corners as they are given: more than half the height, and each end came to a point (the owner's screenshot of 1 Jan).
 */
export function GlassPlate({ radius, dark }: { radius: number; dark?: boolean }) {
  const behind = useContext(Behind);
  const still = usePowerSave() || reduceMotion();
  const [high, setHigh] = useState(0);
  if (!Native || !behind) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => setHigh(e.nativeEvent.layout.height)}>
      <Native behind={behind} round={cornerOf(radius, high)} clarity={0.5} shade={dark ? 0.5 : 0} still={still} style={StyleSheet.absoluteFill} />
    </View>
  );
}
