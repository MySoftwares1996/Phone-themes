import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { CRYSTAL } from '../design/crystal';
import { Text } from '../design/systemFont';
import { manyColors, WEIGHTS, type ClockColor, type ClockFinish, type ClockFont, type ClockStyle, type ClockWeight, type ColorSpread, type DatePlace } from './config';
import { Face, outline } from './Face';
import { useInk } from './ink';
import { GlassTime, GlassWord, useLiquid } from './LiquidGlass';

export type ClockLook = {
  style: ClockStyle;
  font: ClockFont;
  color: ClockColor;
  spread: ColorSpread;
  finish: ClockFinish;
  clarity: number;
  weight: ClockWeight;
  size: number;
};

/** So far narrow figures are drawn out to the height asked for: more, and their thin strokes look torn. */
const DRAWN_OUT = 2.4;
const heavy = (weight: ClockWeight) => Math.max(0, WEIGHTS.indexOf(weight)) / (WEIGHTS.length - 1);

/** The time in the chosen face: large in one line, or hours over minutes. */
export function LockClock({ now, format, look, maxWidth, maxHeight = 340 }: {
  now: Date;
  /** The time as text ("9:04"). */
  format: (d: Date) => string;
  look: ClockLook;
  maxWidth: number;
  /** The most the clock may be tall. */
  maxHeight?: number;
}) {
  const text = format(now);
  const colors = useInk(look.color);
  const each = look.spread === 'each' && manyColors(look.color);
  const drawn = { face: look.font, weight: heavy(look.weight), colors, clarity: look.clarity, each, most: DRAWN_OUT };
  const height = Math.min(maxHeight, look.size);
  // As small as a word, glass or an outline cannot be read.
  const finish = look.style === 'small' && look.finish !== 'neon' && look.finish !== 'duo' ? 'solid' : look.finish;
  const [hour, minute = ''] = text.split(':');
  const lines = look.style === 'lines' && !!minute;
  // Real glass bends what lies behind it, and by itself has the colour of that.
  const liquid = useLiquid() && finish === 'glass';
  const glass = { face: look.font, weight: look.weight, step: drawn.weight, most: DRAWN_OUT, clarity: look.clarity, colours: look.color === 'wallpaper' ? undefined : colors, each };
  const half = { height: (height - GAP) / 2, maxWidth: maxWidth * 0.7 };
  return (
    <View style={styles.middle} accessible accessibilityRole="header" accessibilityLabel={text}>
      {liquid && lines ? (
        <>
          <GlassTime {...glass} {...half} text={hour.padStart(2, '0')} />
          <View style={{ height: GAP }} />
          <GlassTime {...glass} {...half} from={2} text={minute} />
        </>
      ) : liquid ? (
        <GlassTime {...glass} text={text} height={height} maxWidth={maxWidth} />
      ) : lines ? (
        <>
          <Face {...drawn} {...half} text={hour.padStart(2, '0')} finish={look.finish === 'duo' ? 'solid' : look.finish} colors={look.finish === 'duo' ? WHITE : drawn.colors} />
          <View style={{ height: GAP }} />
          <Face {...drawn} {...half} from={2} text={minute} finish={look.finish === 'duo' ? 'solid' : look.finish} />
        </>
      ) : (
        <Face {...drawn} text={text} height={height} maxWidth={maxWidth} finish={finish} />
      )}
    </View>
  );
}

/** Large words are in the middle weight, as the letters have that one only. */
function Word({ font, text, height, maxWidth, colors = WHITE, glass }: { font: ClockFont; text: string; height: number; maxWidth: number; colors?: string[]; glass?: boolean }) {
  const liquid = useLiquid() && glass;
  // A language with letters that no face has: the phone's own.
  if (!outline(font, text)) {
    return (
      <Text numberOfLines={1} style={{ color: colors[0], fontSize: height * 1.35, lineHeight: height * 1.7, fontWeight: '600', maxWidth }}>
        {text}
      </Text>
    );
  }
  return (
    <View accessible accessibilityLabel={text}>
      {liquid ? <GlassWord face={font} text={text} height={height} maxWidth={maxWidth} /> : <Face face={font} text={text} height={height} maxWidth={maxWidth} colors={colors} />}
    </View>
  );
}

const say = (now: Date, options: Intl.DateTimeFormatOptions) => now.toLocaleDateString(undefined, options);
const shortDate = (now: Date) => say(now, { weekday: 'short', day: 'numeric', month: 'short' });

/** The date's own part of the look; where it stands beside the clock is `Together`'s. `extra`: the weather or what is next. */
export function LockDate({ now, look, place, extra, maxWidth }: { now: Date; look: Pick<ClockLook, 'font' | 'color' | 'size'> & { finish?: ClockFinish }; place: DatePlace; extra: string; maxWidth: number }) {
  const { font } = look;
  const colors = useInk(look.color);
  // In the same light as the glass.
  const glass = look.finish === 'glass';
  const lit = glass && look.color === 'wallpaper';
  if (place === 'day') return <Word glass={lit} font={font} text={say(now, { weekday: 'long' })} height={dayHeight(look.size)} maxWidth={maxWidth} colors={colors} />;
  if (place === 'leaf') {
    return (
      <View style={styles.leaf} accessible accessibilityLabel={shortDate(now)}>
        <View style={styles.leafTop}>
          <Text numberOfLines={1} style={styles.leafDay}>{say(now, { weekday: 'short' }).toUpperCase()}</Text>
        </View>
        <View style={styles.leafFoot}>
          <Face face={font} text={String(now.getDate())} height={23} maxWidth={42} weight={1} colors={INK} />
        </View>
      </View>
    );
  }
  if (place === 'beside') {
    return (
      <View style={styles.column}>
        <Word glass={lit} font={font} text={say(now, { weekday: 'short' })} height={24} maxWidth={maxWidth} colors={colors} />
        <Word glass={glass} font={font} text={say(now, { day: 'numeric', month: 'short' })} height={16} maxWidth={maxWidth} />
      </View>
    );
  }
  return (
    <View key={place === 'chip' ? 'chip' : 'row'} style={[styles.row, place === 'chip' && styles.chip]}>
      <Word glass={glass && place !== 'chip'} font={font} text={shortDate(now)} height={place === 'chip' ? 13 : 14} maxWidth={extra ? maxWidth * 0.6 : maxWidth} />
      {!!extra && <Text numberOfLines={1} style={styles.extra}>{extra}</Text>}
    </View>
  );
}

/** With the day in large the clock is the small one of the two. */
const dayHeight = (size: number) => Math.min(64, Math.max(30, size * 0.36));
export const clockSizeWith = (place: DatePlace, look: Pick<ClockLook, 'style' | 'size'>) => (look.style === 'small' ? 17 : place === 'day' ? dayHeight(look.size) * 0.72 : look.size);
/** So wide the clock may be, with the date beside it. */
export const clockWidthWith = (place: DatePlace, style: ClockStyle, wide: number) => (style === 'small' ? wide * 0.4 : place === 'leaf' ? wide - 76 : place === 'beside' ? wide * 0.64 : place === 'day' ? wide * 0.45 : wide);

/** Clock and date, each as it was given, in the places the date's style gives them. */
export function Together({ now, look, place, clock, date, extra, maxWidth }: { now: Date; look: Pick<ClockLook, 'style' | 'font'>; place: DatePlace; clock: ReactNode; date: ReactNode; extra: string; maxWidth: number }) {
  if (look.style === 'small') return <View style={[styles.row, styles.small]}>{date}{clock}</View>;
  if (place !== 'day' && place !== 'leaf' && place !== 'beside') return clock;
  return (
    <View style={styles.column}>
      {/* Not under the clock: a wallpaper's front may be over its foot. */}
      {place !== 'day' && !!extra && <Text numberOfLines={1} style={styles.extra}>{extra}</Text>}
      {place === 'day' ? (
        <>
          {date}
          <View style={styles.row}>
            <Word font={look.font} text={say(now, { day: 'numeric', month: 'long' })} height={14} maxWidth={maxWidth * 0.48} />
            {clock}
          </View>
        </>
      ) : (
        <View style={styles.sides}>
          {place === 'leaf' && date}
          {clock}
          {place === 'beside' && date}
        </View>
      )}
      {place === 'day' && !!extra && <Text numberOfLines={1} style={styles.extra}>{extra}</Text>}
    </View>
  );
}

const GAP = 14;
const WHITE = ['#FFFFFF'];
const INK = ['#1B1A20'];
const styles = StyleSheet.create({
  middle: { alignItems: 'center' },
  column: { alignItems: 'center', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  // At the top, clear of the wallpaper's front over the clock's foot.
  sides: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', gap: 16 },
  small: { gap: 14, paddingVertical: 8 },
  chip: { alignSelf: 'center', minHeight: 36, paddingHorizontal: 16, borderRadius: 18, ...CRYSTAL },
  extra: { color: 'rgba(255,255,255,0.95)', fontSize: 16, fontWeight: '600', flexShrink: 1 },
  leaf: { width: 56, borderRadius: 15, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.92)' },
  leafTop: { backgroundColor: '#FF453A', alignItems: 'center', justifyContent: 'center', height: 19 },
  leafDay: { color: '#FFFFFF', fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  leafFoot: { height: 41, alignItems: 'center', justifyContent: 'center' },
});
