import { useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { SOFT_SCROLL } from '../design/softScroll';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { DEFAULT_LOCK, STYLES, type LockConfig } from '../lockscreen/config';
import { LockClock } from '../lockscreen/LockClock';
import { Lettering, Looks, Swatches } from '../lockscreen/LockEditor';
import { Text } from '../design/systemFont';
import { HoldPopup } from './HoldPopup';
import { ClockFace, type NcFace } from './NcLook';

/** The styles offered here: not "Side", which needs two tall lines; "compact" is shown as plain figures. */
const OFFERED = STYLES.filter((s) => s.id !== 'side').map((s) => ({ id: s.id, label: s.id === 'compact' ? 'Plain' : s.label }));

/** The Notification Center's large clock. A tap on it opens its glass, font and colour. */
export function NcClock({ now, size, face, onChange }: { now: number; size: number; face: NcFace; onChange: (face: NcFace) => void }) {
  const [open, setOpen] = useState(false);
  const { width } = useWindowDimensions();
  const lock: LockConfig = { ...DEFAULT_LOCK, ...face, clockSize: size };
  const set = (patch: Partial<LockConfig>) => {
    const { style, font, color, finish, clarity, weight } = { ...lock, ...patch };
    onChange({ style, font, color, finish, clarity, weight });
  };
  const stretched = face.style === 'tall' || face.style === 'tallGlass';
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Clock style" onPress={() => setOpen(true)}>
        {face.style === 'compact' ? (
          <ClockFace now={now} size={size} />
        ) : (
          <LockClock
            now={new Date(now)}
            format={(d) => d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]\.?M\.?$/i, '')}
            look={{ ...face, size }}
            maxWidth={width - 60}
            maxHeight={Math.round(size * 1.75)}
          />
        )}
      </Pressable>
      {open && (
        <HoldPopup title="Clock style" onClose={() => setOpen(false)}>
          <ScrollView {...SOFT_SCROLL} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
            {OFFERED.map((s) => (
              <Pressable key={s.id} accessibilityRole="button" accessibilityLabel={s.label} accessibilityState={{ selected: face.style === s.id }} onPress={() => set({ style: s.id })} style={[styles.chip, face.style === s.id && styles.on]}>
                <Text style={[styles.text, face.style === s.id && styles.textOn]}>{s.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {stretched && <Lettering lock={lock} set={set} />}
          {face.style !== 'compact' && (
            <View style={styles.swatches}>
              <Swatches lock={lock} set={set} />
            </View>
          )}
          <Looks lock={lock} set={set} />
        </HoldPopup>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  row: { gap: 8 },
  chip: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.14)' },
  on: { backgroundColor: '#FFFFFF' },
  text: { color: '#FFFFFF', fontSize: 14 },
  textOn: { color: '#000000', fontWeight: '700' },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 8 },
});
