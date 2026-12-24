import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Animated,
  Modal,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type Permission,
  type TextStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit } from '../../modules/launcher-kit';
import { Slider } from '../components/Slider';
import { Text } from '../design/systemFont';
import { noted } from '../support/errorLog';
import { CITIES } from '../widgets/parts/clock';
import {
  BUTTONS,
  CLOCK_MAX,
  CLOCK_MIN,
  COLORS,
  DEFAULT_LOCK,
  FONTS,
  INFO_LINES,
  loadLock,
  MAX_WIDGETS,
  saveLock,
  SIZE_PICKS,
  STYLES,
  WALLPAPERS,
  WEIGHTS,
  WIDGETS,
  type ClockFont,
  type ClockStyle,
  type ClockWeight,
  type LockConfig,
} from './config';
import { LockScreen, type LockRegion } from './LockScreen';

type Section = LockRegion | 'look' | 'style';
const SHEET_H = 330;
const SECTIONS: { id: Section; label: string }[] = [
  { id: 'style', label: 'Style' },
  { id: 'clock', label: 'Font & Colour' },
  { id: 'widgets', label: 'Widgets' },
  { id: 'notes', label: 'Notifications' },
  { id: 'buttons', label: 'Buttons' },
  { id: 'look', label: 'Wallpaper' },
];

/** A tap felt in the hand. */
function tap() {
  try {
    LauncherKit?.haptic();
  } catch {
    // no window to tap from
  }
}

function Chip({ label, on, onPress, wide }: { label: string; on?: boolean; onPress: () => void; wide?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      onPress={() => {
        tap();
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

/** How the "12" on each font's card is drawn. */
const FONT_SAMPLE: Record<ClockFont, TextStyle> = {
  bold: { fontWeight: '800' },
  thin: { fontFamily: 'sans-serif-thin', fontWeight: '100' },
  light: { fontFamily: 'sans-serif-light', fontWeight: '300' },
  stretch: { fontFamily: 'sans-serif-condensed', fontWeight: '400' },
  mono: { fontFamily: 'monospace' },
  serif: { fontFamily: 'serif' },
  glass: { fontWeight: '800', color: 'rgba(255,255,255,0.45)' },
};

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
        fillColor="rgba(255,255,255,0.55)"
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
                  tap();
                  // A style's own colour (Neon, Digital) only replaces plain white: a colour the user chose stays.
                  const { color, ...rest } = st.preset;
                  set({ widgetsLow: false, ...rest, ...(color && lock.color === 'white' ? { color } : {}), style: st.id });
                }}
                style={({ pressed }) => [styles.styleCard, lock.style === st.id && styles.chipOn, pressed && { opacity: 0.7 }]}
              >
                <Ionicons name={st.icon as keyof typeof Ionicons.glyphMap} size={18} color={lock.style === st.id ? '#000' : '#fff'} />
                <Text style={[styles.chipText, lock.style === st.id && styles.chipTextOn]}>{st.label}</Text>
              </Pressable>
            ))}
          </Group>
          {/* Outline, Neon, Digital, Analog and the Glass font draw their digits their own way. */}
          {!(['outline', 'neon', 'digital', 'analog', 'tall', 'tallGlass', 'compact'] as ClockStyle[]).includes(lock.style) && lock.font !== 'glass' && (
            <Group title="Clock look">
              <Chip label="Texture" on={lock.finish === 'texture'} onPress={() => set({ finish: 'texture' })} />
              <Chip label="Contrast" on={lock.finish === 'contrast'} onPress={() => set({ finish: 'contrast' })} />
            </Group>
          )}
          {lock.style !== 'compact' && <SizeControl value={lock.clockSize} set={(clockSize) => set({ clockSize })} />}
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
    case 'clock': {
      const tall = lock.style === 'tall' || lock.style === 'tallGlass';
      const weight = Math.max(0, WEIGHTS.findIndex((w) => w.id === lock.weight));
      return (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.fontRow}>
            {FONTS.map((f) => (
              <Pressable
                key={f.id}
                accessibilityRole="button"
                accessibilityLabel={f.label}
                accessibilityState={{ selected: lock.font === f.id }}
                onPress={() => {
                  tap();
                  set({ font: f.id, ...(FONT_WEIGHT[f.id] ? { weight: FONT_WEIGHT[f.id] } : {}) });
                }}
                style={[styles.fontCard, lock.font === f.id && styles.fontCardOn]}
              >
                <Text style={[styles.fontSample, FONT_SAMPLE[f.id]]}>12</Text>
              </Pressable>
            ))}
          </ScrollView>
          <Text style={[styles.groupTitle, { marginTop: 12 }]}>Thickness · {WEIGHTS[weight].label}</Text>
          <Slider
            value={weight / (WEIGHTS.length - 1)}
            onChange={(v) => {
              const next = WEIGHTS[Math.round(v * (WEIGHTS.length - 1))].id;
              if (next !== lock.weight) set({ weight: next });
            }}
            icon={() => null}
            accessibilityLabel="Clock thickness"
            orientation="horizontal"
            trackColor="rgba(255,255,255,0.12)"
            fillColor="rgba(255,255,255,0.55)"
            style={styles.sizeTrack}
          />
          <Group title="Colour">
            {COLORS.map((c) => (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                accessibilityLabel={c.label}
                accessibilityState={{ selected: lock.color === c.id }}
                onPress={() => {
                  tap();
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
          {lock.style === 'tallGlass' && (
            <>
              <Text style={[styles.groupTitle, { marginTop: 12 }]}>Glass strength</Text>
              <Slider
                value={lock.clarity}
                onChange={(v) => set({ clarity: Math.round(v * 20) / 20 })}
                icon={() => null}
                accessibilityLabel="Glass strength"
                orientation="horizontal"
                trackColor="rgba(255,255,255,0.12)"
                fillColor="rgba(255,255,255,0.55)"
                style={styles.sizeTrack}
              />
            </>
          )}
          {tall && (
            <Group title="Digits">
              <Chip label="Glass" on={lock.style === 'tallGlass'} onPress={() => set({ style: 'tallGlass' })} />
              <Chip label="Solid" on={lock.style === 'tall'} onPress={() => set({ style: 'tall' })} />
            </Group>
          )}
          <Group title="Line with the date">
            {INFO_LINES.map((i) => (
              <Chip key={i.id} label={i.label} on={lock.info === i.id} onPress={() => set({ info: i.id })} />
            ))}
          </Group>
        </>
      );
    }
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
          <Group title="Add">
            {WIDGETS.filter((w) => !lock.widgets.includes(w.id)).map((w) => (
              <Chip
                key={w.id}
                label={`＋ ${w.label}`}
                onPress={() => {
                  if (lock.widgets.length >= MAX_WIDGETS) return;
                  set({ widgets: [...lock.widgets, w.id] });
                  // Earbud battery needs "Nearby devices" access (asked once, on builds that have the widget).
                  if (w.id === 'buds' && Platform.OS === 'android' && Number(Platform.Version) >= 31) {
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
            <Toggle label="Big music card" value={lock.bigMedia} onChange={(bigMedia) => set({ bigMedia })} />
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
            <Chip label="Same as home" on={lock.wallpaper === 'same'} onPress={() => set({ wallpaper: 'same' })} />
            {WALLPAPERS.map((w) => (
              <Chip key={w.id} label={w.name} on={lock.wallpaper === w.id} onPress={() => set({ wallpaper: w.id })} />
            ))}
            {!!lock.photo && <Chip label="My photo" on={lock.wallpaper === 'photo'} onPress={() => set({ wallpaper: 'photo' })} />}
            <Chip
              label="Choose a photo…"
              onPress={() => {
                LauncherKit?.pickLockPhotoAsync?.().then((photo) => photo && set({ wallpaper: 'photo', photo }), noted('LockEditor'));
              }}
              wide
            />
          </Group>
          <Group title="Dim">
            {[0, 0.15, 0.3, 0.45].map((d) => (
              <Chip key={d} label={d === 0 ? 'Off' : `${Math.round(d * 100)}%`} on={lock.dim === d} onPress={() => set({ dim: d })} />
            ))}
          </Group>
          <Group title="Comfort">
            <Toggle label="Darker at night (8 pm–6 am)" value={lock.nightDim} onChange={(nightDim) => set({ nightDim })} />
            <Toggle label="Night & charging glance" value={lock.glance} onChange={(glance) => set({ glance })} />
          </Group>
          <Group title="Start over">
            <Chip label="Reset lock screen" onPress={() => set({ ...DEFAULT_LOCK, photo: lock.photo })} wide />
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
export function LockEditor({ onClose }: { onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [section, setSection] = useState<Section>('style');
  const [lock, setLock] = useState(loadLock);
  // Applied to the newest settings, not the ones drawn: a chosen photo arrives after the chooser closes.
  const set = (patch: Partial<LockConfig>) => {
    const next = { ...loadLock(), ...patch };
    saveLock(next);
    setLock(next);
  };
  const { width, height } = useWindowDimensions();
  // The whole lock screen stays in view, shrunk above the options sheet (like the iPhone's editor).
  const topH = insets.top + 44;
  const previewScale = Math.min(1, Math.max(0.4, (height - topH - SHEET_H - insets.bottom - 12) / height));

  return (
    <Modal visible animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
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
              tap();
              setSection(r);
            }}
          />
          </StyleChange>
        </View>
        <View style={[styles.top, { paddingTop: insets.top + 6 }]}>
          <Text style={styles.topTitle}>Customize lock screen</Text>
          <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10} style={styles.done}>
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
  done: { position: 'absolute', right: 16, bottom: 6, backgroundColor: '#FFFFFF', borderRadius: 17, paddingHorizontal: 16, paddingVertical: 8 },
  doneText: { color: '#000', fontWeight: '700', fontSize: 14 },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(40,42,52,0.86)',
    boxShadow: 'inset 0px 1px 0px rgba(255,255,255,0.22)',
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
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.14)' },
  chipOn: { backgroundColor: '#fff' },
  chipText: { color: '#fff', fontSize: 13 },
  chipTextOn: { color: '#000', fontSize: 13, fontWeight: '700' },
  slot: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 32, height: 32, borderRadius: 16, overflow: 'hidden', borderWidth: 2, borderColor: 'rgba(255,255,255,0.25)' },
  swatchOn: { borderColor: '#FFFFFF', borderWidth: 3 },
  styleCard: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.14)' },
  sizeTrack: { height: 30, borderRadius: 15, marginTop: 8 },
  fontRow: { gap: 10, paddingTop: 8 },
  fontCard: { width: 58, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  fontCardOn: { backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)' },
  fontSample: { color: '#fff', fontSize: 26 },
});
