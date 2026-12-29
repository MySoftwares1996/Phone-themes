import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, PermissionsAndroid, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type Permission } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit } from '../../modules/launcher-kit';
import { useBackLayer } from '../backStack';
import { Segments } from '../components/Segments';
import { ToggleFace } from '../components/Toggle';
import { slide } from '../design/slide';
import { SOFT_SCROLL } from '../design/softScroll';
import { Text } from '../design/systemFont';
import { noted } from '../support/errorLog';
import { findDepth, hangPhoto } from '../wallpaper/choose';
import { CHOICES, nameOf, Tile } from '../wallpaper/tiles';
import { CITIES } from '../widgets/parts/clock';
import { FontPicks, GlassLine, Line, Pick, StylePicks, stretched, Strip, Swatches, tap, ThicknessLine, type Setting } from './clockParts';
import { BUTTONS, CLOCK_MAX, CLOCK_MIN, MAX_WIDGETS, WIDGETS, type ClockPlace, type DatePlace, type InfoLine, type LockButton, type LockWidget, type WidgetPlace } from './config';
import { wallpaperOf } from './LockWallpaper';

/** What the editor changes, one thing at a time. */
export type Part = 'clock' | 'date' | 'wall' | 'widgets' | 'buttons';

/** The small panel at the foot of the lock screen being edited: one subject, no taller than it must be. */
function Panel({ title, note, onBack, onClose, children }: { title: string; note?: string; onBack?: () => void; onClose: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [at] = useState(() => new Animated.Value(0));
  const leaving = useRef(false);
  useEffect(() => slide(at, 1), [at]);
  const close = () => {
    if (leaving.current) return;
    leaving.current = true;
    slide(at, 0, onClose);
  };
  useBackLayer(true, onBack ?? close);
  return (
    <View style={StyleSheet.absoluteFill}>
      {/* The lock screen above it: a tap there is a way out too. */}
      <Pressable accessibilityRole="button" accessibilityLabel={`Close ${title}`} style={styles.fill} onPress={close} />
      <Animated.View
        style={[
          styles.panel,
          { marginBottom: insets.bottom + 10, opacity: at.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }), transform: [{ translateY: at.interpolate({ inputRange: [0, 1], outputRange: [320, 0] }) }] },
        ]}
      >
        <View style={styles.head}>
          {onBack ? <Round icon="chevron-back" label="Back" onPress={onBack} /> : <View style={styles.round} />}
          <View style={styles.fill}>
            <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>
              {title}
            </Text>
            {!!note && <Text style={styles.current}>{note}</Text>}
          </View>
          <Round icon="checkmark" label="Done" onPress={close} />
        </View>
        {children}
      </Animated.View>
    </View>
  );
}

const Round = ({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={8} onPress={onPress} style={({ pressed }) => [styles.round, styles.roundOn, pressed && styles.pressed]}>
    <Ionicons name={icon} size={21} color="#FFFFFF" />
  </Pressable>
);

function OnOff({ name, note, value, onChange }: { name: string; note?: string; value: boolean; onChange: (on: boolean) => void }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={name}
      accessibilityState={{ checked: value }}
      accessibilityHint={note}
      onPress={() => {
        tap();
        onChange(!value);
      }}
      style={styles.row}
    >
      <View style={styles.fill}>
        <Text style={styles.name}>{name}</Text>
        {!!note && <Text style={styles.note}>{note}</Text>}
      </View>
      <ToggleFace value={value} />
    </Pressable>
  );
}

const CLOCK_TABS = ['style', 'colour', 'size', 'date'] as const;
type ClockTab = (typeof CLOCK_TABS)[number];
const CLOCK_TAB_NAMES: Record<ClockTab, string> = { style: 'Style', colour: 'Colour', size: 'Size', date: 'Date' };
const PLACES: Record<ClockPlace, string> = { top: 'Top', middle: 'Middle', lower: 'Lower' };
const DATES: Record<DatePlace, string> = { above: 'Above', below: 'Below', hidden: 'Hidden' };
const BESIDE: Record<InfoLine, string> = { weather: 'Weather', event: 'Next event', date: 'Nothing' };
const keys = <T extends string>(names: Record<T, string>) => Object.keys(names) as T[];

function ClockPanel({ lock, set, onClose, start }: Setting & { onClose: () => void; start: ClockTab }) {
  const [tab, setTab] = useState(start);
  const plain = lock.style === 'compact';
  return (
    <Panel title="Clock" onClose={onClose}>
      <Segments dark options={CLOCK_TABS} value={tab} name={(t) => CLOCK_TAB_NAMES[t]} onChange={setTab} />
      {tab === 'style' && (
        <>
          <StylePicks lock={lock} set={set} />
          {stretched(lock) && <FontPicks lock={lock} set={set} />}
        </>
      )}
      {tab === 'colour' && (
        <>
          <Swatches lock={lock} set={set} />
          <GlassLine lock={lock} set={set} />
          {lock.style === 'tall' && <OnOff name="See-through" value={lock.finish === 'texture'} onChange={(on) => set({ finish: on ? 'texture' : 'contrast' })} />}
        </>
      )}
      {tab === 'size' &&
        (plain ? (
          <Text style={styles.empty}>This clock is always small. Choose another style to change its size.</Text>
        ) : (
          <>
            <Line name="Size" value={(lock.clockSize - CLOCK_MIN) / (CLOCK_MAX - CLOCK_MIN)} onChange={(v) => set({ clockSize: Math.round(CLOCK_MIN + v * (CLOCK_MAX - CLOCK_MIN)) })} />
            {stretched(lock) && <ThicknessLine lock={lock} set={set} />}
            <Segments dark label="Place" options={keys(PLACES)} value={lock.position} name={(p) => PLACES[p]} onChange={(position) => set({ position })} />
          </>
        ))}
      {tab === 'date' && (
        <>
          <Segments dark label="Date" options={keys(DATES)} value={lock.date} name={(d) => DATES[d]} onChange={(date) => set({ date })} />
          {lock.date !== 'hidden' && (
            <>
              <Text style={styles.small}>Beside the date</Text>
              <Segments dark label="Beside the date" options={keys(BESIDE)} value={lock.info} name={(i) => BESIDE[i]} onChange={(info) => set({ info })} />
            </>
          )}
          <OnOff name="24-hour clock" value={lock.hour24} onChange={(hour24) => set({ hour24 })} />
          <OnOff name="Zero before the hour" note="09:41" value={lock.leadingZero} onChange={(leadingZero) => set({ leadingZero })} />
        </>
      )}
    </Panel>
  );
}

const ACROSS = 7;
const GAP = 4;
/** Every picture at once in three low rows, with nothing past an edge, and the clock above them in sight. */
const tileOf = (screen: number) => ({ width: Math.floor((Math.min(screen, 480) - 52 - GAP * (ACROSS - 1)) / ACROSS) - 8, height: 50 });

function WallPanel({ lock, set, onClose, reread }: Setting & { onClose: () => void; reread: () => void }) {
  const tile = tileOf(useWindowDimensions().width);
  // Why the last look for depth in a photo gave nothing.
  const [why, setWhy] = useState('');
  const own = lock.wallpaper === 'photo';
  const shown = lock.wallpaper === 'same' ? wallpaperOf(lock).picture?.id : lock.wallpaper;
  const photo = () => hangPhoto('lock', '', () => {}).then(reread);
  const depth = (on: boolean) => {
    set({ depth: on });
    setWhy('');
    if (!on || !own || lock.cutout) return;
    setWhy('Looking at your photo…');
    findDepth()
      .then((found) => {
        setWhy(found === 'done' ? '' : found === 'none' ? 'Nothing in this photo can stand before the clock.' : 'Not ready yet. Try again in a minute, with internet on.');
        reread();
      })
      .catch((e) => {
        noted('LockEditor')(e);
        setWhy('Could not read this photo. Choose it again.');
      });
  };
  return (
    <Panel title="Wallpaper" note={shown && nameOf(shown)} onClose={onClose}>
      <View style={styles.pictures}>
        {!!LauncherKit?.pickLockPhotoAsync && (
          <Pick bare name={lock.photo && !own ? 'Your photo' : 'Choose photo'} on={own} onPress={() => (lock.photo && !own ? set({ wallpaper: 'photo' }) : photo())} round={11}>
            <Tile id="photo" photo={lock.photo} {...tile} />
          </Pick>
        )}
        {CHOICES.map((id) => (
          <Pick key={id} bare name={nameOf(id)} on={shown === id} onPress={() => set({ wallpaper: id })} round={11}>
            <Tile id={id} {...tile} />
          </Pick>
        ))}
      </View>
      <OnOff name="Depth" note={why || (own ? 'The person or thing before the clock' : 'The picture before the clock')} value={lock.depth} onChange={depth} />
      {!own && <OnOff name="Slow movement" value={lock.live} onChange={(live) => set({ live })} />}
      <Line name="Darker" value={lock.dim / 0.45} onChange={(v) => set({ dim: Math.round(v * 9) * 0.05 })} />
    </Panel>
  );
}

const SPOTS: Record<WidgetPlace, string> = { top: 'Under the clock', bottom: 'At the foot' };
/** Earbud battery needs "Nearby devices" access: asked once. */
function askForBuds(id: LockWidget) {
  if (id !== 'buds' || Platform.OS !== 'android' || Number(Platform.Version) < 31) return;
  PermissionsAndroid.request('android.permission.BLUETOOTH_CONNECT' as Permission).catch(noted('LockEditor'));
}

function WidgetsPanel({ lock, set, onClose }: Setting & { onClose: () => void }) {
  const { height } = useWindowDimensions();
  const [cities, setCities] = useState(false);
  const has = (id: LockWidget) => lock.widgets.includes(id);
  const full = lock.widgets.length >= MAX_WIDGETS;
  if (cities) {
    return (
      <Panel title="World clock" onBack={() => setCities(false)} onClose={onClose}>
        <ScrollView {...SOFT_SCROLL} style={{ maxHeight: height * 0.36 }}>
          {CITIES.map((c) => (
            <Pressable
              key={c.zone}
              accessibilityRole="radio"
              accessibilityLabel={c.name}
              accessibilityState={{ checked: lock.worldZone === c.zone, selected: lock.worldZone === c.zone }}
              onPress={() => {
                tap();
                set({ worldZone: c.zone });
                setCities(false);
              }}
              style={styles.row}
            >
              <Text style={[styles.name, styles.fill]}>{c.name}</Text>
              {lock.worldZone === c.zone && <Ionicons name="checkmark" size={22} color="#FFFFFF" />}
            </Pressable>
          ))}
        </ScrollView>
      </Panel>
    );
  }
  // Those in use first, in the order they stand on the lock screen.
  const listed = [...lock.widgets.flatMap((id) => WIDGETS.find((w) => w.id === id) ?? []), ...WIDGETS.filter((w) => !has(w.id))];
  return (
    <Panel title={`Widgets  ${lock.widgets.length} of ${MAX_WIDGETS}`} onClose={onClose}>
      <Segments dark label="Widgets" options={keys(SPOTS)} value={lock.widgetsAt} name={(p) => SPOTS[p]} onChange={(widgetsAt) => set({ widgetsAt })} />
      <ScrollView {...SOFT_SCROLL} style={{ maxHeight: height * 0.32 }}>
        {(has('event') || has('note')) && <OnOff name="Show event and note names" note="Anyone holding your phone can read them" value={lock.names} onChange={(names) => set({ names })} />}
        {listed.map((w) => {
          const on = has(w.id);
          const city = w.id === 'world' && on ? CITIES.find((c) => c.zone === lock.worldZone)?.name : undefined;
          return (
            <View key={w.id} style={[styles.row, !on && full && styles.off]}>
              {city ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`World clock city: ${city}`} onPress={() => setCities(true)} style={[styles.fill, styles.city]}>
                  <Text style={styles.name}>{w.label}</Text>
                  <Text style={styles.value}>{city}</Text>
                  <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.6)" />
                </Pressable>
              ) : (
                <Text style={[styles.name, styles.fill]}>{w.label}</Text>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${on ? 'Remove' : 'Add'} ${w.label}`}
                accessibilityState={{ disabled: !on && full }}
                disabled={!on && full}
                hitSlop={10}
                onPress={() => {
                  tap();
                  set({ widgets: on ? lock.widgets.filter((x) => x !== w.id) : [...lock.widgets, w.id] });
                  if (!on) askForBuds(w.id);
                }}
              >
                <Ionicons name={on ? 'remove-circle' : 'add-circle'} size={30} color={on ? '#FF6961' : '#34C759'} />
              </Pressable>
            </View>
          );
        })}
      </ScrollView>
    </Panel>
  );
}

const SIDES = ['left', 'right'] as const;
type Side = (typeof SIDES)[number];
const SIDE_NAMES: Record<Side, string> = { left: 'Left', right: 'Right' };

function ButtonsPanel({ lock, set, onClose, side: first }: Setting & { onClose: () => void; side: Side }) {
  const [side, setSide] = useState(first);
  const use = (id: LockButton) => set({ [side]: id });
  return (
    <Panel title="Buttons" onClose={onClose}>
      <Segments dark label="Button" options={SIDES} value={side} name={(s) => SIDE_NAMES[s]} onChange={setSide} />
      <Strip>
        {BUTTONS.map((b) => (
          <Pick key={b.id} name={b.label} on={lock[side] === b.id} onPress={() => use(b.id)} round={29}>
            <View style={styles.button}>
              <Ionicons name={b.icon as keyof typeof Ionicons.glyphMap} size={24} color="#FFFFFF" />
            </View>
          </Pick>
        ))}
      </Strip>
    </Panel>
  );
}

/** The panel for the part being changed. */
export function EditorPanel({ part, side = 'left', reread, ...rest }: Setting & { part: Part; side?: Side; onClose: () => void; reread: () => void }) {
  switch (part) {
    case 'clock':
      return <ClockPanel {...rest} start="style" />;
    case 'date':
      return <ClockPanel {...rest} start="date" />;
    case 'wall':
      return <WallPanel {...rest} reread={reread} />;
    case 'widgets':
      return <WidgetsPanel {...rest} />;
    case 'buttons':
      return <ButtonsPanel {...rest} side={side} />;
  }
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pictures: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  panel: { marginHorizontal: 10, padding: 16, gap: 14, borderRadius: 34, overflow: 'hidden', backgroundColor: 'rgba(30,30,34,0.97)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  head: { flexDirection: 'row', alignItems: 'center' },
  title: { color: '#FFFFFF', fontSize: 18, fontWeight: '700', textAlign: 'center' },
  current: { color: 'rgba(255,255,255,0.7)', fontSize: 13, textAlign: 'center' },
  round: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  roundOn: { backgroundColor: 'rgba(255,255,255,0.14)' },
  pressed: { opacity: 0.6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 4 },
  city: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  off: { opacity: 0.4 },
  name: { color: '#FFFFFF', fontSize: 16.5, fontWeight: '500' },
  value: { flex: 1, color: 'rgba(255,255,255,0.65)', fontSize: 15, textAlign: 'right' },
  note: { color: 'rgba(255,255,255,0.65)', fontSize: 13, marginTop: 1 },
  small: { color: 'rgba(255,255,255,0.65)', fontSize: 14, marginBottom: -6, marginLeft: 6 },
  empty: { color: 'rgba(255,255,255,0.75)', fontSize: 15, lineHeight: 21, textAlign: 'center', paddingVertical: 18, paddingHorizontal: 12 },
  button: { width: 58, height: 58, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
});
