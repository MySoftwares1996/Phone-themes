import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import {
  Animated,
  AppState,
  BackHandler,
  Modal,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type Permission,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit } from '../../modules/launcher-kit';
import { Slider } from '../components/Slider';
import { haptic } from '../haptics';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { WALLPAPERS } from '../theme/wallpapers';
import { CITIES } from '../widgets/widgets';
import {
  BUTTONS,
  CLOCK_MAX,
  CLOCK_MIN,
  COLORS,
  DEFAULT_LOCK,
  FONTS,
  INFO_LINES,
  MAX_WIDGETS,
  SIZE_PICKS,
  STYLES,
  WEIGHTS,
  WIDGETS,
  type ClockFont,
  type ClockWeight,
  type LockConfig,
} from './config';
import { LockScreen, type LockRegion } from './LockScreen';
import { noted } from '../support/errorLog';

// ---- Who opens it: Settings › Lock screen › Customize, or touch and hold on the lock screen itself ----

let shown = false;
const listeners = new Set<() => void>();
const setShown = (v: boolean) => {
  shown = v;
  listeners.forEach((l) => l());
};
export const openLockEditor = () => setShown(true);
const useShown = () =>
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => shown,
    () => shown,
  );

/** The lock screen asked for the editor (touch and hold, then unlock): open it when the home screen is shown. */
function useLockScreenRequest() {
  useEffect(() => {
    const check = () => {
      try {
        const at = Number(LauncherKit?.getSetting('openLockEditor') ?? 0);
        if (at && Date.now() - at < 2 * 60 * 1000) {
          LauncherKit?.setSetting('openLockEditor', '0');
          setShown(true);
        }
      } catch {
        // older build
      }
    };
    check();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => sub.remove();
  }, []);
}

type Section = LockRegion | 'look' | 'style';
const SHEET_H = 330;
const SECTIONS: { id: Section; label: string }[] = [
  { id: 'style', label: 'Style' },
  { id: 'clock', label: 'Clock' },
  { id: 'widgets', label: 'Widgets' },
  { id: 'notes', label: 'Notifications' },
  { id: 'buttons', label: 'Buttons' },
  { id: 'look', label: 'Wallpaper' },
];

function Chip({ label, on, onPress, wide }: { label: string; on?: boolean; onPress: () => void; wide?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      onPress={() => {
        haptic('select');
        onPress();
      }}
      style={({ pressed }) => [styles.chip, on && styles.chipOn, wide && { paddingHorizontal: 14 }, pressed && { opacity: 0.7 }]}
    >
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

function Group({ title, children, note }: { title: string; children: ReactNode; note?: string }) {
  return (
    <View style={{ marginTop: 12 }}>
      <Text style={styles.groupTitle}>{title}</Text>
      {!!note && <Text style={styles.note}>{note}</Text>}
      <View style={styles.chips}>{children}</View>
    </View>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return <Chip label={`${value ? '✓ ' : ''}${label}`} on={value} onPress={() => onChange(!value)} wide />;
}

/** The weight that goes with a font, so picking Thin or Light shows them as they are. */
const FONT_WEIGHT: Partial<Record<ClockFont, ClockWeight>> = { thin: 'thin', light: 'light', bold: 'bold', glass: 'bold' };

/** The clock's size: drag for any size, or tap a quick pick. */
function SizeControl({ value, set }: { value: number; set: (size: number) => void }) {
  const toValue = (v: number) => Math.round(CLOCK_MIN + v * (CLOCK_MAX - CLOCK_MIN));
  return (
    <View style={{ marginTop: 12 }}>
      <Text style={styles.groupTitle}>Size · {value}</Text>
      <Slider
        value={(value - CLOCK_MIN) / (CLOCK_MAX - CLOCK_MIN)}
        onChange={(v) => {
          const next = toValue(v);
          if (next !== value) set(next);
        }}
        icon={() => null}
        accessibilityLabel="Clock size"
        orientation="horizontal"
        trackColor="rgba(255,255,255,0.12)"
        fillColor="#0A84FF"
        style={styles.sizeTrack}
      />
      <View style={styles.chips}>
        {SIZE_PICKS.map((p) => (
          <Chip key={p.label} label={p.label} on={value === p.size} onPress={() => set(p.size)} />
        ))}
      </View>
    </View>
  );
}

function Options({ section, lock, set }: { section: Section; lock: LockConfig; set: (p: Partial<LockConfig>) => void }) {
  const { settings, update } = useLauncherSettings();
  const newer = !!LauncherKit?.supportsLockScreen;
  switch (section) {
    case 'style':
      return (
        <>
          <Group title="Style" note="Sets the whole look in one tap; your colours, widgets and buttons stay.">
            {STYLES.map((st) => (
              <Pressable
                key={st.id}
                accessibilityRole="button"
                accessibilityState={{ selected: lock.style === st.id }}
                accessibilityHint={st.hint}
                onPress={() => {
                  haptic('select');
                  // A style's own colour (Neon, Digital) only replaces plain white: a colour the user chose stays.
                  const { color, ...rest } = st.preset;
                  set({ ...rest, ...(color && lock.color === 'white' ? { color } : {}), style: st.id });
                }}
                style={({ pressed }) => [styles.styleCard, lock.style === st.id && styles.chipOn, pressed && { opacity: 0.7 }]}
              >
                <Ionicons name={st.icon as keyof typeof Ionicons.glyphMap} size={18} color={lock.style === st.id ? '#000' : '#fff'} />
                <Text style={[styles.chipText, lock.style === st.id && styles.chipTextOn]}>{st.label}</Text>
              </Pressable>
            ))}
          </Group>
          <SizeControl value={lock.clockSize} set={(clockSize) => set({ clockSize })} />
          <Group title="Position">
            <Chip label="Top" on={lock.position === 'top'} onPress={() => set({ position: 'top' })} />
            <Chip label="Middle" on={lock.position === 'middle'} onPress={() => set({ position: 'middle' })} />
            <Chip label="Lower" on={lock.position === 'lower'} onPress={() => set({ position: 'lower' })} />
          </Group>
          <Group title="Align">
            <Chip label="Left" on={lock.align === 'left'} onPress={() => set({ align: 'left' })} />
            <Chip label="Centre" on={lock.align === 'center'} onPress={() => set({ align: 'center' })} />
            <Chip label="Right" on={lock.align === 'right'} onPress={() => set({ align: 'right' })} />
          </Group>
          <Group title="Weight">
            {WEIGHTS.map((w) => (
              <Chip key={w.id} label={w.label} on={lock.weight === w.id} onPress={() => set({ weight: w.id })} />
            ))}
          </Group>
          <Group title="Date">
            <Chip label="Above" on={lock.date === 'above'} onPress={() => set({ date: 'above' })} />
            <Chip label="Below" on={lock.date === 'below'} onPress={() => set({ date: 'below' })} />
            <Chip label="Hidden" on={lock.date === 'hidden'} onPress={() => set({ date: 'hidden' })} />
          </Group>
          <Group title="Time">
            <Chip label="12-hour" on={!lock.hour24} onPress={() => set({ hour24: false })} />
            <Chip label="24-hour" on={lock.hour24} onPress={() => set({ hour24: true })} />
            <Toggle label="Leading zero" value={lock.leadingZero} onChange={(leadingZero) => set({ leadingZero })} />
            <Toggle label="Seconds" value={lock.seconds} onChange={(seconds) => set({ seconds })} />
          </Group>
        </>
      );
    case 'clock':
      return (
        <>
          <Group title="Font">
            {FONTS.map((f) => (
              <Chip
                key={f.id}
                label={f.label}
                on={lock.font === f.id}
                onPress={() => set({ font: f.id, ...(FONT_WEIGHT[f.id] ? { weight: FONT_WEIGHT[f.id] } : {}) })}
              />
            ))}
          </Group>
          <Group title="Colour">
            {COLORS.map((c) => (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                accessibilityLabel={c.label}
                accessibilityState={{ selected: lock.color === c.id }}
                onPress={() => {
                  haptic('select');
                  set({ color: c.id });
                }}
                style={[styles.swatch, lock.color === c.id && styles.swatchOn]}
              >
                {c.colors.map((col, i) => (
                  <View key={i} style={{ flex: 1, backgroundColor: col }} />
                ))}
              </Pressable>
            ))}
          </Group>
          <Group title="Line with the date">
            {INFO_LINES.map((i) => (
              <Chip key={i.id} label={i.label} on={lock.info === i.id} onPress={() => set({ info: i.id })} />
            ))}
          </Group>
        </>
      );
    case 'widgets': {
      const move = (i: number, by: number) => {
        const next = [...lock.widgets];
        const j = i + by;
        if (j < 0 || j >= next.length) return;
        [next[i], next[j]] = [next[j], next[i]];
        set({ widgets: next });
      };
      return (
        <>
          <Group title={`On the lock screen (${lock.widgets.length} of ${MAX_WIDGETS})`} note="Tap ‹ › to reorder, × to remove.">
            {lock.widgets.length === 0 && <Text style={styles.note}>None yet: add some below.</Text>}
            {lock.widgets.map((w, i) => (
              <View key={w} style={[styles.chip, styles.chipOn, styles.slot]}>
                <Pressable hitSlop={12} onPress={() => move(i, -1)} accessibilityLabel="Move left">
                  <Ionicons name="chevron-back" size={16} color="#000" />
                </Pressable>
                <Text style={styles.chipTextOn}>{WIDGETS.find((x) => x.id === w)?.label}</Text>
                <Pressable hitSlop={12} onPress={() => move(i, 1)} accessibilityLabel="Move right">
                  <Ionicons name="chevron-forward" size={16} color="#000" />
                </Pressable>
                <Pressable hitSlop={12} onPress={() => set({ widgets: lock.widgets.filter((x) => x !== w) })} accessibilityLabel="Remove">
                  <Ionicons name="close-circle" size={17} color="#FF3B30" />
                </Pressable>
              </View>
            ))}
          </Group>
          <Group
            title="Add"
            note={newer ? undefined : 'Earbuds and Next alarm fill in with the next version of the app (an APK update).'}
          >
            {WIDGETS.filter((w) => !lock.widgets.includes(w.id)).map((w) => (
              <Chip
                key={w.id}
                label={`＋ ${w.label}`}
                onPress={() => {
                  if (lock.widgets.length >= MAX_WIDGETS) return;
                  set({ widgets: [...lock.widgets, w.id] });
                  // Earbud battery needs "Nearby devices" access (asked once, on builds that have the widget).
                  if (w.id === 'buds' && newer && Platform.OS === 'android' && Number(Platform.Version) >= 31) {
                    PermissionsAndroid.request('android.permission.BLUETOOTH_CONNECT' as Permission).catch(noted('LockEditor'));
                  }
                }}
              />
            ))}
          </Group>
          {lock.widgets.includes('world') && (
            <Group title="World clock city">
              {CITIES.map((c) => (
                <Chip key={c.zone} label={c.name} on={lock.worldZone === c.zone} onPress={() => set({ worldZone: c.zone })} />
              ))}
            </Group>
          )}
        </>
      );
    }
    case 'notes':
      return (
        <>
          <Group title="Show as">
            <Chip label="Count" on={lock.notes === 'count'} onPress={() => set({ notes: 'count' })} />
            <Chip label="Stack by app" on={lock.notes === 'stack'} onPress={() => set({ notes: 'stack' })} />
            <Chip label="List" on={lock.notes === 'list'} onPress={() => set({ notes: 'list' })} />
          </Group>
          <Group title="Before unlocking" note="Anyone holding your phone can see the lock screen.">
            <Chip label="Hide text (app and count)" on={lock.privacy === 'hide'} onPress={() => set({ privacy: 'hide' })} />
            <Chip label="Show text" on={lock.privacy === 'show'} onPress={() => set({ privacy: 'show' })} />
            <Chip label="Show nothing" on={lock.privacy === 'none'} onPress={() => set({ privacy: 'none' })} />
          </Group>
          <Group title="Also show">
            <Toggle label="Now playing" value={lock.media} onChange={(media) => set({ media })} />
            <Toggle label="Darker cards" value={lock.shade} onChange={(shade) => set({ shade })} />
          </Group>
        </>
      );
    case 'buttons':
      return (
        <>
          <Group title="Left button">
            {BUTTONS.map((b) => (
              <Chip key={b.id} label={b.label} on={lock.left === b.id} onPress={() => set({ left: b.id })} />
            ))}
          </Group>
          <Group title="Right button">
            {BUTTONS.map((b) => (
              <Chip key={b.id} label={b.label} on={lock.right === b.id} onPress={() => set({ right: b.id })} />
            ))}
          </Group>
        </>
      );
    default:
      return (
        <>
          <Group title="Wallpaper">
            <Chip label="Same as home" on={settings.lockWallpaper === 'same'} onPress={() => update({ lockWallpaper: 'same' })} />
            {WALLPAPERS.map((w) => (
              <Chip key={w.id} label={w.name} on={settings.lockWallpaper === w.id} onPress={() => update({ lockWallpaper: w.id })} />
            ))}
            {!!settings.lockPhoto && (
              <Chip label="My photo" on={settings.lockWallpaper === 'photo'} onPress={() => update({ lockWallpaper: 'photo' })} />
            )}
          </Group>
          <Group title="Dim">
            {[0, 0.15, 0.3, 0.45].map((d) => (
              <Chip key={d} label={d === 0 ? 'Off' : `${Math.round(d * 100)}%`} on={lock.dim === d} onPress={() => set({ dim: d })} />
            ))}
          </Group>
          <Group title="Comfort">
            <Toggle label="Darker at night (8 pm–6 am)" value={lock.nightDim} onChange={(nightDim) => set({ nightDim })} />
            <Toggle label="Charging ring" value={lock.chargeRing} onChange={(chargeRing) => set({ chargeRing })} />
            <Toggle label="Night & charging glance" value={lock.glance} onChange={(glance) => set({ glance })} />
          </Group>
          <Group title="Start over">
            <Chip label="Reset lock screen" onPress={() => set(DEFAULT_LOCK)} wide />
          </Group>
        </>
      );
  }
}

/** Changing styles: the new look settles in with a short fade and lift instead of jumping. */
function StyleChange({ children }: { children: ReactNode }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 260, useNativeDriver: true }).start();
  }, [t]);
  const scale = t.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] });
  return <Animated.View style={{ flex: 1, opacity: t, transform: [{ scale }] }}>{children}</Animated.View>;
}

/** Customize the lock screen on a live copy of it: tap a part (or a tab) and pick from the sheet. Saved as you go. */
export function LockEditor() {
  useLockScreenRequest();
  const visible = useShown();
  const insets = useSafeAreaInsets();
  const { settings, update } = useLauncherSettings();
  const [section, setSection] = useState<Section>('style');
  const lock = settings.lock;
  const set = (patch: Partial<LockConfig>) => update({ lock: { ...lock, ...patch } });
  const close = () => setShown(false);
  const { width, height } = useWindowDimensions();
  // The whole lock screen stays in view, shrunk above the options sheet (like the iPhone's editor).
  const topH = insets.top + 44;
  const previewScale = Math.min(1, Math.max(0.4, (height - topH - SHEET_H - insets.bottom - 12) / height));

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setShown(false);
      return true;
    });
    return () => sub.remove();
  }, [visible]);

  if (!visible) return null;
  return (
    <Modal visible animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
      <View style={styles.fill}>
        <View
          style={[
            styles.previewBox,
            {
              width,
              height,
              top: topH,
              transform: [{ scale: previewScale }],
              borderRadius: 36 / previewScale,
            },
          ]}
        >
          <StyleChange key={lock.style}>
          <LockScreen
            config={lock}
            preview
            selected={section === 'look' ? null : section === 'style' ? 'clock' : section}
            onRegion={(r) => {
              haptic('select');
              setSection(r);
            }}
          />
          </StyleChange>
        </View>
        <View style={[styles.top, { paddingTop: insets.top + 6 }]}>
          <Text style={styles.topTitle}>Customize lock screen</Text>
          <Pressable accessibilityRole="button" onPress={close} hitSlop={10} style={styles.done}>
            <Text style={styles.doneText}>Done</Text>
          </Pressable>
        </View>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 12, height: SHEET_H + insets.bottom }]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabBar} contentContainerStyle={styles.tabs}>
            {SECTIONS.map((s) => (
              <Chip key={s.id} label={s.label} on={section === s.id} onPress={() => setSection(s.id)} />
            ))}
          </ScrollView>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 6 }}>
            <Options section={section} lock={lock} set={set} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000' },
  previewBox: { position: 'absolute', left: 0, overflow: 'hidden', transformOrigin: 'top center' },
  top: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 8,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  topTitle: { color: '#fff', fontSize: 15, fontWeight: '700' },
  done: { position: 'absolute', right: 16, bottom: 6, backgroundColor: '#0A84FF', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 6 },
  doneText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(28,30,40,0.97)',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  tabBar: { flexGrow: 0, flexShrink: 0 },
  tabs: { gap: 7, paddingBottom: 4, alignItems: 'center' },
  groupTitle: { color: '#fff', fontSize: 14, fontWeight: '700' },
  note: { color: 'rgba(200,210,230,0.75)', fontSize: 12, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 7 },
  chip: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.1)' },
  chipOn: { backgroundColor: '#fff' },
  chipText: { color: '#fff', fontSize: 13 },
  chipTextOn: { color: '#000', fontSize: 13, fontWeight: '700' },
  slot: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 32, height: 32, borderRadius: 16, overflow: 'hidden', borderWidth: 2, borderColor: 'rgba(255,255,255,0.25)' },
  swatchOn: { borderColor: '#0A84FF', borderWidth: 3 },
  styleCard: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.1)' },
  sizeTrack: { height: 30, borderRadius: 15, marginTop: 8 },
});
