import { createContext, memo, useContext, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { Slider } from '../components/Slider';
import { feel } from '../design/feel';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { SOFT_SCROLL } from '../design/softScroll';
import { Text } from '../design/systemFont';
import { COLORS, FONTS, STYLES, WEIGHTS, type ClockFont, type ClockWeight, type LockConfig } from './config';
import { LockClock } from './LockClock';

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

/** The two stretched styles, which alone take a font and a thickness. */
export const stretched = (lock: Pick<LockConfig, 'style'>) => lock.style === 'tall' || lock.style === 'tallGlass';

const BOX = { width: 92, height: 76 };
const NINE = new Date(2027, 0, 1, 9, 41);
/** The style's own clock, small: drawn at a size it is made for, then shrunk. */
const Sample = memo(function Sample({ id, color }: { id: LockConfig['style']; color: LockConfig['color'] }) {
  const preset = STYLES.find((s) => s.id === id)!.preset;
  const tall = id === 'tall' || id === 'tallGlass';
  const scale = tall ? 0.24 : id === 'side' ? 0.24 : 0.27;
  const wide = BOX.width / scale;
  return (
    <View style={[BOX, styles.sample]}>
      {id === 'compact' ? (
        <Text style={styles.compact}>9:41</Text>
      ) : (
        <View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={{ width: wide, transform: [{ scale }] }}>
          <LockClock
            now={NINE}
            format={() => '9:41'}
            look={{ style: id, font: preset.font ?? 'stretch', weight: preset.weight ?? 'light', color, finish: 'contrast', clarity: 0.45, size: id === 'side' ? 120 : 110 }}
            maxWidth={wide * 0.94}
            maxHeight={tall ? 230 : 300}
          />
        </View>
      )}
    </View>
  );
});

/** Every style of clock. Choosing one brings its own font, size and place; the colour and all else stay. */
export function StylePicks({ lock, set, without }: Setting & { without?: LockConfig['style'] }) {
  return (
    <Strip>
      {STYLES.filter((s) => s.id !== without).map((s) => (
        <Pick key={s.id} name={s.label} on={lock.style === s.id} onPress={() => set({ ...s.preset, style: s.id })}>
          <Sample id={s.id} color={lock.color} />
        </Pick>
      ))}
    </Strip>
  );
}

/** The weight that goes with a font, so that Thin and Light show as they are. */
const FONT_WEIGHT: Partial<Record<ClockFont, ClockWeight>> = { thin: 'thin', light: 'light', bold: 'bold', glass: 'bold' };
/** How the "12" on each font's card is drawn. */
const FONT_SAMPLE: Record<ClockFont, TextStyle> = {
  bold: { fontWeight: '800' },
  thin: { fontFamily: 'sans-serif-thin', fontWeight: '100' },
  light: { fontFamily: 'sans-serif-light', fontWeight: '300' },
  stretch: { fontFamily: 'sans-serif-condensed', fontWeight: '400' },
  mono: { fontFamily: 'monospace' },
  serif: { fontFamily: 'serif' },
  glass: { fontWeight: '800', color: 'rgba(255,255,255,0.45)' },
};

/** The fonts, for the two stretched styles. */
export function FontPicks({ lock, set }: Setting) {
  return (
    <Strip>
      {FONTS.map((f) => (
        <Pick key={f.id} name={f.label} on={lock.font === f.id} onPress={() => set({ font: f.id, ...(FONT_WEIGHT[f.id] ? { weight: FONT_WEIGHT[f.id] } : {}) })}>
          <View style={styles.font}>
            <Text style={[styles.fontText, FONT_SAMPLE[f.id]]}>12</Text>
          </View>
        </Pick>
      ))}
    </Strip>
  );
}

export function Swatches({ lock, set }: Setting) {
  return (
    <Strip>
      {COLORS.map((c) => (
        <Pick key={c.id} name={c.label} on={lock.color === c.id} onPress={() => set({ color: c.id })} round={26}>
          <View style={styles.swatch}>
            {c.colors.map((col, i) => (
              <View key={i} style={{ flex: 1, backgroundColor: col }} />
            ))}
          </View>
        </Pick>
      ))}
    </Strip>
  );
}

/** From little to much, on a slim line. `value` is 0 to 1. */
export function Line({ name, value, onChange }: { name: string; value: number; onChange: (v: number) => void }) {
  return (
    <View style={styles.line}>
      <Text style={styles.lineName}>{name}</Text>
      <View style={{ flex: 1 }}>
        <Slider slim accessibilityLabel={name} value={value} onChange={onChange} trackColor="rgba(255,255,255,0.2)" fillColor="#FFFFFF" />
      </View>
    </View>
  );
}

/** How see-through the figures are, for the styles made of glass or drawn solid. */
export function GlassLine({ lock, set }: Setting) {
  if (lock.style === 'tallGlass' || lock.style === 'rounded') {
    return <Line name="Solid" value={lock.clarity} onChange={(v) => set({ clarity: Math.round(v * 20) / 20 })} />;
  }
  return null;
}

/** How thick the figures are, for the two stretched styles. */
export function ThicknessLine({ lock, set }: Setting) {
  const at = Math.max(0, WEIGHTS.findIndex((w) => w.id === lock.weight));
  return (
    <Line
      name="Thickness"
      value={at / (WEIGHTS.length - 1)}
      onChange={(v) => {
        const next = WEIGHTS[Math.round(v * (WEIGHTS.length - 1))].id;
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
  sample: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)', overflow: 'hidden' },
  compact: { color: '#FFFFFF', fontSize: 19, fontWeight: '800' },
  font: { width: 68, height: 60, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' },
  fontText: { color: '#FFFFFF', fontSize: 28 },
  swatch: { width: 52, height: 52 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52 },
  lineName: { color: '#FFFFFF', fontSize: 16, fontWeight: '500', width: 82 },
});
