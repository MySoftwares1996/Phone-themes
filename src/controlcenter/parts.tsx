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

export const local = themed(() => ({
  button: { minHeight: 50, borderRadius: 25, paddingHorizontal: space.xl, alignItems: 'center', justifyContent: 'center', backgroundColor: ACCENT },
  quiet: { backgroundColor: CARD, boxShadow: LIFT },
  buttonText: { color: '#FFFFFF', fontSize: 17, fontWeight: '600' },
  quietText: { color: INK },
  note: { color: DIM, fontSize: 13, lineHeight: 18, marginHorizontal: space.lg },
  field: { color: INK, fontSize: 16, backgroundColor: CARD, borderRadius: 16, paddingHorizontal: space.lg, paddingVertical: space.md },
  line: { color: INK, fontSize: 17, minHeight: 56, paddingVertical: space.md },
  block: { paddingVertical: space.md, gap: space.sm },
  text: { color: INK, fontSize: 15, lineHeight: 20 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  pill: { minHeight: 40, justifyContent: 'center', paddingHorizontal: space.lg, borderRadius: 20, backgroundColor: FILL },
  pillOn: { backgroundColor: ACCENT },
  pillText: { color: INK, fontSize: 13, fontWeight: '600' },
  pillTextOn: { color: '#FFFFFF' },
}));
