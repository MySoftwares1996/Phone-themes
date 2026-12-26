import { View } from 'react-native';

import { themed } from '../pixel/md';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { ACCENT, DIM, FILL, INK, LIFT, styles as ui, CARD } from '../components/help/ui';
import { Text } from '../design/systemFont';
import { space } from '../design/tokens';

export function Button({ title, onPress, quiet, disabled }: { title: string; onPress: () => void; quiet?: boolean; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [local.button, quiet && local.quiet, (pressed || disabled) && ui.rowPressed]}
    >
      <Text style={[local.buttonText, quiet && local.quietText]}>{title}</Text>
    </Pressable>
  );
}

/** A line of explanation inside or between cards. */
export function Note({ children }: { children: string }) {
  return <Text style={local.note}>{children}</Text>;
}

/** One choice out of many: the buttons run on to new lines, so no word is cut off. */
export function Pills<T extends string | number>({ options, value, onChange, label = (v: T) => String(v) }: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  label?: (v: T) => string;
}) {
  return (
    <View style={local.grid}>
      {options.map((o) => (
        <Pressable
          key={String(o)}
          accessibilityRole="button"
          accessibilityState={{ selected: o === value }}
          onPress={() => onChange(o)}
          style={[local.pill, o === value && local.pillOn]}
        >
          <Text style={[local.pillText, o === value && local.pillTextOn]}>{label(o)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** A number changed one step at a time, round and round. */
export function Stepper({ label, value, onChange, min, max, step = 1, show = String }: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  show?: (v: number) => string;
}) {
  const move = (by: number) => {
    const next = value + by;
    onChange(next > max ? min : next < min ? max - ((max - min) % step) : next);
  };
  return (
    <View style={local.stepper}>
      <Text style={local.stepperLabel}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: less`} onPress={() => move(-step)} style={local.round}>
        <Text style={local.sign}>−</Text>
      </Pressable>
      <Text style={local.stepperValue}>{show(value)}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: more`} onPress={() => move(step)} style={local.round}>
        <Text style={local.sign}>+</Text>
      </Pressable>
    </View>
  );
}

export const local = themed(() => ({
  button: { minHeight: 46, borderRadius: 23, paddingHorizontal: space.xl, alignItems: 'center', justifyContent: 'center', backgroundColor: ACCENT },
  quiet: { backgroundColor: CARD, boxShadow: LIFT },
  buttonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  quietText: { color: INK },
  note: { color: DIM, fontSize: 12, lineHeight: 17, marginHorizontal: space.lg },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 54 },
  stepperLabel: { flex: 1, color: INK, fontSize: 16, fontWeight: '500' },
  stepperValue: { minWidth: 84, textAlign: 'center', color: INK, fontSize: 16 },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: FILL, alignItems: 'center', justifyContent: 'center' },
  sign: { color: INK, fontSize: 20 },
  field: { color: INK, fontSize: 16, backgroundColor: CARD, borderRadius: 16, paddingHorizontal: space.lg, paddingVertical: space.md },
  block: { paddingVertical: space.md, gap: space.sm },
  text: { color: INK, fontSize: 15, lineHeight: 20 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  pill: { minHeight: 40, justifyContent: 'center', paddingHorizontal: space.lg, borderRadius: 20, backgroundColor: FILL },
  pillOn: { backgroundColor: ACCENT },
  pillText: { color: INK, fontSize: 13, fontWeight: '600' },
  pillTextOn: { color: '#FFFFFF' },
}));
