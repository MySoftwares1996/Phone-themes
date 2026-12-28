import { View } from 'react-native';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';

import { ui } from '../design/controls';
import { useLightScheme } from '../pixel/md';

/** One choice out of a few, side by side. */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label = (v: T) => String(v),
  enabled = () => true,
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  label?: (v: T) => string;
  /** Choices that cannot be made right now are faded. */
  enabled?: (v: T) => boolean;
}) {
  useLightScheme(); // redraw when the light or dark scheme changes
  return (
    <View style={ui.segmented}>
      {options.map((opt) => {
        const selected = opt === value;
        const off = !selected && !enabled(opt);
        return (
          <Pressable
            key={String(opt)}
            accessibilityRole="button"
            accessibilityState={{ selected, disabled: off }}
            disabled={off}
            hitSlop={{ top: 3, bottom: 3 }}
            onPress={() => onChange(opt)}
            style={[ui.segment, selected && ui.segmentOn, off && ui.segmentOff]}
          >
            <Text numberOfLines={1} style={[ui.segmentText, selected && ui.segmentTextOn]}>
              {label(opt)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
