import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import {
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
import { haptic } from '../haptics';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { WALLPAPERS } from '../theme/wallpapers';
import { CITIES } from '../widgets/widgets';
import {
  BUTTONS,
  COLORS,
  DEFAULT_LOCK,
  FONTS,
  INFO_LINES,
  MAX_WIDGETS,
  WIDGETS,
  type LockConfig,
} from './config';
import { LockScreen, type LockRegion } from './LockScreen';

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

type Section = LockRegion | 'look';
const SHEET_H = 330;
const SECTIONS: { id: Section; label: string }[] = [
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

function Options({ section, lock, set }: { section: Section; lock: LockConfig; set: (p: Partial<LockConfig>) => void }) {
  const { settings, update } = useLauncherSettings();
  const newer = !!LauncherKit?.supportsLockScreen;
  switch (section) {
    case 'clock':
      return (
        <>
          <Group title="Font">
            {FONTS.map((f) => (
              <Chip key={f.id} label={f.label} on={lock.font === f.id} onPress={() => set({ font: f.id })} />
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
          <Group title="Size and seconds">
            <Chip label="Normal" on={lock.size === 'normal'} onPress={() => set({ size: 'normal' })} />
            <Chip label="Tall" on={lock.size === 'tall'} onPress={() => set({ size: 'tall' })} />
            <Toggle label="Seconds" value={lock.seconds} onChange={(seconds) => set({ seconds })} />
          </Group>
          <Group title="Line above the clock">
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
                <Pressable hitSlop={6} onPress={() => move(i, -1)} accessibilityLabel="Move left">
                  <Ionicons name="chevron-back" size={16} color="#000" />
                </Pressable>
                <Text style={styles.chipTextOn}>{WIDGETS.find((x) => x.id === w)?.label}</Text>
                <Pressable hitSlop={6} onPress={() => move(i, 1)} accessibilityLabel="Move right">
                  <Ionicons name="chevron-forward" size={16} color="#000" />
                </Pressable>
                <Pressable hitSlop={6} onPress={() => set({ widgets: lock.widgets.filter((x) => x !== w) })} accessibilityLabel="Remove">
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
                    PermissionsAndroid.request('android.permission.BLUETOOTH_CONNECT' as Permission).catch(() => {});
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
            <Toggle label="Live Alerts" value={lock.live} onChange={(live) => set({ live })} />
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
          </Group>
          <Group title="Start over">
            <Chip label="Reset lock screen" onPress={() => set(DEFAULT_LOCK)} wide />
          </Group>
        </>
      );
  }
}

/** Customize the lock screen on a live copy of it: tap a part (or a tab) and pick from the sheet. Saved as you go. */
export function LockEditor() {
  useLockScreenRequest();
  const visible = useShown();
  const insets = useSafeAreaInsets();
  const { settings, update } = useLauncherSettings();
  const [section, setSection] = useState<Section>('clock');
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
          <LockScreen
            config={lock}
            preview
            selected={section === 'look' ? null : section}
            onRegion={(r) => {
              haptic('select');
              setSection(r);
            }}
          />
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
});
