import { useState, type ReactNode } from 'react';
import { Modal, PanResponder, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit } from '../../modules/launcher-kit';
import { Text, TextInput } from '../design/systemFont';
import { noted } from '../support/errorLog';
import { useNextEvent, useWeather } from '../widgets/useWidgetData';
import {
  ALERT_MAX,
  BACKGROUNDS,
  COLOUR_NAMES,
  COLOURS,
  DEFAULT_LOOKS,
  FONT_NAMES,
  FONTS,
  LAYOUT_NAMES,
  SCENES,
  WIDGET_NAMES,
  WIDGETS,
  type Layout,
  type Look,
  type Part,
  type Widget,
} from './config';
import { LockFace } from './LockFace';
import { LockFoot } from './LockFoot';

/** One question per page. */
const STEPS = ['Which background?', 'Which clock?', 'What should it show?', 'How much do notifications show?', 'Which buttons?'];

const SCENE_NAMES = ['Aurora', 'Slate', 'Sunset', 'Black', 'Forest', 'Amber'];
const PART_NAMES: Record<Part, string> = { facts: 'Info card', music: 'Music', notifications: 'Notifications' };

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

/** A small live picture of the whole lock screen. */
function Preview({ layout, look, height }: { layout: Layout; look: Look; height: number }) {
  const screen = useWindowDimensions();
  const scale = height / screen.height;
  return (
    <View pointerEvents="none" style={[styles.preview, { width: screen.width * scale, height }]}>
      <View
        style={{
          width: screen.width,
          height: screen.height,
          // Scaling works around the middle: move it back so the corner stays put.
          transform: [{ translateX: (-screen.width * (1 - scale)) / 2 }, { translateY: (-screen.height * (1 - scale)) / 2 }, { scale }],
        }}
      >
        <LockFace layout={layout} look={look} onPick={() => {}} />
        <LockFoot look={look} glass={layout === 'glance'} />
      </View>
    </View>
  );
}

/**
 * Edits one layout's look step by step, over a small live picture. The last step's Done keeps the changes; Close drops
 * them; Back goes a step back.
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
  const [step, setStep] = useState(0);
  // Says so when choices continue below the part that is showing.
  const [sizes, setSizes] = useState({ view: 0, all: 0, at: 0 });
  const more = sizes.all - sizes.view - sizes.at > 8;
  // Each change keeps the look before it, for Undo; dragging one slider counts as one change.
  const [{ look, past, last }, setState] = useState({ look: start, past: [] as Look[], last: '' });
  const change = (patch: Partial<Look>) =>
    setState((s) => {
      const key = `${step}:${Object.keys(patch).join()}`;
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
    if (w === 'notifications' && !LauncherKit?.hasNotificationAccess()) LauncherKit?.requestNotificationAccess();
  };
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
      change({ photo });
      onPhoto?.(photo);
    }, noted('LockScreen'));
  };
  const goTo = (next: number) => {
    setSizes((s) => ({ ...s, at: 0 }));
    setStep(next);
  };
  const back = () => (step === 0 ? onCancel() : goTo(step - 1));

  const pages: ReactNode[] = [
    <>
      <View style={styles.row}>
        {[null, ...SCENES.map((_, i) => i)].map((i) => {
          const colours = i === null ? BACKGROUNDS[layout] : SCENES[i];
          return (
            <Big key={String(i)} label={i === null ? 'Own colours' : SCENE_NAMES[i]} on={look.scene === i && !look.photo} onPress={() => change({ scene: i, photo: null })}>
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
    </>,
    <>
      <View style={styles.row}>
        {FONTS.map((f) => (
          <Big key={f} label={FONT_NAMES[f]} on={look.font === f} onPress={() => change({ font: f })} />
        ))}
      </View>
      <Slider title="Clock size" value={look.size} onChange={(size) => change({ size })} />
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
      {layout !== 'analog' && (
        <>
          <Choices title="Format" options={[['auto', 'Phone default'], ['12', '12 hour'], ['24', '24 hour']]} value={look.format} onChange={(format) => change({ format })} />
        </>
      )}
    </>,
    <>
      <View style={styles.row}>
        {WIDGETS.map((w) => (
          <Big key={w} label={WIDGET_NAMES[w]} on={look.widgets.includes(w)} onPress={() => toggle(w)} />
        ))}
        <Big label="Music" on={look.music} onPress={() => change({ music: !look.music })} />
        <Big label="Greeting" on={look.greetingOn} onPress={() => change({ greetingOn: !look.greetingOn })} />
      </View>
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
      <Text style={styles.label}>Order of the cards</Text>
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
    </>,
    look.widgets.includes('notifications') ? (
      <>
        <Choices
          title="Each notification shows"
          options={[['name', 'Name only'], ['full', 'Full message'], ['app', 'App only'], ['count', 'Just the count']]}
          value={look.alerts}
          onChange={(alerts) => change({ alerts })}
        />
        {look.alerts === 'full' && <Text style={styles.warning}>Anyone holding your phone can read your messages and OTPs without unlocking it.</Text>}
        {look.alerts !== 'count' && (
          <>
            <Choices title="How many" options={ALERT_MAX.map((n) => [n, String(n)] as const)} value={look.alertMax} onChange={(alertMax) => change({ alertMax })} />
            <Choices title="Grouping" options={[[true, 'By app'], [false, 'One by one']]} value={look.grouped} onChange={(grouped) => change({ grouped })} />
          </>
        )}
      </>
    ) : (
      <>
        <Text style={styles.label}>Notifications are off for this lock screen.</Text>
        <View style={styles.row}>
          <Big label="Turn them on" onPress={() => toggle('notifications')} />
        </View>
      </>
    ),
    <>
      <Choices title="Left button" options={[['torch', 'Torch'], ['camera', 'Camera'], ['none', 'None']]} value={look.left} onChange={(left) => change({ left })} />
      <Choices title="Right button" options={[['torch', 'Torch'], ['camera', 'Camera'], ['none', 'None']]} value={look.right} onChange={(right) => change({ right })} />
      <Choices title="Bottom text" options={[['both', 'Bar and words'], ['bar', 'Bar only'], ['none', 'Hidden']]} value={look.hint} onChange={(hint) => change({ hint })} />
      <View style={styles.row}>
        <Big label="Reset this lock screen" onPress={() => change(DEFAULT_LOOKS[layout])} />
      </View>
    </>,
  ];
  const lastStep = step === STEPS.length - 1;

  return (
    <Modal visible animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={back}>
      <View style={[styles.fill, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.progress}>
          {STEPS.map((s, i) => (
            <View key={s} style={[styles.bar, i <= step && styles.barOn]} />
          ))}
        </View>
        <View style={styles.top}>
          <Pressable accessibilityRole="button" onPress={onCancel} style={styles.link}>
            <Text style={styles.linkText}>Close</Text>
          </Pressable>
          <Text style={styles.label}>
            {LAYOUT_NAMES[layout]} · Step {step + 1} of {STEPS.length}
          </Text>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: !past.length }} disabled={!past.length} onPress={undo} style={styles.link}>
            <Text style={[styles.linkText, !past.length && styles.faded]}>Undo</Text>
          </Pressable>
        </View>
        <Text accessibilityRole="header" style={styles.question}>
          {STEPS[step]}
        </Text>
        <ScrollView
          key={step}
          style={styles.grow}
          contentContainerStyle={styles.page}
          keyboardShouldPersistTaps="handled"
          persistentScrollbar
          scrollEventThrottle={50}
          onLayout={(e) => {
            const view = e.nativeEvent.layout.height;
            setSizes((s) => ({ ...s, view }));
          }}
          onContentSizeChange={(_, all) => setSizes((s) => ({ ...s, all, at: Math.min(s.at, Math.max(0, all - s.view)) }))}
          onScroll={(e) => {
            const at = e.nativeEvent.contentOffset.y;
            setSizes((s) => ({ ...s, at }));
          }}
        >
          {pages[step]}
        </ScrollView>
        <Text style={[styles.more, !more && styles.hidden]}>▼ Scroll up for more choices</Text>
        <Preview layout={layout} look={look} height={Math.min(220, height * 0.26)} />
        <View style={styles.nav}>
          <Pressable accessibilityRole="button" onPress={back} style={styles.link}>
            <Text style={styles.linkText}>Back</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => (lastStep ? onDone(look) : goTo(step + 1))} style={styles.next}>
            <Text style={styles.nextText}>{lastStep ? 'Done' : 'Next'}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#101218', paddingHorizontal: 18 },
  grow: { flex: 1 },
  progress: { flexDirection: 'row', gap: 5 },
  bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.16)' },
  barOn: { backgroundColor: '#8B7BFF' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  link: { minHeight: 48, minWidth: 48, justifyContent: 'center' },
  linkText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  faded: { opacity: 0.35 },
  question: { color: '#FFFFFF', fontSize: 22, fontWeight: '700' },
  page: { paddingVertical: 10, gap: 10 },
  label: { color: 'rgba(255,255,255,0.65)', fontSize: 12 },
  more: { color: '#8B7BFF', fontSize: 12, fontWeight: '700', textAlign: 'center', paddingVertical: 4 },
  hidden: { opacity: 0 },
  warning: { color: '#FFB95C', fontSize: 13 },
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
  preview: { alignSelf: 'center', overflow: 'hidden', borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
  next: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 36, borderRadius: 24, backgroundColor: '#8B7BFF' },
  nextText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
