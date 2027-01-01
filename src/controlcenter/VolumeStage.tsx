import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Modal, PanResponder, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { feel } from '../design/feel';
import { reduceMotion } from '../design/motionPrefs';
import { atPace } from '../design/pace';
import { RESTS_PART, soft } from '../design/soft';
import { Text } from '../design/systemFont';
import { canPlay } from '../earphones';
import { useHolding } from './HoldPopup';
import type { PhoneState } from './native';
import { Soft } from './Soft';
import type { IconName } from './tiles';

type Volume = PhoneState['volumes'][number];
type Look = { name: string; sign: (part: number) => IconName };

const LOOKS: Record<Volume['name'], Look> = {
  media: { name: 'Media', sign: (p) => (p <= 0 ? 'volume-mute' : p < 0.34 ? 'volume-low' : p < 0.67 ? 'volume-medium' : 'volume-high') },
  ring: { name: 'Ring', sign: (p) => (p <= 0 ? 'musical-notes-outline' : 'musical-notes') },
  notification: { name: 'Notification', sign: (p) => (p <= 0 ? 'notifications-off' : 'notifications') },
  call: { name: 'Calls', sign: () => 'call' },
  alarm: { name: 'Alarm', sign: () => 'alarm' },
};

/** Four sliders. An app built before it could tell how loud calls are has the alarm in that place. */
export function shownVolumes(all: Volume[]) {
  const names = ['media', 'ring', 'notification', all.some((v) => v.name === 'call') ? 'call' : 'alarm'];
  return names.flatMap((name) => all.filter((v) => v.name === name));
}

export const partOf = (v: Volume) => (v.max > v.min ? (v.level - v.min) / (v.max - v.min) : 0);
export const levelAt = (v: Volume, part: number) => Math.round(v.min + part * (v.max - v.min));

const clamp = (p: number) => Math.min(1, Math.max(0, p));
/** Pulled past an end the glass stretches, ever less the further it is pulled. */
export const stretch = (over: number) => Math.sign(over) * 0.1 * (1 - 1 / (Math.abs(over) * 5 + 1));

/** How far a finger may drift before it moves a slider. */
const STILL = 4;
/** The slider's groove, its knob, and how far the knob can go. */
const GROOVE = 236;
const KNOB = 26;

const bouncy = () => ({ ...atPace({ stiffness: 190, damping: 21 }), mass: 1, ...RESTS_PART, useNativeDriver: true }) as const;

/** One bar: where it stands, and what the finger does to it. Kept outside rendering, so that nothing is drawn anew by React while it moves. */
class Bar {
  readonly level: Animated.Value;
  readonly press = new Animated.Value(0);
  readonly pull = new Animated.Value(0);
  /** The sign's little jump. */
  readonly beat = new Animated.Value(0);
  part: number;
  height = 1;
  touched = false;
  /** How loud it was before it was switched off with a tap. */
  private kept: number;
  private from = 0;
  private moved = false;
  private pulled = false;
  private tenth = 0;
  private check: ReturnType<typeof setTimeout> | undefined;
  volume: Volume;
  onChange: (part: number) => void = () => {};
  onEnd: () => void = () => {};
  readonly handlers;

  constructor(volume: Volume) {
    this.volume = volume;
    this.part = this.kept = partOf(volume);
    this.level = new Animated.Value(this.part);
    this.handlers = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        this.touched = true;
        this.moved = false;
        this.from = this.part;
        this.tenth = Math.round(this.part * 10);
        this.spring(this.press, 1);
      },
      onPanResponderMove: (_, g) => {
        if (!this.moved && Math.abs(g.dy) < STILL) return;
        this.moved = true;
        const to = this.from - g.dy / this.height;
        this.set(clamp(to), true);
        const over = to - this.part;
        if (over || this.pulled) this.pull.setValue(reduceMotion() ? 0 : stretch(over));
        this.pulled = over !== 0;
      },
      onPanResponderRelease: () => this.lift(),
      onPanResponderTerminate: () => this.lift(),
    }).panHandlers;
  }

  private spring(value: Animated.Value, toValue: number) {
    if (reduceMotion()) value.setValue(toValue);
    else Animated.spring(value, { ...bouncy(), toValue }).start();
  }

  jump() {
    if (reduceMotion()) return;
    this.beat.setValue(1);
    Animated.spring(this.beat, { ...atPace({ stiffness: 260, damping: 9 }), mass: 1, ...RESTS_PART, toValue: 0, useNativeDriver: true }).start();
  }

  /** `led`: the finger is on it, and it lies exactly under it. */
  private set(part: number, led: boolean) {
    this.part = part;
    if (led || reduceMotion()) this.level.setValue(part);
    else Animated.spring(this.level, { ...soft(15), ...RESTS_PART, toValue: part }).start();
    const tenth = Math.round(part * 10);
    if (led && tenth !== this.tenth) {
      feel('tick');
    }
    this.tenth = tenth;
    this.onChange(part);
  }

  toggle() {
    const off = this.part > 0;
    if (off) this.kept = this.part;
    feel(off ? 'off' : 'on');
    this.set(off ? 0 : this.kept || 0.4, false);
    this.jump();
  }

  step(by: number) {
    this.set(clamp(this.part + by), false);
    this.onEnd();
  }

  private lift() {
    this.touched = false;
    this.pulled = false;
    if (this.part > 0) this.kept = this.part;
    this.spring(this.press, 0);
    this.spring(this.pull, 0);
    this.onEnd();
    // What the phone made of it: it counts in steps, and may have refused.
    clearTimeout(this.check);
    this.check = setTimeout(() => this.follow(), 500);
  }

  /** How far its knob goes, in dp. */
  stands(way: number) {
    this.height = way;
  }

  /** What the phone says now, and what is done with what the finger says. */
  hears(volume: Volume, onChange: (part: number) => void, onEnd: () => void) {
    const before = partOf(this.volume);
    this.volume = volume;
    this.onChange = onChange;
    this.onEnd = onEnd;
    if (partOf(volume) !== before) this.follow();
  }

  /** As loud as the phone says: its own keys may have been pressed. */
  follow() {
    const part = partOf(this.volume);
    if (this.touched || Math.abs(part - this.part) < 0.001) return;
    this.part = part;
    if (reduceMotion()) this.level.setValue(part);
    else Animated.spring(this.level, { ...soft(15), ...RESTS_PART, toValue: part }).start();
  }

  stop() {
    clearTimeout(this.check);
  }
}

export type Place = { x: number; y: number; width: number; height: number };

/** One slider of the mixer: how loud in percent, the groove with its knob, and the sign, which switches the sound off and on. */
function Fader({ bar, look, tall }: { bar: Bar; look: Look; tall: number }) {
  const [sign, setSign] = useState(() => look.sign(bar.part));
  const [percent, setPercent] = useState(() => Math.round(bar.part * 100));
  const way = tall - KNOB;
  useEffect(() => {
    bar.stands(way);
    const id = bar.level.addListener(({ value }) => {
      setSign(look.sign(clamp(value) < 0.005 ? 0 : value));
      setPercent(Math.round(clamp(value) * 100));
    });
    return () => bar.level.removeListener(id);
  }, [bar, look, way]);
  const [moves] = useState(() => {
    const { press, pull, level, beat } = bar;
    const along = (none: number, full: number) => level.interpolate({ inputRange: [0, 1], outputRange: [none, full], extrapolate: 'clamp' });
    return {
      fill: { transform: [{ translateY: along(tall - KNOB / 2, KNOB / 2) }] },
      knob: {
        transform: [
          { translateY: Animated.add(along(way, 0), pull.interpolate({ inputRange: [-0.1, 0.1], outputRange: [7, -7] })) },
          { scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] }) },
        ],
      },
      sign: { transform: [{ scale: beat.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.9, 1, 1.16] }) }] },
    };
  });
  return (
    <View style={styles.fader}>
      <Text importantForAccessibility="no" accessibilityElementsHidden maxFontSizeMultiplier={1.1} style={styles.percent}>{`${percent}%`}</Text>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={`${look.name} level`}
        accessibilityValue={{ min: 0, max: 100, now: percent }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, { name: 'activate' }]}
        onAccessibilityAction={({ nativeEvent: { actionName } }) => {
          if (actionName !== 'activate') return bar.step(actionName === 'increment' ? 0.1 : -0.1);
          bar.toggle();
          bar.onEnd();
        }}
        {...bar.handlers}
        style={[styles.column, { height: tall + 20 }]}
      >
        <View pointerEvents="none" style={{ width: 60, height: tall }}>
          {[0, 1, 2, 3, 4].map((i) => (
            <View key={i} style={[styles.mark, { top: KNOB / 2 + (way * i) / 4 }]} />
          ))}
          <View style={[styles.groove, { height: tall }]}>
            <Animated.View style={[styles.full, { height: tall }, moves.fill]} />
          </View>
          <Animated.View style={[styles.knob, moves.knob]}>
            <View style={styles.line} />
          </Animated.View>
        </View>
      </View>
      <Pressable
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        testID={`${look.name} sign`}
        hitSlop={{ top: 4, bottom: 8 }}
        onPress={() => {
          bar.toggle();
          bar.onEnd();
        }}
        style={styles.under}
      >
        <Animated.View style={moves.sign}>
          <Ionicons name={sign} size={22} color="#FFFFFF" />
        </Animated.View>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.05} style={styles.name}>{look.name}</Text>
      </Pressable>
    </View>
  );
}

const MODES: { name: string; sign: IconName }[] = [
  { name: 'Ring', sign: 'notifications' },
  { name: 'Vibrate', sign: 'phone-portrait' },
  { name: 'Silent', sign: 'notifications-off' },
];

/** Ring, Vibrate or Silent: the white part slides to the one that is chosen. */
function Modes({ at, wide, onPick }: { at: number; wide: number; onPick: (mode: number) => void }) {
  const one = (wide - 8) / MODES.length;
  const [slides] = useState(() => new Animated.Value(at));
  useEffect(() => {
    if (reduceMotion()) return slides.setValue(at);
    const move = Animated.spring(slides, { ...soft(17), ...RESTS_PART, toValue: at });
    move.start();
    return () => move.stop();
  }, [at, slides]);
  return (
    <View accessibilityRole="radiogroup" style={[styles.glass, styles.modes, { width: wide }]}>
      <Animated.View style={[styles.chosen, { width: one, transform: [{ translateX: Animated.multiply(slides, one) }] }]} />
      {MODES.map((m, i) => (
        <Pressable key={m.name} accessibilityRole="radio" accessibilityLabel={m.name} accessibilityState={{ checked: i === at }} onPress={() => i !== at && onPick(i)} style={styles.mode}>
          <Ionicons name={m.sign} size={17} color={i === at ? '#15161B' : '#FFFFFF'} />
          <Text numberOfLines={1} maxFontSizeMultiplier={1.1} style={[styles.modeName, i === at && styles.dark]}>{m.name}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** What the sound comes out of, where a Bluetooth device is joined. */
const Device = ({ name }: { name?: string | null }) => (
  <View style={styles.device}>
    <Ionicons name={canPlay(name) ? 'bluetooth' : 'phone-portrait-outline'} size={15} color="rgba(255,255,255,0.8)" />
    <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={styles.told}>{`Playing on ${canPlay(name) ? name : 'this phone'}`}</Text>
  </View>
);

/**
 * Every loudness of the phone on one page, over the centre's own glass: a mixer with a slider for each (the owner chose it out of
 * four looks, 1 January: the bars with waves and coloured light looked cheap). It comes out of the volume bar that was held.
 * `away`: how far it is there, by which the page under it goes.
 */
export function VolumeStage({ volumes, from, away, device, ringer, onChange, onEnd, onRinger, onLeave, onSettings, onClose }: {
  volumes: Volume[];
  /** Where the bar is that was held. */
  from?: Place;
  away: Animated.Value;
  /** The Bluetooth device that is joined. */
  device?: string | null;
  /** 0 ring, 1 vibrate, 2 silent. */
  ringer?: number;
  onChange: (volume: Volume, part: number) => void;
  onEnd: () => void;
  onRinger?: (mode: number) => void;
  /** It begins to go. */
  onLeave?: () => void;
  onSettings: () => void;
  onClose: () => void;
}) {
  useHolding();
  const { width, height } = useWindowDimensions();
  const [bars] = useState(() => shownVolumes(volumes).map((v) => new Bar(v)));
  const [come] = useState(() => new Animated.Value(0));
  const closing = useRef(false);

  useEffect(() => {
    bars.forEach((bar) => {
      const now = volumes.find((v) => v.name === bar.volume.name);
      if (now) bar.hears(now, (part) => onChange(now, part), onEnd);
    });
  });

  useEffect(() => {
    const still = reduceMotion();
    if (still) {
      away.setValue(1);
      come.setValue(1);
    } else {
      Animated.spring(away, { ...soft(12), ...RESTS_PART, toValue: 1 }).start();
      Animated.spring(come, { ...bouncy(), toValue: 1 }).start();
    }
    return () => {
      bars.forEach((bar) => bar.stop());
      // The page is there again, whatever closed this.
      if (still) away.setValue(0);
      else Animated.spring(away, { ...soft(13), ...RESTS_PART, toValue: 0 }).start();
    };
  }, [away, bars, come]);

  /** Back to where it came from; `then` once it is gone. */
  const leave = (then: () => void) => {
    if (closing.current) return;
    closing.current = true;
    onLeave?.();
    if (reduceMotion()) return then();
    Animated.spring(away, { ...soft(14), ...RESTS_PART, toValue: 0 }).start();
    Animated.spring(come, { ...soft(14), ...RESTS_PART, restDisplacementThreshold: 0.02, restSpeedThreshold: 0.4, toValue: 0 }).start(() => then());
  };

  // On its side the phone has no room for one under the other: the sliders on the left, all else beside them.
  const across = width > height && height < 560;
  const wide = Math.min(360, width - 40);
  const beside = 268;
  const tall = Math.round(Math.max(110, Math.min(GROOVE, across ? height - 40 - ROUND : height - 48 - HEAD - ROUND - FOOT)));
  const space = Math.max(0, height - HEAD - ROUND - FOOT - tall);
  const top = across ? 0 : Math.max(28, Math.round(space * 0.36));
  // It grows out of the place of the held bar.
  const middle = { x: across ? width / 2 - beside / 2 - 12 : width / 2, y: across ? height / 2 : top + HEAD + (tall + ROUND) / 2 };
  const [drift] = useState(() => (from ? { x: (from.x + from.width / 2 - middle.x) * 0.3, y: (from.y + from.height / 2 - middle.y) * 0.3 } : { x: 0, y: 44 }));
  const [there] = useState(() => {
    const goes = (first: number) => come.interpolate({ inputRange: [0, 1], outputRange: [first, 0] });
    const part = (first: number) => away.interpolate({ inputRange: [0, 1], outputRange: [first, 0] });
    return {
      scrim: { opacity: away },
      head: { opacity: away, transform: [{ translateY: part(-18) }] },
      panel: {
        opacity: come.interpolate({ inputRange: [0, 0.5], outputRange: [0, 1], extrapolate: 'clamp' }),
        transform: [{ translateX: goes(drift.x) }, { translateY: goes(drift.y) }, { scale: come.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] }) }],
      },
      foot: { opacity: away, transform: [{ translateY: part(36) }] },
    };
  });

  const heading = (
    <Animated.View pointerEvents="none" style={[styles.head, { width: across ? beside : wide }, there.head]}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} style={styles.title}>Sound</Text>
      <Device name={device} />
    </Animated.View>
  );
  const panel: ReactNode = (
    <Animated.View key={`${width}-${height}`} style={[styles.glass, styles.panel, { width: wide }, there.panel]}>
      {bars.map((bar) => (
        <Fader key={bar.volume.name} bar={bar} look={LOOKS[bar.volume.name]} tall={tall} />
      ))}
    </Animated.View>
  );
  const foot = (
    <Animated.View style={[styles.foot, there.foot]}>
      {ringer === undefined || !onRinger ? null : <Modes at={ringer} wide={across ? beside : wide} onPick={onRinger} />}
      <Soft accessibilityRole="button" accessibilityLabel="Sound settings" onPress={() => leave(onSettings)} style={[styles.glass, styles.settings, { width: across ? beside : wide }]}>
        <Text maxFontSizeMultiplier={1.2} style={styles.settingsName}>Sound settings</Text>
        <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.7)" />
      </Soft>
    </Animated.View>
  );
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => leave(onClose)}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, there.scrim]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" style={StyleSheet.absoluteFill} onPress={() => leave(onClose)} />
      </Animated.View>
      {across ? (
        <View pointerEvents="box-none" style={styles.across}>
          {panel}
          <View pointerEvents="box-none">
            {heading}
            {foot}
          </View>
        </View>
      ) : (
        <View pointerEvents="box-none" style={[styles.upright, { paddingTop: top }]}>
          {heading}
          {panel}
          {foot}
        </View>
      )}
    </Modal>
  );
}

/** All of the panel but the groove, the heading with its space, and what stands under the panel. */
const ROUND = 136;
const HEAD = 76;
const FOOT = 136;

const styles = StyleSheet.create({
  scrim: { backgroundColor: 'rgba(14,14,20,0.42)' },
  glass: { backgroundColor: 'rgba(255,255,255,0.13)', borderWidth: StyleSheet.hairlineWidth * 2, borderColor: 'rgba(255,255,255,0.2)' },
  upright: { flex: 1, alignItems: 'center' },
  across: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 24 },
  head: { height: HEAD, paddingLeft: 4 },
  title: { color: '#FFFFFF', fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -0.3 },
  device: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 },
  told: { flexShrink: 1, color: 'rgba(255,255,255,0.8)', fontSize: 14, lineHeight: 20 },
  panel: { flexDirection: 'row', borderRadius: 32, paddingHorizontal: 7, paddingTop: 16, paddingBottom: 22 },
  fader: { flex: 1, alignItems: 'center' },
  percent: { color: '#FFFFFF', fontSize: 14, lineHeight: 20, fontWeight: '600', fontVariant: ['tabular-nums'] },
  column: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  mark: { position: 'absolute', left: 8, width: 9, height: 1, backgroundColor: 'rgba(255,255,255,0.24)' },
  groove: { position: 'absolute', left: 26, width: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.2)' },
  full: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: '#FFFFFF' },
  knob: { position: 'absolute', top: 0, left: 8, width: 44, height: KNOB, borderRadius: KNOB / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', boxShadow: '0px 2px 8px rgba(0,0,0,0.45)' },
  line: { width: 16, height: 2, borderRadius: 1, backgroundColor: 'rgba(21,22,27,0.33)' },
  under: { alignSelf: 'stretch', alignItems: 'center', gap: 4, paddingTop: 6 },
  name: { color: 'rgba(255,255,255,0.9)', fontSize: 13, lineHeight: 18, fontWeight: '500', textAlign: 'center' },
  foot: { alignItems: 'center', gap: 16, marginTop: 24 },
  modes: { height: 48, borderRadius: 24, flexDirection: 'row', padding: 4 },
  chosen: { position: 'absolute', top: 3, bottom: 3, left: 3, borderRadius: 20, backgroundColor: '#FFFFFF' },
  mode: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  modeName: { color: '#FFFFFF', fontSize: 14, lineHeight: 20, fontWeight: '600' },
  dark: { color: '#15161B' },
  settings: { height: 52, borderRadius: 26, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  settingsName: { color: '#FFFFFF', fontSize: 15, lineHeight: 21, fontWeight: '500' },
});
