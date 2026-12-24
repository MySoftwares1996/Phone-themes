import { Pressable, StyleSheet, View } from 'react-native';

import { ACCENT, DIM, FILL, INK, LIFT, styles as ui } from '../components/help/ui';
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

export const local = StyleSheet.create({
  button: { minHeight: 46, borderRadius: 23, paddingHorizontal: space.xl, alignItems: 'center', justifyContent: 'center', backgroundColor: ACCENT },
  quiet: { backgroundColor: '#FFFFFF', boxShadow: LIFT },
  buttonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  quietText: { color: INK },
  note: { color: DIM, fontSize: 12, lineHeight: 17, marginHorizontal: space.lg },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 54 },
  stepperLabel: { flex: 1, color: INK, fontSize: 16, fontWeight: '500' },
  stepperValue: { minWidth: 84, textAlign: 'center', color: INK, fontSize: 16 },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: FILL, alignItems: 'center', justifyContent: 'center' },
  sign: { color: INK, fontSize: 20 },
  field: { color: INK, fontSize: 16, backgroundColor: '#FFFFFF', borderRadius: 16, paddingHorizontal: space.lg, paddingVertical: space.md },
  block: { paddingVertical: space.md, gap: space.sm },
  text: { color: INK, fontSize: 15, lineHeight: 20 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
