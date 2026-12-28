import { useState } from 'react';
import { View } from 'react-native';

import { Text } from '../../design/systemFont';
import { themed } from '../../pixel/md';
import { Slider } from '../Slider';
import { ACCENT, LINE, styles as ui } from './ui';

/** A choice from little to much: its name, how much it is now, and a slim line with a round knob. `value` is 0 to 1. */
export function SlideRow({ title, value, onChange, onEnd }: { title: string; value: number; onChange: (v: number) => void; onEnd?: () => void }) {
  // While the finger moves it: the row alone is drawn again, however slow the rest is.
  const [shown, setShown] = useState<number | null>(null);
  return (
    <View style={styles.row}>
      <View style={styles.words}>
        <Text style={ui.rowTitle}>{title}</Text>
        <Text style={ui.value}>{Math.round((shown ?? value) * 100)}%</Text>
      </View>
      <Slider
        slim
        accessibilityLabel={title}
        value={value}
        onChange={(v) => {
          setShown(v);
          onChange(v);
        }}
        onEnd={() => {
          setShown(null);
          onEnd?.();
        }}
        trackColor={LINE}
        fillColor={ACCENT}
      />
    </View>
  );
}

const styles = themed(() => ({
  row: { paddingTop: 14, paddingBottom: 6 },
  words: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
}));
