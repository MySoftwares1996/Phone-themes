import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  Image,
  Modal,
  PermissionsAndroid,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type Permission,
  type TextStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SOFT_SCROLL } from '../design/softScroll';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { LauncherKit } from '../../modules/launcher-kit';
import { askToConfirm } from '../confirm';
import { Slider } from '../components/Slider';
import { clearKeptFiles, cutOutLockPhoto, pickLockPhoto, whereNow } from '../photoWallpaper';
import { Text } from '../design/systemFont';
import { noted } from '../support/errorLog';
import { CITIES } from '../widgets/parts/clock';
import {
  BUTTONS,
  addScreen,
  chooseScreen,
  CLOCK_MAX,
  CLOCK_MIN,
  clockText,
  COLORS,
  DEFAULT_LOCK,
  FONTS,
  hasWaves,
  INFO_LINES,
  loadLock,
  loadScreens,
  MAX_SCREENS,
  MAX_WIDGETS,
  removeScreen,
  saveLock,
  saveScreens,
  shareCutout,
  sharePhoto,
  SIZE_PICKS,
  STYLES,
  WALLPAPERS,
  scenePalette,
  WEIGHTS,
  WIDGETS,
  type ClockFont,
  type ClockWeight,
  type LockConfig,
  type LockWidget,
} from './config';
import { LockClock } from './LockClock';
import { Waves } from './Waves';
import { LockScreen, wallpaperOf, type LockEdit, type LockRegion } from './LockScreen';

type Section = LockRegion | 'look';
/** The first page: one large row for each thing that can change. */
const SECTIONS: { id: Section; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'clock', label: 'Clock', icon: 'time' },
  { id: 'look', label: 'Background', icon: 'image' },
  { id: 'widgets', label: 'Widgets', icon: 'apps' },
  { id: 'notes', label: 'Notifications', icon: 'notifications' },
  { id: 'buttons', label: 'Buttons', icon: 'flashlight' },
];
const NOTE_NAMES = { count: 'Count', stack: 'Stacked', list: 'List' } as const;

/** What each row shows as chosen. */
function chosen(id: Section, lock: LockConfig): string {
  const name = <T extends string>(list: { id: T; label: string }[], value: T) => list.find((x) => x.id === value)?.label ?? '';
  switch (id) {
    case 'clock':
      return name(STYLES, lock.style);
    case 'look':
      if (lock.wallpaper === 'shuffle') return 'Shuffle';
      return lock.wallpaper === 'photo' ? 'My photo' : (WALLPAPERS.find((w) => w.id === lock.wallpaper)?.name ?? 'Same as home');
    case 'widgets':
      return String(lock.widgets.length);
    case 'notes':
      return lock.privacy === 'none' ? 'Off' : NOTE_NAMES[lock.notes];
    default:
      return [lock.left, lock.right].map((b) => name(BUTTONS, b)).join(', ');
  }
}

type Picture = { lock: LockConfig; width: number; clock?: boolean };

/** Whether two pictures would look the same. Without the clock, only the wallpaper shows. */
function samePicture(a: Picture, b: Picture) {
  if (a.width !== b.width || a.clock !== b.clock) return false;
  if (a.clock) return JSON.stringify(a.lock) === JSON.stringify(b.lock);
  return a.lock.wallpaper === b.lock.wallpaper && a.lock.photo === b.lock.photo && a.lock.depth === b.lock.depth && a.lock.live === b.lock.live;
}

/**
 * A small picture of the wallpaper with the clock on it, as this style would look. Each is a drawn scene: with a slider
 * moving, only the ones that change are drawn again.
 */
const Thumb = memo(function Thumb({ lock, width, clock }: Picture) {
  const screen = useWindowDimensions();
  const scale = width / screen.width;
  const background = wallpaperOf(lock);
  const waves = hasWaves(lock);
  const scene = (layer: 'back' | 'front' | 'all') => <Waves wallpaper={background} width={screen.width} height={screen.height} moving={false} layer={layer} />;
  const now = new Date();
  return (
    <View pointerEvents="none" style={{ width, height: screen.height * scale, borderRadius: 12, overflow: 'hidden' }}>
      <View style={{ width: screen.width, height: screen.height, transformOrigin: 'top left', transform: [{ scale }] }}>
        {waves ? (
          <LinearGradient colors={scenePalette(background.id, background.colors).sky} style={StyleSheet.absoluteFill} />
        ) : background.photo ? (
          <Image source={{ uri: background.photo }} style={styles.cover} resizeMode="cover" />
        ) : (
          <LinearGradient colors={background.colors} style={StyleSheet.absoluteFill} />
        )}
        {waves && scene(lock.depth ? 'back' : 'all')}
        {clock && (
          <View style={{ paddingTop: 70, paddingHorizontal: 14 }}>
            {lock.style === 'compact' ? (
              <Text style={styles.thumbPill}>{clockText(now, lock)}</Text>
            ) : (
              <LockClock
                now={now}
                format={(d) => clockText(d, lock)}
                look={{ ...lock, size: lock.clockSize }}
                maxWidth={screen.width - 40}
                maxHeight={screen.height * 0.4}
              />
            )}
          </View>
        )}
        {waves && lock.depth && scene('front')}
      </View>
    </View>
  );
}, samePicture);

/** Earbud battery needs "Nearby devices" access (asked once, on builds that have the widget). */
function askForBuds(id: LockWidget) {
  if (id !== 'buds' || Platform.OS !== 'android' || Number(Platform.Version) < 31) return;
  PermissionsAndroid.request('android.permission.BLUETOOTH_CONNECT' as Permission).catch(noted('LockEditor'));
}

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
      accessibilityLabel={label.replace('✓ ', '')}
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

/** The two stretched styles, which alone take a font and a thickness. */
const stretched = (lock: LockConfig) => lock.style === 'tall' || lock.style === 'tallGlass';

type Setting = { lock: LockConfig; set: (p: Partial<LockConfig>) => void };

/** The font's "12" cards and the thickness. */
export function Lettering({ lock, set }: Setting) {
  const weight = Math.max(0, WEIGHTS.findIndex((w) => w.id === lock.weight));
  return (
    <>
      <Text style={[styles.groupTitle, { marginTop: 18 }]}>Font</Text>
      <ScrollView {...SOFT_SCROLL} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.fontRow}>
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
      <Text style={[styles.groupTitle, { marginTop: 18 }]}>Thickness · {WEIGHTS[weight].label}</Text>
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
    </>
  );
}

/** How strong the glass is, or how solid digits look. */
export function Looks({ lock, set }: Setting) {
  if (lock.style === 'tallGlass' || lock.style === 'rounded') {
    return (
      <>
        <Text style={[styles.groupTitle, { marginTop: 18 }]}>Glass strength</Text>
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
    );
  }
  if (lock.style !== 'tall') return null;
  return (
    <Group title="Clock look">
      <Chip label="Texture" on={lock.finish === 'texture'} onPress={() => set({ finish: 'texture' })} />
      <Chip label="Contrast" on={lock.finish === 'contrast'} onPress={() => set({ finish: 'contrast' })} />
    </Group>
  );
}

export function Swatches({ lock, set }: Setting) {
  return (
    <>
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
    </>
  );
}

/** The wave's two switches. They need a wallpaper of the app's own: a photo can't be cut apart here. */
function Motion({ lock, set }: Setting) {
  // Why the last try gave no cut-out.
  const [why, setWhy] = useState('');
  if (lock.wallpaper === 'photo') {
    if (!LauncherKit?.cutOutLockPhotoAsync) return <Text style={styles.note}>Depth for your own photo comes with the next app install.</Text>;
    const cut = () => {
      setWhy('Working on it…');
      cutOutLockPhoto(lock.photo).then((cutout) => {
        if (!cutout) return setWhy(cutout === '' ? 'Nothing in this photo can sit before the clock without hiding the time.' : 'Not ready yet. Try again in a minute, with internet on.');
        setWhy('');
        shareCutout(cutout);
        set({ cutout, depth: true });
      }).catch((e) => {
        noted('LockEditor')(e);
        setWhy('Could not read this photo. Choose it from your gallery again.');
      });
    };
    const on = lock.depth && !!lock.cutout;
    return (
      <Group title="Your photo" note={why || 'The person or thing in front of the clock. Done on your phone.'}>
        <Toggle label="Depth effect" value={on} onChange={() => (on ? set({ depth: false }) : lock.cutout ? set({ depth: true }) : cut())} />
      </Group>
    );
  }
  return (
    <Group title="Live wallpaper" note="It stays still on Battery saver.">
      <Toggle label="Depth effect" value={lock.depth} onChange={(depth) => set({ depth })} />
      <Toggle label="Moving wallpaper" value={lock.live} onChange={(live) => set({ live })} />
    </Group>
  );
}

/** A small panel at the foot of the screen being edited: its name, "Done", and a few big choices. */
function Sheet({ title, close, onClose, children }: { title: string; close: string; onClose: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  return (
    <View style={[styles.tray, { paddingBottom: insets.bottom + 12, maxHeight: height * 0.62 }]}>
      <View style={styles.trayHead}>
        <Text accessibilityRole="header" style={styles.trayTitle}>
          {title}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel={close} onPress={onClose} hitSlop={12}>
          <Text style={styles.sheetDone}>Done</Text>
        </Pressable>
      </View>
      <ScrollView {...SOFT_SCROLL}>{children}</ScrollView>
    </View>
  );
}

/**
 * A tap on the clock while editing: Font and colour, as sections down the panel. The styles, the wallpaper's
 * motion and the rest stay in their own places; this is the quick way to the look of the clock.
 */
function ClockSheet({ lock, set, onClose }: Setting & { onClose: () => void }) {
  const solid = lock.style === 'tall';
  return (
    <Sheet title="Font and colour" close="Close font and colour" onClose={onClose}>
        {stretched(lock) && <Lettering lock={lock} set={set} />}
        <Text style={[styles.groupTitle, { marginTop: 18 }]}>Colour</Text>
        <ScrollView {...SOFT_SCROLL} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.styleRow}>
          <Swatches lock={lock} set={set} />
        </ScrollView>
        <Looks lock={lock} set={set} />
        <SizeControl value={lock.clockSize} set={(clockSize) => set({ clockSize })} />
        {stretched(lock) && (
          <View style={styles.glassPair}>
            <Pressable accessibilityRole="button" accessibilityLabel="Glass" accessibilityState={{ selected: !solid }} onPress={() => set({ style: 'tallGlass' })} style={[styles.glassPick, !solid && styles.glassPickOn]}>
              <Text style={[styles.glassPickText, !solid && styles.glassPickTextOn]}>Glass</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Solid" accessibilityState={{ selected: solid }} onPress={() => set({ style: 'tall' })} style={[styles.glassPick, solid && styles.glassPickOn]}>
              <Text style={[styles.glassPickText, solid && styles.glassPickTextOn]}>Solid</Text>
            </Pressable>
          </View>
        )}
    </Sheet>
  );
}

/** A tap on the date while editing: where it goes, what stands beside it, and how the time is written. */
function DateSheet({ lock, set, onClose }: Setting & { onClose: () => void }) {
  return (
    <Sheet title="Date and time" close="Close date" onClose={onClose}>
      <DateChoices lock={lock} set={set} />
    </Sheet>
  );
}

function DateChoices({ lock, set }: Setting) {
  return (
    <>
      <Group title="Date">
        <Chip label="Above" on={lock.date === 'above'} onPress={() => set({ date: 'above' })} />
        <Chip label="Below" on={lock.date === 'below'} onPress={() => set({ date: 'below' })} />
        <Chip label="Hidden" on={lock.date === 'hidden'} onPress={() => set({ date: 'hidden' })} />
      </Group>
      <Group title="Time">
        <Chip label="12-hour" on={!lock.hour24} onPress={() => set({ hour24: false })} />
        <Chip label="24-hour" on={lock.hour24} onPress={() => set({ hour24: true })} />
        <Toggle label="Leading zero" value={lock.leadingZero} onChange={(leadingZero) => set({ leadingZero })} />
      </Group>
      <Group title="Line with the date">
        {INFO_LINES.map((i) => (
          <Chip key={i.id} label={i.label} on={lock.info === i.id} onPress={() => set({ info: i.id })} />
        ))}
      </Group>
    </>
  );
}

/** "Choose from gallery": the photo goes to every saved screen that shows one. */
function GalleryButton({ set }: { set: Setting['set'] }) {
  if (!LauncherKit?.pickLockPhotoAsync) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Choose from gallery"
      onPress={() => {
        tap();
        pickLockPhoto().then((photo) => {
          // Closed without a choice: only read again, as the photo's file may have another name now.
          if (!photo) return set({});
          sharePhoto(photo);
          set({ wallpaper: 'photo', photo, cutout: '' });
        }, noted('LockEditor'));
      }}
      style={styles.gallery}
    >
      <Ionicons name="images" size={20} color="#fff" />
      <Text style={styles.galleryText}>Choose from gallery</Text>
    </Pressable>
  );
}

const wallpaperChoices = (lock: LockConfig) => [{ id: 'same', name: 'Same as home' }, { id: 'shuffle', name: 'Shuffle hourly' }, ...(lock.photo ? [{ id: 'photo', name: 'My photo' }] : []), ...WALLPAPERS];

function WallpaperTile({ lock, set, id, name, width }: Setting & { id: string; name: string; width: number }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityState={{ selected: lock.wallpaper === id }}
      onPress={() => {
        tap();
        set({ wallpaper: id });
      }}
      style={[styles.tile, lock.wallpaper === id && styles.cardOn]}
    >
      <Thumb lock={{ ...lock, wallpaper: id }} width={width} />
      <Text style={styles.tileName} numberOfLines={1}>
        {name}
      </Text>
    </Pressable>
  );
}

/** The wallpaper panel: one's own photo, the ready ones in a row, and depth. */
function WallSheet({ lock, set, onClose }: Setting & { onClose: () => void }) {
  return (
    <Sheet title="Wallpaper" close="Close wallpaper" onClose={onClose}>
      <GalleryButton set={set} />
      <ScrollView {...SOFT_SCROLL} horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }} contentContainerStyle={styles.styleRow}>
        {wallpaperChoices(lock).map((w) => (
          <WallpaperTile key={w.id} lock={lock} set={set} id={w.id} name={w.name} width={64} />
        ))}
      </ScrollView>
      <Motion lock={lock} set={set} />
    </Sheet>
  );
}

function Options({ section, lock, set }: { section: Section; lock: LockConfig; set: (p: Partial<LockConfig>) => void }) {
  switch (section) {
    case 'clock': {
      return (
        <>
          {STYLES.map((st) => {
            const on = lock.style === st.id;
            // Choosing a style sets its own size, font and place; your colour, widgets and buttons stay.
            const look = { ...st.preset, style: st.id };
            return (
              <Pressable
                key={st.id}
                accessibilityRole="button"
                accessibilityLabel={st.label}
                accessibilityState={{ selected: on }}
                accessibilityHint={st.hint}
                onPress={() => {
                  tap();
                  set(look);
                }}
                style={({ pressed }) => [styles.card, on && styles.cardOn, pressed && { opacity: 0.7 }]}
              >
                <Thumb lock={on ? lock : { ...lock, ...look }} width={84} clock />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{st.label}</Text>
                  <Text style={styles.note}>{on ? '✓ Selected' : 'Tap to use'}</Text>
                </View>
              </Pressable>
            );
          })}
          {lock.style !== 'compact' && (
            <>
              <SizeControl value={lock.clockSize} set={(clockSize) => set({ clockSize })} />
              {stretched(lock) && <Lettering lock={lock} set={set} />}
              <Group title="Position">
                <Chip label="Top" on={lock.position === 'top'} onPress={() => set({ position: 'top' })} />
                <Chip label="Middle" on={lock.position === 'middle'} onPress={() => set({ position: 'middle' })} />
                <Chip label="Lower" on={lock.position === 'lower'} onPress={() => set({ position: 'lower' })} />
              </Group>
            </>
          )}
          <DateChoices lock={lock} set={set} />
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
          <Group title="Place">
            <Chip label="Under the clock" on={lock.widgetsAt === 'top'} onPress={() => set({ widgetsAt: 'top' })} />
            <Chip label="At the bottom" on={lock.widgetsAt === 'bottom'} onPress={() => set({ widgetsAt: 'bottom' })} />
          </Group>
          <Group title="Add">
            {WIDGETS.filter((w) => !lock.widgets.includes(w.id)).map((w) => (
              <Chip
                key={w.id}
                label={`＋ ${w.label}`}
                onPress={() => {
                  if (lock.widgets.length >= MAX_WIDGETS) return;
                  set({ widgets: [...lock.widgets, w.id] });
                  askForBuds(w.id);
                }}
              />
            ))}
          </Group>
          {(lock.widgets.includes('event') || lock.widgets.includes('note')) && (
            <Group title="Privacy" note="Anyone holding your phone can read the lock screen.">
              <Toggle label="Show event and note names" value={lock.names} onChange={(names) => set({ names })} />
            </Group>
          )}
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
          <GalleryButton set={set} />
          <View style={[styles.grid, { marginTop: 12 }]}>
            {wallpaperChoices(lock).map((w) => (
              <WallpaperTile key={w.id} lock={lock} set={set} id={w.id} name={w.name} width={88} />
            ))}
          </View>
          <Motion lock={lock} set={set} />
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
            <Chip label="Reset lock screen" onPress={() =>
                askToConfirm({
                  title: 'Reset lock screen?',
                  body: 'Your clock, widgets and colours go back to how they came. Your photo stays.',
                  action: 'Reset',
                  onYes: () => set({ ...DEFAULT_LOCK, photo: lock.photo, cutout: lock.cutout }),
                })
              }
              wide />
          </Group>
        </>
      );
  }
}

/** A small live picture of a saved screen. Swiping from one to the next leaves them all as they are. */
export const Mini = memo(function Mini({ lock, scale }: { lock: LockConfig; scale: number }) {
  const { width, height } = useWindowDimensions();
  return (
    <View pointerEvents="none" style={[styles.miniBox, { width: width * scale, height: height * scale, borderRadius: 36 * scale }]}>
      <View style={{ width, height, transformOrigin: 'top left', transform: [{ scale }] }}>
        <LockScreen config={lock} preview />
      </View>
    </View>
  );
});

/** What a few widgets look like, to pick from at a glance (sample figures, not the phone's). */
const SAMPLES: Partial<Record<LockWidget, string>> = { weather: '28°', battery: '82%', date: 'Mon 28', event: '10:30', world: '14:05', week: 'W 53', storage: '64 GB' };

/** The widgets to add, at the foot of the editor's page. */
function Tray({ lock, onAdd, onClose }: { lock: LockConfig; onAdd: (id: LockWidget) => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  return (
    <View style={[styles.tray, { paddingBottom: insets.bottom + 16 }]}>
      <View style={styles.trayHead}>
        <Text accessibilityRole="header" style={styles.trayTitle}>
          Add widgets
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close widgets" onPress={onClose} hitSlop={12}>
          <Text style={styles.sheetDone}>Done</Text>
        </Pressable>
      </View>
      <View style={styles.samples}>
        {WIDGETS.filter((w) => SAMPLES[w.id] && !lock.widgets.includes(w.id))
          .slice(0, 3)
          .map((w) => (
            <Pressable
              key={w.id}
              accessibilityRole="button"
              accessibilityLabel={`Suggested: ${w.label}`}
              onPress={() => {
                if (lock.widgets.length >= MAX_WIDGETS) return;
                tap();
                onAdd(w.id);
              }}
              style={styles.sample}
            >
              <Text style={styles.sampleValue}>{SAMPLES[w.id]}</Text>
              <Text style={styles.trayName} numberOfLines={1}>
                {w.label}
              </Text>
            </Pressable>
          ))}
      </View>
      <ScrollView {...SOFT_SCROLL} style={{ maxHeight: height * 0.3 }}>
        {WIDGETS.map((w) => {
          const on = lock.widgets.includes(w.id);
          const full = !on && lock.widgets.length >= MAX_WIDGETS;
          return (
            <Pressable
              key={w.id}
              accessibilityRole="button"
              accessibilityLabel={on ? `${w.label}, added` : `Add ${w.label}`}
              accessibilityState={{ disabled: on || full }}
              onPress={() => {
                if (on || full) return;
                tap();
                onAdd(w.id);
              }}
              style={[styles.trayRow, (on || full) && { opacity: 0.4 }]}
            >
              <Text style={styles.trayRowName}>{w.label}</Text>
              <Ionicons name={on ? 'checkmark-circle' : 'add-circle-outline'} size={22} color="#fff" />
            </Pressable>
          );
        })}
      </ScrollView>
      <Text style={styles.note}>Tap to add. Up to {MAX_WIDGETS}.</Text>
    </View>
  );
}

/**
 * Customize the lock screen, the way of the owner's video: the saved screens as cards, then the chosen one edited on
 * the screen itself. "More settings" has the lists (colour, background and the rest). Saved as you go; Cancel puts
 * the screen back as it was.
 */
export function LockEditor({ onClose, start }: { onClose: () => void; start?: 'clock' | 'wall' | 'widgets' | 'buttons' }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [page, setPage] = useState<'cards' | 'edit' | 'more'>(start === 'buttons' ? 'more' : start ? 'edit' : 'cards');
  const [section, setSection] = useState<Section | null>(start === 'buttons' ? 'buttons' : null);
  const [tray, setTray] = useState(start === 'widgets');
  const [sheet, setSheet] = useState<'clock' | 'wall' | 'date' | null>(start === 'clock' || start === 'wall' ? start : null);
  const [saved, setSaved] = useState(loadScreens);
  // The card in the middle; the one in use when the editor opens.
  const [shown, setShown] = useState(saved.at);
  const [lock, setLock] = useState(loadLock);
  // Every screen, since a photo chosen here goes to all of them.
  const [before, setBefore] = useState(loadScreens);
  useEffect(() => {
    clearKeptFiles().catch(noted('LockEditor'));
  }, []);
  // Applied to the newest settings, not the ones drawn: a chosen photo arrives after the chooser closes.
  const set = useCallback((patch: Partial<LockConfig>) => {
    const next = { ...loadLock(), ...patch };
    saveLock(next);
    setLock(next);
  }, []);
  /** Reads the screens again after one was chosen, added or removed. */
  const reread = () => {
    const next = loadScreens();
    setSaved(next);
    setShown(next.at);
    setLock(loadLock());
  };
  const customize = () => {
    tap();
    chooseScreen(shown);
    reread();
    setBefore(loadScreens());
    setPage('edit');
  };
  const newScreen = () => {
    tap();
    chooseScreen(shown);
    addScreen();
    reread();
  };
  const leaveEdit = () => {
    setTray(false);
    setSheet(null);
    reread();
    setPage('cards');
  };
  const finish = () => {
    chooseScreen(shown);
    onClose();
  };
  const back = () => {
    if (tray) return setTray(false);
    if (sheet) return setSheet(null);
    if (section) return setSection(null);
    if (page === 'more') return setPage('edit');
    if (page === 'edit') return leaveEdit();
    finish();
  };
  const onMoveWidgets = useCallback((widgetsAt: LockConfig['widgetsAt']) => {
    tap();
    set({ widgetsAt });
  }, [set]);
  const open = (which: 'clock' | 'wall' | 'date') => {
    tap();
    setTray(false);
    setSheet(which);
  };
  const edit: LockEdit = {
    onDate: () => open('date'),
    onResize: (clockSize) => set({ clockSize }),
    onClock: () => open('clock'),
    onAddWidgets: () => {
      tap();
      setSheet(null);
      setTray(true);
    },
    onRemoveWidget: (id) => {
      tap();
      set({ widgets: loadLock().widgets.filter((w) => w !== id) });
    },
    onMoveWidgets,
    onRemoveButton: (side) => {
      tap();
      set({ [side]: 'none' });
    },
    onAddButton: () => {
      tap();
      setPage('more');
      setSection('buttons');
    },
  };

  const cardScale = 0.6;
  const step = width * cardScale + 16;
  const count = saved.screens.length + (saved.screens.length < MAX_SCREENS ? 1 : 0);
  const cards = (
    <View style={[styles.fill, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}>
      <View style={styles.top}>
        <Text accessibilityRole="header" numberOfLines={1} style={styles.collectionsTitle}>
          COLLECTIONS
        </Text>
        <Pressable accessibilityRole="button" onPress={finish} hitSlop={10} style={styles.done}>
          <Text style={styles.doneText}>Done</Text>
        </Pressable>
      </View>
      <View style={styles.middle}>
        <ScrollView
          {...SOFT_SCROLL}
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={step}
          decelerationRate="fast"
          contentOffset={{ x: shown * step, y: 0 }}
          contentContainerStyle={{ paddingHorizontal: (width - width * cardScale) / 2, gap: 16, alignItems: 'center' }}
          scrollEventThrottle={32}
          onScroll={(e) => setShown(Math.min(saved.screens.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / step))))}
        >
          {saved.screens.map((screen, i) => (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={`Screen ${i + 1}`}
              accessibilityState={{ selected: i === shown }}
              onPress={() => {
                tap();
                setShown(i);
              }}
              style={[styles.miniFrame, i === shown && styles.cardOn]}
            >
              <Mini lock={i === saved.at ? lock : screen} scale={cardScale} />
            </Pressable>
          ))}
          {count > saved.screens.length && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="New screen"
              onPress={newScreen}
              style={[styles.newCard, { width: width * cardScale, height: height * cardScale }]}
            >
              <Ionicons name="add" size={40} color="#fff" />
              <Text style={styles.rowTitle}>New screen</Text>
            </Pressable>
          )}
        </ScrollView>
      </View>
      {/* One dot for each saved screen, the bright one in the middle. */}
      <View style={styles.dots} pointerEvents="none">
        {saved.screens.map((_, i) => (
          <View key={i} style={[styles.dot, i === shown && styles.dotOn]} />
        ))}
      </View>
      <View style={styles.cardButtons}>
        <Pressable accessibilityRole="button" accessibilityLabel="Customize" onPress={customize} style={({ pressed }) => [styles.customize, pressed && { opacity: 0.7 }]}>
          <Text style={styles.customizeText}>Customize</Text>
        </Pressable>
        {saved.screens.length < MAX_SCREENS && (
          <Pressable accessibilityRole="button" accessibilityLabel="Add a screen" onPress={newScreen} style={styles.plus}>
            <Ionicons name="add" size={26} color="#fff" />
          </Pressable>
        )}
        {saved.screens.length > 1 && (
          <Chip
            label="Delete"
            onPress={() =>
              askToConfirm({
                title: `Delete screen ${shown + 1}?`,
                body: 'Its clock, widgets, colours and background choice go. Your other screens stay.',
                action: 'Delete',
                onYes: () => {
                  removeScreen(shown);
                  reread();
                },
              })
            }
          />
        )}
      </View>
    </View>
  );

  const editing = (
    <View style={styles.fill}>
      <LockScreen config={lock} preview edit={edit} />
      {!tray && !sheet && (
        <>
          <View style={[styles.editBar, { top: insets.top + 8 }]} pointerEvents="box-none">
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                saveScreens(before.screens.map((s) => ({ ...s, photo: whereNow(s.photo), cutout: whereNow(s.cutout) })), before.at);
                leaveEdit();
              }}
              hitSlop={8}
              style={styles.cancel}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={leaveEdit} hitSlop={8} style={styles.done}>
              <Text style={styles.doneText}>Done</Text>
            </Pressable>
          </View>
          <View style={[styles.moreBar, { bottom: Math.max(insets.bottom, 12) + 90 }]} pointerEvents="box-none">
            <Pressable accessibilityRole="button" accessibilityLabel="Wallpaper" onPress={() => open('wall')} style={styles.barButton}>
              <Ionicons name="image" size={18} color="#fff" />
              <Text style={styles.cancelText}>Wallpaper</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="More"
              onPress={() => {
                tap();
                setPage('more');
              }}
              style={styles.barButton}
            >
              <Ionicons name="settings-sharp" size={18} color="#fff" />
              <Text style={styles.cancelText}>More</Text>
            </Pressable>
          </View>
        </>
      )}
      {sheet === 'clock' && <ClockSheet lock={lock} set={set} onClose={() => setSheet(null)} />}
      {sheet === 'date' && <DateSheet lock={lock} set={set} onClose={() => setSheet(null)} />}
      {sheet === 'wall' && <WallSheet lock={lock} set={set} onClose={() => setSheet(null)} />}
      {tray && (
        <Tray
          lock={lock}
          onAdd={(id) => {
            set({ widgets: [...loadLock().widgets, id] });
            askForBuds(id);
          }}
          onClose={() => setTray(false)}
        />
      )}
    </View>
  );

  // A live copy of the lock screen at the top of every list but Clock, whose cards are pictures already.
  const scale = section ? 0.26 : 0.34;
  const preview = (
    <View style={[styles.previewBox, { width: width * scale, height: height * scale, borderRadius: 36 * scale }]}>
      <View style={{ width, height, transformOrigin: 'top left', transform: [{ scale }] }}>
        <LockScreen
          config={lock}
          preview
          onRegion={(r) => {
            tap();
            setSection(r);
          }}
        />
      </View>
    </View>
  );
  const lists = (
    <View style={[styles.fill, { paddingTop: insets.top + 8 }]}>
      <View style={styles.top}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} hitSlop={10} style={styles.back}>
          <Ionicons name="chevron-back" size={24} color="#fff" />
        </Pressable>
        <Text accessibilityRole="header" numberOfLines={1} style={styles.topTitle}>
          {SECTIONS.find((s) => s.id === section)?.label ?? 'More'}
        </Text>
      </View>
      {/* A new page starts at its top. */}
      <ScrollView {...SOFT_SCROLL} key={section ?? 'list'} style={{ flex: 1 }} contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 28 }]}>
        {section !== 'clock' && preview}
        {section ? (
          <Options section={section} lock={lock} set={set} />
        ) : (
          SECTIONS.map((s) => (
            <Pressable
              key={s.id}
              accessibilityRole="button"
              accessibilityLabel={s.label}
              onPress={() => {
                tap();
                setSection(s.id);
              }}
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
            >
              <Ionicons name={s.icon} size={22} color="#fff" />
              <Text style={styles.rowTitle}>{s.label}</Text>
              <Text style={styles.rowValue} numberOfLines={1}>
                {chosen(s.id, lock)}
              </Text>
              <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.55)" />
            </Pressable>
          ))
        )}
      </ScrollView>
    </View>
  );

  return (
    <Modal visible animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={back}>
      {page === 'cards' ? cards : page === 'edit' ? editing : lists}
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 10 },
  back: { width: 34, height: 40, justifyContent: 'center' },
  topTitle: { flex: 1, color: '#fff', fontSize: 24, fontWeight: '700' },
  done: { backgroundColor: '#FFFFFF', borderRadius: 20, paddingHorizontal: 20, paddingVertical: 10 },
  doneText: { color: '#000', fontWeight: '700', fontSize: 15 },
  content: { paddingHorizontal: 16 },
  previewBox: { alignSelf: 'center', overflow: 'hidden', marginBottom: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingHorizontal: 18, borderRadius: 18, marginBottom: 8, backgroundColor: '#1F2026' },
  rowTitle: { color: '#fff', fontSize: 18, fontWeight: '600' },
  rowValue: { flex: 1, textAlign: 'right', color: 'rgba(255,255,255,0.6)', fontSize: 14 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 12, borderRadius: 20, marginBottom: 10, backgroundColor: '#1F2026', borderWidth: 2, borderColor: 'transparent' },
  cardOn: { borderColor: '#FFFFFF' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
  tile: { padding: 3, borderRadius: 16, borderWidth: 2, borderColor: 'transparent', alignItems: 'center' },
  tileName: { color: '#fff', fontSize: 12.5, marginTop: 4, maxWidth: 88 },
  cover: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' },
  thumbPill: { color: '#fff', fontSize: 34, fontWeight: '800', textAlign: 'center', backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 30, paddingVertical: 10 },
  groupTitle: { color: '#fff', fontSize: 16, fontWeight: '700' },
  note: { color: 'rgba(200,210,230,0.75)', fontSize: 14, marginTop: 3 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginTop: 9 },
  chip: { paddingHorizontal: 18, paddingVertical: 11, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)' },
  chipOn: { backgroundColor: '#fff' },
  chipText: { color: '#fff', fontSize: 15 },
  chipTextOn: { color: '#000', fontSize: 15, fontWeight: '700' },
  slot: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  swatch: { width: 52, height: 52, borderRadius: 26, overflow: 'hidden', borderWidth: 2, borderColor: 'rgba(255,255,255,0.25)' },
  swatchOn: { borderColor: '#FFFFFF', borderWidth: 4 },
  sizeTrack: { height: 34, borderRadius: 17, marginTop: 8 },
  fontRow: { gap: 10, paddingTop: 8 },
  fontCard: { width: 62, height: 58, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  fontCardOn: { backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)' },
  fontSample: { color: '#fff', fontSize: 28 },
  middle: { flex: 1, justifyContent: 'center' },
  miniFrame: { borderWidth: 2, borderColor: 'transparent', borderRadius: 36, padding: 2 },
  miniBox: { overflow: 'hidden' },
  newCard: { borderRadius: 36, borderWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.45)', alignItems: 'center', justifyContent: 'center', gap: 8 },
  cardButtons: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 12 },
  editBar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  cancel: { backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 20, paddingHorizontal: 18, paddingVertical: 10 },
  cancelText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  moreBar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', gap: 10 },
  barButton: { flex: 1, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', minHeight: 48, borderRadius: 24, backgroundColor: 'rgba(0,0,0,0.5)' },
  gallery: { flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', minHeight: 52, borderRadius: 26, backgroundColor: '#0A84FF' },
  galleryText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  sheetDone: { color: '#0A84FF', fontSize: 16, fontWeight: '800' },
  tray: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 14, gap: 12, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: '#1C1A22' },
  trayHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  trayTitle: { color: '#fff', fontSize: 18, fontWeight: '700' },
  samples: { flexDirection: 'row', gap: 10 },
  sample: { flex: 1, minHeight: 72, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.12)', paddingHorizontal: 4 },
  sampleValue: { color: '#fff', fontSize: 22, fontWeight: '700' },
  trayRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, paddingHorizontal: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.18)' },
  trayRowName: { color: '#fff', fontSize: 16 },
  styleRow: { gap: 9, paddingTop: 2 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 7, marginBottom: 12 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.3)' },
  dotOn: { backgroundColor: '#FFFFFF' },
  plus: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  // The Collections page: small capitals at the top, glass buttons at the foot, as on the iOS wallpaper page.
  collectionsTitle: { flex: 1, color: '#fff', fontSize: 13, fontWeight: '600', letterSpacing: 1.6, textAlign: 'center' },
  customize: { width: 262, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  customizeText: { color: '#fff', fontSize: 17, fontWeight: '600' },
  glassPair: { flexDirection: 'row', gap: 8, marginTop: 18 },
  glassPick: { flex: 1, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.06)' },
  glassPickOn: { backgroundColor: 'rgba(255,255,255,0.22)' },
  glassPickText: { color: 'rgba(255,255,255,0.8)', fontSize: 15 },
  glassPickTextOn: { color: '#fff', fontWeight: '600' },
  trayName: { color: '#fff', fontSize: 11.5, textAlign: 'center' },
});
