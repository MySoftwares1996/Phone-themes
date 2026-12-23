import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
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
  LOOKS,
  MAX_SAVED_LOCKS,
  MAX_WIDGETS,
  SIZE_PICKS,
  STYLES,
  WEIGHTS,
  WIDGETS,
  applyLook,
  type ClockFont,
  type ClockWeight,
  type Look,
  type LockConfig,
  type SavedLock,
  type WidgetTiles,
} from './config';
import { fontFor, mix } from './LockClock';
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

/** The editor's views: the gallery of looks, one part edited in place, or every setting under tabs. */
type Section = LockRegion | 'look' | 'style';
type Mode = 'gallery' | LockRegion | 'more';
const SHEET_H: Record<Mode, number> = { gallery: 300, clock: 292, widgets: 392, notes: 330, buttons: 330, more: 330 };
const MODE_TITLE: Record<Mode, string> = {
  gallery: 'Looks',
  clock: 'Clock',
  widgets: 'Widgets',
  notes: 'Notifications',
  buttons: 'Buttons',
  more: 'All settings',
};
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
                  set({ ...rest, ...(color && lock.color === 'white' ? { color } : {}), style: st.id, look: 'custom' });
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

const WIDGET_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  weather: 'partly-sunny',
  battery: 'battery-half',
  buds: 'headset',
  event: 'calendar',
  alarm: 'alarm',
  world: 'globe-outline',
  unread: 'mail-unread',
  date: 'today',
};

/** One finished look as a small card: its wallpaper-like gradient and a sample of its clock. Tap to apply. */
function LookCard({ look, on, onPress }: { look: Look; on: boolean; onPress: () => void }) {
  const p = look.preset;
  const colors = COLORS.find((c) => c.id === p.color)?.colors ?? ['#FFFFFF'];
  const stacked = ['glass', 'poster', 'dim', 'stacked'].includes(p.style ?? '');
  const sample = p.style === 'terminal' ? '09:41' : stacked ? '09\n41' : '9:41';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={`${look.label}. ${look.blurb}`}
      onPress={() => {
        haptic('select');
        onPress();
      }}
      style={({ pressed }) => [{ width: 92, opacity: pressed ? 0.75 : 1 }]}
    >
      <LinearGradient colors={look.swatch} style={[styles.lookThumb, on && styles.lookThumbOn]}>
        {p.style === 'analog' ? (
          <Ionicons name="time-outline" size={40} color="#fff" />
        ) : (
          <Text
            style={[
              fontFor(p.font ?? 'bold', p.weight ?? 'regular'),
              {
                color: p.style === 'glass' ? 'rgba(255,255,255,0.45)' : mix(colors, 0.5),
                fontSize: stacked ? 34 : p.style === 'terminal' ? 24 : 30,
                lineHeight: stacked ? 32 : 36,
                letterSpacing: 0,
                textAlign: 'center',
              },
            ]}
          >
            {sample}
          </Text>
        )}
      </LinearGradient>
      <Text style={[styles.lookLabel, on && { color: '#fff', fontWeight: '700' }]} numberOfLines={1}>
        {look.label}
      </Text>
    </Pressable>
  );
}

/** The first view: swipe through the finished looks, save the current one, jump to a part to edit. */
function GallerySheet({
  lock,
  set,
  saved,
  save,
  remove,
  go,
}: {
  lock: LockConfig;
  set: (p: Partial<LockConfig>) => void;
  saved: SavedLock[];
  save: () => void;
  remove: (id: string) => void;
  go: (m: Mode) => void;
}) {
  const current = LOOKS.find((l) => l.id === lock.look);
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 6 }} showsVerticalScrollIndicator={false}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={100}
        decelerationRate="fast"
        contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
      >
        {LOOKS.map((l) => (
          <LookCard key={l.id} look={l} on={lock.look === l.id} onPress={() => set(applyLook(lock, l))} />
        ))}
      </ScrollView>
      <Text style={styles.note}>{current ? current.blurb : 'Your own design. Pick a look to start from, or edit a part below.'}</Text>
      <Group title="Edit">
        <Chip label="Clock" onPress={() => go('clock')} wide />
        <Chip label="Widgets" onPress={() => go('widgets')} wide />
        <Chip label="Notifications" onPress={() => go('notes')} wide />
        <Chip label="Buttons" onPress={() => go('buttons')} wide />
        <Chip label="All settings" onPress={() => go('more')} wide />
      </Group>
      <Group title="My lock screens" note={saved.length === 0 ? 'Save this design to come back to it later.' : undefined}>
        <Chip label={saved.length >= MAX_SAVED_LOCKS ? 'Full' : '＋ Save this'} onPress={() => saved.length < MAX_SAVED_LOCKS && save()} wide />
        {saved.map((sv) => (
          <View key={sv.id} style={[styles.chip, styles.slot]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Use ${sv.name}`}
              onPress={() => {
                haptic('select');
                set(sv.config);
              }}
            >
              <Text style={styles.chipText}>{sv.name}</Text>
            </Pressable>
            <Pressable hitSlop={12} accessibilityRole="button" accessibilityLabel={`Delete ${sv.name}`} onPress={() => remove(sv.id)}>
              <Ionicons name="close-circle" size={17} color="rgba(255,255,255,0.6)" />
            </Pressable>
          </View>
        ))}
      </Group>
    </ScrollView>
  );
}

/** Edit the clock in place: only font, colour and size; the lock screen above changes live. */
function ClockSheet({ lock, set, more }: { lock: LockConfig; set: (p: Partial<LockConfig>) => void; more: () => void }) {
  const weight = (f: ClockFont): ClockWeight => FONT_WEIGHT[f] ?? lock.weight;
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 6 }} showsVerticalScrollIndicator={false}>
      <Text style={styles.groupTitle}>Font</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 7 }}>
        {FONTS.map((f) => (
          <Pressable
            key={f.id}
            accessibilityRole="button"
            accessibilityLabel={f.label}
            accessibilityState={{ selected: lock.font === f.id }}
            onPress={() => {
              haptic('select');
              set({ font: f.id, weight: weight(f.id) });
            }}
            style={[styles.fontCard, lock.font === f.id && styles.chipOn]}
          >
            <Text
              style={[fontFor(f.id, weight(f.id)), { fontSize: 24, letterSpacing: 0, color: lock.font === f.id ? '#000' : '#fff' }]}
            >
              09
            </Text>
            <Text style={[styles.fontName, lock.font === f.id && { color: '#000' }]}>{f.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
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
      <SizeControl value={lock.clockSize} set={(clockSize) => set({ clockSize })} />
      <Pressable accessibilityRole="button" onPress={more} hitSlop={8} style={{ marginTop: 12 }}>
        <Text style={styles.link}>More clock options</Text>
      </Pressable>
    </ScrollView>
  );
}

const TILE_CHOICES: { id: WidgetTiles; label: string }[] = [
  { id: 'solid', label: 'Solid' },
  { id: 'glass', label: 'Glass' },
  { id: 'tint', label: 'Tinted' },
  { id: 'plain', label: 'Plain' },
];

/** Edit the widgets in place: a checklist with a live count (up to four), in the order they were added. */
function WidgetsSheet({ lock, set }: { lock: LockConfig; set: (p: Partial<LockConfig>) => void }) {
  const newer = !!LauncherKit?.supportsLockScreen;
  const move = (i: number, by: number) => {
    const next = [...lock.widgets];
    const j = i + by;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    set({ widgets: next });
  };
  const toggle = (id: LockConfig['widgets'][number]) => {
    const at = lock.widgets.indexOf(id);
    if (at >= 0) {
      set({ widgets: lock.widgets.filter((x) => x !== id) });
      return;
    }
    if (lock.widgets.length >= MAX_WIDGETS) {
      haptic('heavy');
      return;
    }
    set({ widgets: [...lock.widgets, id] });
    // Earbud battery needs "Nearby devices" access (asked once, on builds that have the widget).
    if (id === 'buds' && newer && Platform.OS === 'android' && Number(Platform.Version) >= 31) {
      PermissionsAndroid.request('android.permission.BLUETOOTH_CONNECT' as Permission).catch(noted('LockEditor'));
    }
  };
  const full = lock.widgets.length >= MAX_WIDGETS;
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 6 }} showsVerticalScrollIndicator={false}>
      <Text style={styles.groupTitle} accessibilityLiveRegion="polite">
        Add widgets · {lock.widgets.length} of {MAX_WIDGETS}
      </Text>
      {!newer && <Text style={styles.note}>Earbuds and Next alarm fill in with the next version of the app (an APK update).</Text>}
      <View style={{ marginTop: 6 }}>
        {WIDGETS.map((w) => {
          const at = lock.widgets.indexOf(w.id);
          const on = at >= 0;
          const blocked = !on && full;
          return (
            <View key={w.id} style={[styles.row, blocked && { opacity: 0.45 }]}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on, disabled: blocked }}
                accessibilityLabel={w.label}
                onPress={() => {
                  haptic('select');
                  toggle(w.id);
                }}
                style={styles.rowMain}
              >
                <View style={styles.rowIcon}>
                  <Ionicons name={WIDGET_ICON[w.id] ?? 'apps'} size={18} color="#fff" />
                </View>
                <Text style={styles.rowLabel}>{w.label}</Text>
              </Pressable>
              {on && (
                <>
                  <Pressable hitSlop={10} onPress={() => move(at, -1)} accessibilityLabel={`Move ${w.label} earlier`} style={styles.rowArrow}>
                    <Ionicons name="chevron-back" size={18} color={at === 0 ? 'rgba(255,255,255,0.25)' : '#fff'} />
                  </Pressable>
                  <Pressable hitSlop={10} onPress={() => move(at, 1)} accessibilityLabel={`Move ${w.label} later`} style={styles.rowArrow}>
                    <Ionicons name="chevron-forward" size={18} color={at === lock.widgets.length - 1 ? 'rgba(255,255,255,0.25)' : '#fff'} />
                  </Pressable>
                </>
              )}
              <Ionicons name={on ? 'checkmark-circle' : 'add-circle-outline'} size={22} color={on ? '#0A84FF' : 'rgba(255,255,255,0.6)'} />
            </View>
          );
        })}
      </View>
      {lock.widgets.includes('world') && (
        <Group title="World clock city">
          {CITIES.map((c) => (
            <Chip key={c.zone} label={c.name} on={lock.worldZone === c.zone} onPress={() => set({ worldZone: c.zone })} />
          ))}
        </Group>
      )}
      <Group title="Tiles">
        {TILE_CHOICES.map((t) => (
          <Chip key={t.id} label={t.label} on={lock.tiles === t.id} onPress={() => set({ tiles: t.id })} />
        ))}
      </Group>
    </ScrollView>
  );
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

/** Customize the lock screen on a live copy of it: pick a finished look, then tap a part to edit it. Saved as you go. */
export function LockEditor() {
  useLockScreenRequest();
  const visible = useShown();
  const insets = useSafeAreaInsets();
  const { settings, update } = useLauncherSettings();
  const [mode, setMode] = useState<Mode>('gallery');
  const [more, setMore] = useState<Section>('style');
  const lock = settings.lock;
  const saved = settings.lockSaved;
  const set = (patch: Partial<LockConfig>) => update({ lock: { ...lock, ...patch } });
  const close = () => {
    setMode('gallery');
    setShown(false);
  };
  const { width, height } = useWindowDimensions();
  // The whole lock screen stays in view, shrunk above the options sheet (like the iPhone's editor).
  const topH = insets.top + 44;
  const sheetH = SHEET_H[mode];
  const previewScale = Math.min(1, Math.max(0.4, (height - topH - sheetH - insets.bottom - 12) / height));

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // Back steps out of a part first, and closes the editor from the gallery.
      if (mode !== 'gallery') setMode('gallery');
      else setShown(false);
      return true;
    });
    return () => sub.remove();
  }, [visible, mode]);

  if (!visible) return null;
  const previewPart: LockRegion | null =
    mode === 'more' ? (more === 'style' ? 'clock' : more === 'look' ? null : more) : mode === 'gallery' ? null : mode;
  const saveCurrent = () => {
    const base = LOOKS.find((l) => l.id === lock.look)?.label ?? 'My design';
    const n = saved.filter((x) => x.name.startsWith(base)).length;
    update({ lockSaved: [...saved, { id: Date.now().toString(36), name: n ? `${base} ${n + 1}` : base, config: lock }] });
    haptic('medium');
  };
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
          <StyleChange key={`${lock.look}-${lock.style}`}>
            <LockScreen
              config={lock}
              preview
              selected={previewPart}
              onRegion={(r) => {
                haptic('select');
                setMode(r);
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
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 12, height: sheetH + insets.bottom }]}>
          {mode !== 'gallery' && (
            <View style={styles.sheetHead}>
              <Pressable accessibilityRole="button" accessibilityLabel="Back to looks" onPress={() => setMode('gallery')} hitSlop={10} style={styles.back}>
                <Ionicons name="chevron-back" size={18} color="#fff" />
                <Text style={styles.backText}>Looks</Text>
              </Pressable>
              <Text style={styles.sheetTitle}>{MODE_TITLE[mode]}</Text>
              {mode !== 'more' ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setMore(mode === 'clock' ? 'style' : mode);
                    setMode('more');
                  }}
                  hitSlop={10}
                >
                  <Text style={styles.link}>All settings</Text>
                </Pressable>
              ) : (
                <View style={{ width: 70 }} />
              )}
            </View>
          )}
          {mode === 'gallery' && (
            <GallerySheet
              lock={lock}
              set={set}
              saved={saved}
              save={saveCurrent}
              remove={(id) => update({ lockSaved: saved.filter((x) => x.id !== id) })}
              go={setMode}
            />
          )}
          {mode === 'clock' && <ClockSheet lock={lock} set={set} more={() => { setMore('style'); setMode('more'); }} />}
          {mode === 'widgets' && <WidgetsSheet lock={lock} set={set} />}
          {(mode === 'notes' || mode === 'buttons') && (
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 6 }}>
              <Options section={mode} lock={lock} set={set} />
            </ScrollView>
          )}
          {mode === 'more' && (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabBar} contentContainerStyle={styles.tabs}>
                {SECTIONS.map((s) => (
                  <Chip key={s.id} label={s.label} on={more === s.id} onPress={() => setMore(s.id)} />
                ))}
              </ScrollView>
              <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 6 }}>
                <Options section={more} lock={lock} set={set} />
              </ScrollView>
            </>
          )}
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
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  sheetTitle: { color: '#fff', fontSize: 15, fontWeight: '700' },
  back: { flexDirection: 'row', alignItems: 'center', width: 70 },
  backText: { color: '#fff', fontSize: 14 },
  link: { color: '#6CB4FF', fontSize: 13, fontWeight: '600' },
  lookThumb: { width: 92, height: 124, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  lookThumbOn: { borderColor: '#fff' },
  lookLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 12, textAlign: 'center', marginTop: 5 },
  fontCard: { alignItems: 'center', justifyContent: 'center', minWidth: 64, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.1)' },
  fontName: { color: 'rgba(255,255,255,0.75)', fontSize: 11, marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.12)' },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  rowIcon: { width: 32, height: 32, borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  rowLabel: { color: '#fff', fontSize: 15 },
  rowArrow: { padding: 4 },
});
