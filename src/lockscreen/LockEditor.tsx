import { useEffect, useState } from 'react';
import { Modal, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit } from '../../modules/launcher-kit';
import { Text } from '../design/systemFont';
import { holdReload } from '../hooks/updateHold';
import { noted } from '../support/errorLog';
import { useNextEvent, useWeather } from '../widgets/useWidgetData';
import { COLOUR_NAMES, COLOURS, FONT_NAMES, FONTS, LAYOUT_NAMES, WIDGET_NAMES, WIDGETS, type Layout, type Look, type Widget } from './config';
import { LockFace } from './LockFace';

const TABS = ['Clock', 'Colour', 'Widgets', 'Photo'] as const;

function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={onPress} style={[styles.chip, on && styles.chipOn]}>
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

/** A plain slider from 0 to 1: drag or tap. */
function Slider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [width, setWidth] = useState(1);
  const at = (x: number) => onChange(Math.round(Math.min(1, Math.max(0, x / width)) * 20) / 20);
  const pan = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => at(e.nativeEvent.locationX),
    onPanResponderMove: (e) => at(e.nativeEvent.locationX),
  });
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Clock size"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onChange(Math.min(1, Math.max(0, value + (e.nativeEvent.actionName === 'increment' ? 0.1 : -0.1))))}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width || 1)}
      style={styles.slider}
      {...pan.panHandlers}
    >
      {/* Touches go to the whole slider, so their position is measured from its left edge. */}
      <View pointerEvents="none" style={styles.track}>
        <View style={[styles.filled, { width: `${value * 100}%` }]} />
      </View>
      <View pointerEvents="none" style={[styles.knob, { left: `${value * 100}%` }]} />
    </View>
  );
}

/** Edits one layout's look over a live picture of it. Done keeps the changes, Cancel or Back drops them. */
export function LockEditor({
  layout,
  start,
  onDone,
  onCancel,
  onPhoto,
}: {
  layout: Layout;
  start: Look;
  onDone: (look: Look) => void;
  onCancel: () => void;
  /** A new picture was chosen: the phone keeps one, so whoever used the old one must get this one. */
  onPhoto?: (photo: string) => void;
}) {
  useEffect(() => holdReload(), []);
  const insets = useSafeAreaInsets();
  const [look, setLook] = useState(start);
  const [tab, setTab] = useState<(typeof TABS)[number]>('Clock');
  const change = (patch: Partial<Look>) => setLook((l) => ({ ...l, ...patch }));
  // Only for asking Android's permission when such a widget is added.
  const weather = useWeather(false);
  const event = useNextEvent(false);

  const toggle = (w: Widget) => {
    const on = look.widgets.includes(w);
    change({ widgets: WIDGETS.filter((x) => (x === w ? !on : look.widgets.includes(x))) });
    if (on) return;
    if (w === 'weather') weather.request();
    if (w === 'event') event.request();
    if (w === 'notifications' && !LauncherKit?.hasNotificationAccess()) LauncherKit?.requestNotificationAccess();
  };
  const choosePhoto = () => {
    LauncherKit?.pickLockPhotoAsync().then((photo) => {
      if (!photo) return;
      change({ photo });
      onPhoto?.(photo);
    }, noted('LockScreen'));
  };

  return (
    <Modal visible animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onCancel}>
      <View style={styles.fill}>
        <LockFace layout={layout} look={look} onPick={(part) => setTab(part === 'clock' ? 'Clock' : 'Widgets')} />
        <View style={[styles.top, { top: insets.top + 4 }]}>
          <Pressable accessibilityRole="button" onPress={onCancel} style={styles.topButton}>
            <Text style={styles.topText}>Cancel</Text>
          </Pressable>
          <Text style={styles.topText}>{LAYOUT_NAMES[layout]}</Text>
          <Pressable accessibilityRole="button" onPress={() => onDone(look)} style={styles.topButton}>
            <Text style={styles.topText}>Done</Text>
          </Pressable>
        </View>
        <View style={[styles.panel, { paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.row}>
            {TABS.map((t) => (
              <Chip key={t} label={t} on={tab === t} onPress={() => setTab(t)} />
            ))}
          </View>
          {tab === 'Clock' && (
            <>
              <View style={styles.row}>
                {FONTS.map((f) => (
                  <Chip key={f} label={FONT_NAMES[f]} on={look.font === f} onPress={() => change({ font: f })} />
                ))}
              </View>
              <Text style={styles.label}>Size</Text>
              <Slider value={look.size} onChange={(size) => change({ size })} />
            </>
          )}
          {tab === 'Colour' && (
            <View style={[styles.row, styles.spread]}>
              {COLOURS.map((c, i) => (
                <Pressable
                  key={c}
                  accessibilityRole="button"
                  accessibilityLabel={COLOUR_NAMES[i]}
                  accessibilityState={{ selected: look.colour === c }}
                  onPress={() => change({ colour: c })}
                  style={[styles.swatch, { backgroundColor: c }, look.colour === c && styles.swatchOn]}
                />
              ))}
            </View>
          )}
          {tab === 'Widgets' && (
            <View style={styles.row}>
              {WIDGETS.map((w) => (
                <Chip key={w} label={WIDGET_NAMES[w]} on={look.widgets.includes(w)} onPress={() => toggle(w)} />
              ))}
            </View>
          )}
          {tab === 'Photo' && (
            <View style={styles.row}>
              <Chip label="Choose photo" onPress={choosePhoto} />
              {look.photo && <Chip label="Remove photo" onPress={() => change({ photo: null })} />}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000000' },
  top: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  topButton: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 8 },
  topText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  panel: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#141824', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 16, gap: 12 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  spread: { justifyContent: 'space-between', paddingVertical: 8 },
  chip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.12)' },
  chipOn: { backgroundColor: '#FFFFFF' },
  chipText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  chipTextOn: { color: '#111111' },
  label: { color: 'rgba(255,255,255,0.65)', fontSize: 12 },
  slider: { height: 40, justifyContent: 'center', marginHorizontal: 10 },
  track: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.15)', overflow: 'hidden' },
  filled: { height: 6, backgroundColor: '#8B7BFF' },
  knob: { position: 'absolute', width: 22, height: 22, marginLeft: -11, borderRadius: 11, backgroundColor: '#FFFFFF' },
  swatch: { width: 42, height: 42, borderRadius: 21, borderWidth: 2, borderColor: 'rgba(255,255,255,0.4)' },
  swatchOn: { borderWidth: 4, borderColor: '#8B7BFF' },
});
