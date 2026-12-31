import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { feel } from '../design/feel';
import { SoftPressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';
import { clock, dayTime, readyTimes } from './logic';
import { Come, Over } from './parts';
import { useColors } from './theme';

const DAYS = 30;
const STEP_MS = 5 * 60_000;

function Step({ label, value, onLess, onMore }: { label: string; value: string; onLess: () => void; onMore: () => void }) {
  const c = useColors();
  const button = (sign: string, words: string, onPress: () => void) => (
    <SoftPressable accessibilityRole="button" accessibilityLabel={words} onPress={() => { feel('tick'); onPress(); }} style={[styles.step, { backgroundColor: c.bubble }]}>
      <Text allowFontScaling={false} style={{ fontSize: 25, lineHeight: 30, color: c.ink }}>{sign}</Text>
    </SoftPressable>
  );
  return (
    <View style={styles.row}>
      <Text style={{ flex: 1, fontSize: 17, color: c.ink }}>{label}</Text>
      {button('−', `Earlier: ${label}`, onLess)}
      <Text accessibilityLiveRegion="polite" style={[styles.value, { color: c.ink }]}>{value}</Text>
      {button('+', `Later: ${label}`, onMore)}
    </View>
  );
}

/** A sheet to choose a time from now on: ready ones with one tap, or any day and any five minutes. */
export function When({ title, onChoose, onClose }: { title: string; onChoose: (at: number) => void; onClose: () => void }) {
  const c = useColors();
  const [open] = useState(() => Date.now());
  const [at, setAt] = useState(() => Math.ceil((open + 3_600_000) / STEP_MS) * STEP_MS);
  const move = (ms: number) => setAt((was) => Math.min(open + DAYS * 86_400_000, Math.max(Math.ceil((open + 60_000) / STEP_MS) * STEP_MS, was + ms)));
  const day = (n: number) => setAt((was) => { const d = new Date(was); const to = new Date(open); to.setDate(to.getDate() + n); d.setFullYear(to.getFullYear(), to.getMonth(), to.getDate()); return Math.max(open + 60_000, d.getTime()); });
  const chosen = new Date(at).toDateString();
  return (
    <Over dim onClose={onClose}>
      <View pointerEvents="box-none" style={styles.foot}>
        <Come from={60}>
          <View style={[styles.sheet, { backgroundColor: c.dark ? '#1C1C1F' : '#FFFFFF' }]}>
            <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>{title}</Text>
            <View style={styles.ready}>
              {readyTimes(new Date(open)).map((t) => (
                <SoftPressable key={t.label} accessibilityRole="button" onPress={() => onChoose(t.at)} style={[styles.quick, { backgroundColor: c.tint }]}>
                  <Text style={{ fontSize: 15.5, fontWeight: '600', color: c.blue }}>{t.label}</Text>
                  <Text style={{ fontSize: 13, color: c.dim }}>{clock(t.at)}</Text>
                </SoftPressable>
              ))}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18 }} contentContainerStyle={{ gap: 7, paddingHorizontal: 18 }}>
              {Array.from({ length: DAYS }, (_, n) => {
                const d = new Date(open);
                d.setDate(d.getDate() + n);
                const on = d.toDateString() === chosen;
                return (
                  <SoftPressable key={n} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => day(n)} style={[styles.day, { backgroundColor: on ? c.blue : c.bubble }]}>
                    <Text style={{ fontSize: 12.5, color: on ? '#fff' : c.dim }}>{n === 0 ? 'Today' : d.toLocaleDateString([], { weekday: 'short' })}</Text>
                    <Text style={{ fontSize: 18, fontWeight: '600', color: on ? '#fff' : c.ink }}>{d.getDate()}</Text>
                  </SoftPressable>
                );
              })}
            </ScrollView>
            <Step label="Hour" value={clock(at)} onLess={() => move(-3_600_000)} onMore={() => move(3_600_000)} />
            <Step label="Minutes" value={String(new Date(at).getMinutes()).padStart(2, '0')} onLess={() => move(-STEP_MS)} onMore={() => move(STEP_MS)} />
            <SoftPressable accessibilityRole="button" onPress={() => onChoose(at)} style={[styles.done, { backgroundColor: c.blue }]}>
              <Text style={{ color: '#fff', fontSize: 17, fontWeight: '600' }}>{dayTime(at, open)}</Text>
            </SoftPressable>
          </View>
        </Come>
      </View>
    </Over>
  );
}

const styles = StyleSheet.create({
  foot: { flex: 1, justifyContent: 'flex-end', padding: 10 },
  sheet: { borderRadius: 34, padding: 18, gap: 14, overflow: 'hidden' },
  title: { fontSize: 21, fontWeight: '700', textAlign: 'center' },
  ready: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quick: { flexGrow: 1, flexBasis: '46%', minHeight: 50, borderRadius: 18, alignItems: 'center', justifyContent: 'center', paddingVertical: 6 },
  day: { width: 54, height: 58, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  step: { width: 48, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  value: { minWidth: 96, textAlign: 'center', fontSize: 18, fontWeight: '600', fontVariant: ['tabular-nums'] },
  done: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
});
