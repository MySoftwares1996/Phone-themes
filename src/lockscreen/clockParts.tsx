import { createContext, memo, useContext, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance, type StyleProp, type ViewStyle } from 'react-native';

import { Segments } from '../components/Segments';
import { Slider } from '../components/Slider';
import { feel } from '../design/feel';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { SOFT_SCROLL } from '../design/softScroll';
import { Text } from '../design/systemFont';
import { COLORS, DATES, FINISHES, fromWallpaper, FONTS, manyColors, STYLES, THICKNESS, WEIGHTS, type ClockColor, type ColorSpread, type LockConfig } from './config';
import { LockClock, LockDate, type ClockLook } from './LockClock';

/** What a clock can be changed by: for the lock screen's editor and the Notification Center's own clock. Drawn on dark. */
export type Setting = { lock: LockConfig; set: (patch: Partial<LockConfig>) => void };

/** A tap felt in the hand. */
export const tap = () => feel('tap');

/** Told by the choice in use where it lies in its strip. */
const Chosen = createContext<(x: number, wide: number) => void>(() => {});

/** Brings the choice in use to the middle of its strip, once: later on the strip stays where the finger left it. */
class Opening {
  private wide = 0;
  private at: { x: number; wide: number } | null = null;
  private done = false;
  private view: ScrollViewInstance | null = null;
  readonly is = (view: ScrollViewInstance | null) => {
    this.view = view;
  };
  readonly strip = (wide: number) => {
    this.wide = wide;
    this.look();
  };
  readonly chosen = (x: number, wide: number) => {
    this.at = { x, wide };
    this.look();
  };
  private look() {
    if (this.done || !this.wide || !this.at) return;
    this.done = true;
    const x = this.at.x - (this.wide - this.at.wide) / 2;
    if (x > 0) this.view?.scrollTo({ x, animated: false });
  }
}

/** Choices side by side, to swipe through. It opens at the one in use. */
export function Strip({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const [opening] = useState(() => new Opening());
  return (
    <ScrollView
      ref={(view) => opening.is(view)}
      {...SOFT_SCROLL}
      horizontal
      showsHorizontalScrollIndicator={false}
      onLayout={(e) => opening.strip(e.nativeEvent.layout.width)}
      style={[styles.strip, style]}
      contentContainerStyle={styles.stripIn}
    >
      <Chosen.Provider value={opening.chosen}>{children}</Chosen.Provider>
    </ScrollView>
  );
}

/** One picture to pick, with its name under it unless [bare]; the one in use has a white ring. */
export function Pick({ name, on, onPress, children, round = 20, bare }: { name: string; on: boolean; onPress: () => void; children: ReactNode; round?: number; bare?: boolean }) {
  const chosen = useContext(Chosen);
  return (
    <Pressable
      onLayout={on ? (e) => chosen(e.nativeEvent.layout.x, e.nativeEvent.layout.width) : undefined}
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityState={{ selected: on }}
      onPress={() => {
        tap();
        onPress();
      }}
      style={styles.pick}
    >
      <View style={[styles.ring, { borderRadius: round + 4 }, on && styles.ringOn]}>
        <View style={{ borderRadius: round, overflow: 'hidden' }}>{children}</View>
      </View>
      {!bare && (
        <Text numberOfLines={1} style={[styles.pickName, on && styles.pickNameOn]}>
          {name}
        </Text>
      )}
    </Pressable>
  );
}

const NINE = new Date(2027, 0, 1, 9, 41);
/** One of the choices, drawn as the clock would be with it. */
const Sample = memo(function Sample({ look }: { look: ClockLook }) {
  return (
    <View style={styles.sample} pointerEvents="none" importantForAccessibility="no-hide-descendants">
      <LockClock now={NINE} format={() => '9:41'} look={look} maxWidth={76} />
    </View>
  );
});
const sampleOf = ({ style, font, color, spread, finish, clarity, weight }: LockConfig): ClockLook => ({ style, font, color, spread, finish, clarity, weight, size: style === 'lines' ? 60 : style === 'small' ? 13 : 34 });

/** Large, in two lines or small. Choosing one brings the size it looks best at; all else stays. */
export function StylePicks({ lock, set }: Setting) {
  return (
    <Strip>
      {STYLES.map((s) => (
        <Pick key={s.id} name={s.label} on={lock.style === s.id} onPress={() => lock.style !== s.id && set({ ...s.preset, style: s.id })}>
          <Sample look={sampleOf({ ...lock, style: s.id })} />
        </Pick>
      ))}
    </Strip>
  );
}

/** Whose figures the clock has, and the date with it. */
export function FontPicks({ lock, set }: Setting) {
  return (
    <Strip>
      {FONTS.map((f) => (
        <Pick key={f.id} name={f.label} on={lock.font === f.id} onPress={() => set({ font: f.id })}>
          {/* Plain: sixteen of them made of glass take long to draw. */}
          <Sample look={sampleOf({ ...lock, font: f.id, style: 'big', finish: 'solid' })} />
        </Pick>
      ))}
    </Strip>
  );
}

/** What the figures are made of. */
export function FinishPicks({ lock, set }: Setting) {
  return (
    <Strip>
      {FINISHES.map((f) => (
        <Pick key={f.id} name={f.label} on={lock.finish === f.id} onPress={() => set({ finish: f.id })}>
          <Sample look={sampleOf({ ...lock, finish: f.id, style: 'big' })} />
        </Pick>
      ))}
    </Strip>
  );
}

/** How the date stands with the clock. */
export function DatePicks({ lock, set }: Setting) {
  return (
    <Strip>
      {DATES.map((d) => (
        <Pick key={d.id} name={d.label} on={lock.date === d.id} onPress={() => set({ date: d.id })}>
          <View style={styles.sample} pointerEvents="none" importantForAccessibility="no-hide-descendants">
            {d.id === 'hidden' ? <Text style={styles.none}>–</Text> : <DateSample look={lock} place={d.id} />}
          </View>
        </Pick>
      ))}
    </Strip>
  );
}
const DateSample = memo(function DateSample({ look: { font, color }, place }: { look: LockConfig; place: LockConfig['date'] }) {
  const flat = place === 'above' || place === 'below' || place === 'chip';
  return (
    <View style={{ transform: [{ scale: flat ? 0.62 : 0.78 }] }}>
      <LockDate now={NINE} look={{ font, color, size: 80 }} place={place} extra="" maxWidth={flat ? 130 : 100} />
    </View>
  );
});

const SOURCES = { wall: 'Match wallpaper', own: 'My own colour' };
const COUNTS = { one: 'One colour', many: 'Multi colour' };
const SPREADS: Record<ColorSpread, string> = { blend: 'Blend', each: 'Each number' };
const keys = <T extends string>(names: Record<T, string>) => Object.keys(names) as T[];

/** The clock's colour: the wallpaper's or one's own, one or several, and how several stand. */
export function ColourPicks({ lock, set }: Setting) {
  const wall = fromWallpaper(lock.color);
  const many = manyColors(lock.color);
  // The one's own chosen last, one and several: back again where they were left.
  const [own, setOwn] = useState<{ one: ClockColor; many: ClockColor }>({ one: 'white', many: 'sunset' });
  if (!wall && own[many ? 'many' : 'one'] !== lock.color) setOwn({ ...own, [many ? 'many' : 'one']: lock.color });
  const colorFor = (fromWall: boolean, several: boolean): ClockColor => (fromWall ? (several ? 'wallpaperMany' : 'wallpaper') : own[several ? 'many' : 'one']);
  return (
    <View style={styles.colours}>
      <Segments dark options={keys(SOURCES)} value={wall ? 'wall' : 'own'} name={(v) => SOURCES[v]} onChange={(v) => set({ color: colorFor(v === 'wall', many) })} />
      <Segments dark options={keys(COUNTS)} value={many ? 'many' : 'one'} name={(v) => COUNTS[v]} onChange={(v) => set({ color: colorFor(wall, v === 'many') })} />
      {many && <Segments dark options={keys(SPREADS)} value={lock.spread} name={(v) => SPREADS[v]} onChange={(spread) => set({ spread })} />}
      {wall ? (
        <Text style={styles.say}>The colours come from your wallpaper and change with it.</Text>
      ) : (
        <Strip key={many ? 'many' : 'one'}>
          {COLORS.filter((c) => !fromWallpaper(c.id) && manyColors(c.id) === many).map((c) => (
            <Pick key={c.id} name={c.label} on={lock.color === c.id} onPress={() => set({ color: c.id })} round={26}>
              <View style={styles.swatch}>
                {c.colors.map((col, i) => (
                  <View key={i} style={{ flex: 1, backgroundColor: col }} />
                ))}
              </View>
            </Pick>
          ))}
        </Strip>
      )}
    </View>
  );
}

/** From little to much, on a slim line; `end`: what much is called. `value` is 0 to 1. */
export function Line({ name, end, value, onChange }: { name: string; end?: string; value: number; onChange: (v: number) => void }) {
  return (
    <View style={styles.line}>
      <Text style={styles.lineName}>{name}</Text>
      <View style={{ flex: 1 }}>
        <Slider slim accessibilityLabel={name} value={value} onChange={onChange} trackColor="rgba(255,255,255,0.2)" fillColor="#FFFFFF" />
      </View>
      {!!end && <Text style={styles.lineEnd}>{end}</Text>}
    </View>
  );
}

/** How see-through the figures are, when they are made of glass. */
export function GlassLine({ lock, set }: Setting) {
  if (lock.finish !== 'glass') return null;
  return <Line name="Clear" end="Tinted" value={lock.clarity} onChange={(v) => set({ clarity: Math.round(v * 20) / 20 })} />;
}

/** How thick the figures are: three steps, for the faces that have more than one. */
export function ThicknessLine({ lock, set }: Setting) {
  if (!THICKNESS.has(lock.font)) return null;
  const at = Math.max(0, WEIGHTS.indexOf(lock.weight));
  return (
    <Line
      name="Thickness"
      value={at / (WEIGHTS.length - 1)}
      onChange={(v) => {
        const next = WEIGHTS[Math.round(v * (WEIGHTS.length - 1))];
        if (next !== lock.weight) set({ weight: next });
      }}
    />
  );
}

const styles = StyleSheet.create({
  strip: { marginHorizontal: -16, flexGrow: 0 },
  stripIn: { paddingHorizontal: 16, gap: 8 },
  pick: { alignItems: 'center', gap: 5 },
  ring: { padding: 2, borderWidth: 2, borderColor: 'transparent' },
  ringOn: { borderColor: '#FFFFFF' },
  pickName: { color: 'rgba(255,255,255,0.7)', fontSize: 13, maxWidth: 96, textAlign: 'center' },
  pickNameOn: { color: '#FFFFFF', fontWeight: '700' },
  sample: { width: 92, height: 76, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)', overflow: 'hidden' },
  none: { color: '#FFFFFF', fontSize: 22 },
  swatch: { width: 52, height: 52 },
  colours: { gap: 8 },
  say: { color: 'rgba(255,255,255,0.7)', fontSize: 13, textAlign: 'center', paddingVertical: 4 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52 },
  lineEnd: { color: '#FFFFFF', fontSize: 16, fontWeight: '500' },
  lineName: { color: '#FFFFFF', fontSize: 16, fontWeight: '500', width: 82 },
});
