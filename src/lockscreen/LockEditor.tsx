import { useState, type ReactNode } from 'react';
import { Alert, KeyboardAvoidingView, Modal, PanResponder, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit } from '../../modules/launcher-kit';
import { Text, TextInput } from '../design/systemFont';
import { useMinute } from '../hooks/useMinute';
import { noted } from '../support/errorLog';
import { useNextEvent, useWeather } from '../widgets/useWidgetData';
import {
  BACKGROUNDS,
  CLOCK_NAMES,
  CLOCKS,
  COLOUR_NAMES,
  COLOURS,
  DEFAULT_LOOKS,
  FINISHES,
  SCENES,
  WIDGET_NAMES,
  WIDGETS,
  type Layout,
  type Look,
  type Part,
  type Widget,
} from './config';
import { Clock } from './Clock';
import { LockFace } from './LockFace';
import { LockFoot } from './LockFoot';

const SCENE_NAMES = ['Aurora', 'Slate', 'Sunset', 'Black', 'Forest', 'Amber'];
const PART_NAMES: Record<Part, string> = { facts: 'Info card', music: 'Music', note: 'My note', notifications: 'Notifications' };

function Choices<T extends string | number | boolean>({
  title,
  options,
  value,
  onChange,
}: {
  title: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <>
      <Text style={styles.label}>{title}</Text>
      <View style={styles.row}>
        {options.map(([v, name]) => (
          <Big key={String(v)} label={name} on={v === value} onPress={() => onChange(v)} />
        ))}
      </View>
    </>
  );
}

function Big({ label, on, onPress, children }: { label: string; on?: boolean; onPress: () => void; children?: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={children ? label : undefined}
      accessibilityState={{ selected: !!on }}
      onPress={onPress}
      style={[styles.big, on && styles.bigOn]}
    >
      {children ?? <Text style={styles.bigText}>{label}</Text>}
    </Pressable>
  );
}

/** A plain slider from 0 to 1: drag or tap. */
function Slider({ title, value, onChange }: { title: string; value: number; onChange: (v: number) => void }) {
  const [width, setWidth] = useState(1);
  const at = (x: number) => onChange(Math.round(Math.min(1, Math.max(0, x / width)) * 20) / 20);
  const pan = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => at(e.nativeEvent.locationX),
    onPanResponderMove: (e) => at(e.nativeEvent.locationX),
  });
  return (
    <>
      <Text style={styles.label}>{title}</Text>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={title}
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
    </>
  );
}

const TABS = [
  ['clock', 'Clock'],
  ['background', 'Background'],
  ['cards', 'Widgets'],
  ['buttons', 'Buttons'],
] as const;
type Tab = (typeof TABS)[number][0];

/**
 * Edits one layout's look on the lock screen itself, drawn full size, with the choices in a drawer at the bottom. Done
 * keeps the changes, Close drops them, and tapping the open tab again puts the drawer away to see the whole screen.
 */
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
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const now = useMinute();
  const [tab, setTab] = useState<Tab | null>('clock');
  // Each change keeps the look before it, for Undo; dragging one slider counts as one change.
  const [{ look, past, last }, setState] = useState({ look: start, past: [] as Look[], last: '' });
  const change = (patch: Partial<Look>) =>
    setState((s) => {
      const key = Object.keys(patch).join();
      const again = key === s.last && ('size' in patch || 'dim' in patch || 'blur' in patch || 'solid' in patch || 'greeting' in patch);
      return { look: { ...s.look, ...patch }, past: again ? s.past : [...s.past, s.look], last: key };
    });
  const undo = () => setState((s) => (s.past.length ? { look: s.past[s.past.length - 1], past: s.past.slice(0, -1), last: '' } : s));
  // Only for asking Android's permission when such a widget is added.
  const weather = useWeather(false);
  const event = useNextEvent(false);

  const toggle = (w: Widget) => {
    const on = look.widgets.includes(w);
    change({ widgets: WIDGETS.filter((x) => (x === w ? !on : look.widgets.includes(x))) });
    if (on) return;
    if (w === 'weather') weather.request();
    if (w === 'event') event.request();
  };
  const resize = (by: number) => change({ size: Math.round(Math.min(1, Math.max(0, look.size + by)) * 20) / 20 });
  const move = (part: Part, by: number) => {
    const order = [...look.order];
    const from = order.indexOf(part);
    const to = from + by;
    if (to < 0 || to >= order.length) return;
    [order[from], order[to]] = [order[to], order[from]];
    change({ order });
  };
  const choosePhoto = () => {
    LauncherKit?.pickLockPhotoAsync().then((photo) => {
      if (!photo) return;
      // The phone deletes the picture used before, so Undo must not bring back its address.
      setState((s) => ({
        look: { ...s.look, photo, sky: false },
        past: [...s.past, s.look].map((l) => (l.photo ? { ...l, photo } : l)),
        last: 'photo',
      }));
      onPhoto?.(photo);
    }, noted('LockScreen'));
  };
  const digits = !['words', 'dial', 'dots'].includes(look.clock);
  const toggleSky = () => {
    change({ sky: !look.sky, ...(look.sky ? {} : { photo: null, scene: null }) });
    // The sky greys over with the weather, which needs Android's permission.
    if (!look.sky) weather.request();
  };
  // Close and Back ask first, so changes are not lost by a stray swipe.
  const leave = () => {
    if (!past.length) return onCancel();
    Alert.alert('Discard your changes?', undefined, [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: onCancel },
    ]);
  };

  const pages: Record<Tab, ReactNode> = {
    clock: (
      <>
        {/* First, so it is in sight without scrolling. */}
        <View style={styles.sizeRow}>
          <Pressable accessibilityRole="button" accessibilityLabel="Smaller clock" onPress={() => resize(-0.1)} style={styles.step}>
            <Text style={styles.stepText}>−</Text>
          </Pressable>
          <View style={styles.grow}>
            <Slider title="Clock size" value={look.size} onChange={(size) => change({ size })} />
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Bigger clock" onPress={() => resize(0.1)} style={styles.step}>
            <Text style={styles.stepText}>+</Text>
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator persistentScrollbar contentContainerStyle={styles.strip}>
          {CLOCKS.map((c) => (
            <Big key={c} label={CLOCK_NAMES[c]} on={look.clock === c} onPress={() => change({ clock: c })}>
              <View style={styles.sample}>
                <Clock finish={look.finish} kind={c} colour={look.colour} now={now} format={look.format} size={24} />
              </View>
              <Text style={styles.small}>{CLOCK_NAMES[c]}</Text>
            </Big>
          ))}
        </ScrollView>
        <Text style={styles.label}>Swipe for all {CLOCKS.length} clock styles</Text>
        <Text style={styles.label}>Finish</Text>
        <View style={styles.row}>
          {FINISHES.map((f) => {
            const name = f === 'texture' ? 'Texture' : 'Contrast';
            return (
              <Big key={f} label={name} on={look.finish === f} onPress={() => change({ finish: f })}>
                <View style={styles.sample}>
                  <Clock finish={f} kind={look.clock} colour={look.colour} now={now} format={look.format} size={24} />
                </View>
                <Text style={styles.small}>{name}</Text>
              </Big>
            );
          })}
        </View>
        <Text style={styles.label}>Colour</Text>
        <View style={styles.row}>
          {COLOURS.map((c, i) => (
            <Pressable
              key={c}
              accessibilityRole="button"
              accessibilityLabel={COLOUR_NAMES[i]}
              accessibilityState={{ selected: look.colour === c }}
              onPress={() => change({ colour: c })}
              style={[styles.dot, { backgroundColor: c }, look.colour === c && styles.dotOn]}
            />
          ))}
        </View>
        <Choices title="Place" options={[['left', 'Left'], ['centre', 'Middle'], ['right', 'Right']]} value={look.place} onChange={(place) => change({ place })} />
        {digits && (
          <Choices title="Format" options={[['auto', 'Phone default'], ['12', '12 hour'], ['24', '24 hour']]} value={look.format} onChange={(format) => change({ format })} />
        )}
      </>
    ),
    background: (
      <>
        <View style={styles.row}>
          <Big label="Living sky: follows time and weather" on={look.sky} onPress={toggleSky} />
        </View>
        <Choices title="Night mode (10 pm to 6 am)" options={[[true, 'Dim'], [false, 'Off']]} value={look.night} onChange={(night) => change({ night })} />
        <View style={styles.row}>
          {[null, ...SCENES.map((_, i) => i)].map((i) => {
            const colours = i === null ? BACKGROUNDS[layout] : SCENES[i];
            return (
              <Big key={String(i)} label={i === null ? 'Own colours' : SCENE_NAMES[i]} on={!look.sky && look.scene === i && !look.photo} onPress={() => change({ scene: i, photo: null, sky: false })}>
                <View style={[styles.swatch, { backgroundColor: colours[0] }]} />
                <Text style={styles.small}>{i === null ? 'Own' : SCENE_NAMES[i]}</Text>
              </Big>
            );
          })}
        </View>
        <View style={styles.row}>
          <Big label={look.photo ? 'Change photo' : 'Choose photo'} on={!!look.photo} onPress={choosePhoto} />
          {look.photo && <Big label="Remove photo" onPress={() => change({ photo: null })} />}
        </View>
        {look.photo && (
          <>
            <Slider title="Darken photo" value={look.dim} onChange={(dim) => change({ dim })} />
            <Slider title="Blur photo" value={look.blur} onChange={(blur) => change({ blur })} />
          </>
        )}
      </>
    ),
    cards: (
      <>
        {[
          ...WIDGETS.map((w) => ({ name: WIDGET_NAMES[w], on: look.widgets.includes(w), flip: () => toggle(w) })),
          { name: 'Music', on: look.music, flip: () => change({ music: !look.music }) },
          { name: 'My note', on: look.noteOn, flip: () => change({ noteOn: !look.noteOn }) },
          { name: 'Greeting', on: look.greetingOn, flip: () => change({ greetingOn: !look.greetingOn }) },
        ].map(({ name, on, flip }) => (
          <View key={name} style={styles.order}>
            <Text style={[styles.bigText, styles.grow, !on && styles.faded]}>{name}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`${on ? 'Remove' : 'Add'} ${name}`} onPress={flip} style={[styles.addRemove, !on && styles.done]}>
              <Text style={styles.linkText}>{on ? 'Remove' : '+ Add'}</Text>
            </Pressable>
          </View>
        ))}
        {look.greetingOn && (
          <TextInput
            accessibilityLabel="Greeting text"
            placeholder="Good morning (automatic), or type your own"
            placeholderTextColor="rgba(255,255,255,0.5)"
            value={look.greeting}
            maxLength={40}
            onChangeText={(greeting) => change({ greeting })}
            style={styles.input}
          />
        )}
        {look.noteOn && (
          <TextInput
            accessibilityLabel="Note text"
            placeholder="Write your note. Anyone can read it on the locked phone."
            placeholderTextColor="rgba(255,255,255,0.5)"
            value={look.note}
            maxLength={200}
            multiline
            onChangeText={(note) => change({ note })}
            style={styles.input}
          />
        )}
        <Choices title="Notifications" options={[[true, 'Grouped by app'], [false, 'One by one']]} value={look.grouped} onChange={(grouped) => change({ grouped })} />
        <Text style={styles.label}>Order on the screen</Text>
        {look.order.map((part) => (
          <View key={part} style={styles.order}>
            <Text style={[styles.bigText, styles.grow]}>{PART_NAMES[part]}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`${PART_NAMES[part]} up`} onPress={() => move(part, -1)} style={styles.arrow}>
              <Text style={styles.bigText}>▲</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`${PART_NAMES[part]} down`} onPress={() => move(part, 1)} style={styles.arrow}>
              <Text style={styles.bigText}>▼</Text>
            </Pressable>
          </View>
        ))}
        <Slider title="How solid the cards are" value={look.solid} onChange={(solid) => change({ solid })} />
        <Choices title="Card corners" options={[['round', 'Round'], ['soft', 'Soft'], ['square', 'Square']]} value={look.corners} onChange={(corners) => change({ corners })} />
      </>
    ),
    buttons: (
      <>
        <Choices title="Left button" options={[['torch', 'Torch'], ['camera', 'Camera'], ['none', 'None']]} value={look.left} onChange={(left) => change({ left })} />
        <Choices title="Right button" options={[['torch', 'Torch'], ['camera', 'Camera'], ['none', 'None']]} value={look.right} onChange={(right) => change({ right })} />
        <Choices title="Bottom text" options={[['both', 'Bar and words'], ['bar', 'Bar only'], ['none', 'Hidden']]} value={look.hint} onChange={(hint) => change({ hint })} />
        <View style={styles.row}>
          <Big label="Reset this lock screen" onPress={() => change(DEFAULT_LOOKS[layout])} />
        </View>
      </>
    ),
  };

  return (
    <Modal visible animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={leave}>
      <View style={styles.fill}>
        <LockFace layout={layout} look={look} onPick={(part) => setTab(part === 'clock' ? 'clock' : 'cards')} />
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <LockFoot look={look} glass={layout === 'glance'} />
        </View>
        <View style={[styles.top, { top: insets.top + 6 }]}>
          <Pressable accessibilityRole="button" onPress={leave} style={styles.link}>
            <Text style={styles.linkText}>Close</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: !past.length }} disabled={!past.length} onPress={undo} style={[styles.link, !past.length && styles.faded]}>
            <Text style={styles.linkText}>Undo</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => onDone(look)} style={[styles.link, styles.done]}>
            <Text style={styles.linkText}>Done</Text>
          </Pressable>
        </View>
        <KeyboardAvoidingView behavior="padding" pointerEvents="box-none" style={styles.bottom}>
          <View style={[styles.drawer, { paddingBottom: insets.bottom + 6 }]}>
            <View style={styles.tabs}>
              {TABS.map(([id, name]) => (
                <Pressable
                  key={id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: tab === id }}
                  onPress={() => setTab(tab === id ? null : id)}
                  style={styles.tab}
                >
                  <Text style={[styles.tabText, tab === id && styles.tabOn]}>{name}</Text>
                </Pressable>
              ))}
            </View>
            {tab && (
              <ScrollView key={tab} style={{ maxHeight: height * 0.34 }} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" persistentScrollbar>
                {pages[tab]}
              </ScrollView>
            )}
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#101218' },
  grow: { flex: 1 },
  top: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between' },
  link: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.5)' },
  done: { backgroundColor: '#8B7BFF' },
  linkText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  faded: { opacity: 0.35 },
  bottom: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'flex-end' },
  drawer: { backgroundColor: 'rgba(16,18,24,0.94)', borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 14 },
  tabs: { flexDirection: 'row' },
  tab: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  tabText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  tabOn: { color: '#8B7BFF', fontWeight: '800' },
  page: { paddingTop: 4, paddingBottom: 10, gap: 10 },
  strip: { gap: 8, paddingBottom: 4 },
  sizeRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  step: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' },
  stepText: { color: '#FFFFFF', fontSize: 22, fontWeight: '700' },
  addRemove: { minHeight: 40, minWidth: 88, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.12)' },
  sample: { height: 58, minWidth: 68, alignItems: 'center', justifyContent: 'center' },
  label: { color: 'rgba(255,255,255,0.65)', fontSize: 12 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  big: { minHeight: 52, minWidth: 72, flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, borderWidth: 2, borderColor: 'rgba(255,255,255,0.14)', backgroundColor: 'rgba(255,255,255,0.08)' },
  bigOn: { borderColor: '#8B7BFF', backgroundColor: 'rgba(139,123,255,0.25)' },
  bigText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  small: { color: '#FFFFFF', fontSize: 11, marginTop: 4 },
  swatch: { width: 34, height: 34, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  dot: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: 'rgba(255,255,255,0.4)' },
  dotOn: { borderWidth: 5, borderColor: '#8B7BFF' },
  input: { color: '#FFFFFF', fontSize: 14, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  order: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  arrow: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  slider: { height: 40, justifyContent: 'center', marginHorizontal: 10 },
  track: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.15)', overflow: 'hidden' },
  filled: { height: 6, backgroundColor: '#8B7BFF' },
  knob: { position: 'absolute', width: 22, height: 22, marginLeft: -11, borderRadius: 11, backgroundColor: '#FFFFFF' },
});
