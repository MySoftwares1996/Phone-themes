import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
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
/** `says`: as it stands over the slider, in the iPhone's words. */
type Look = { name: string; says: string; sign: (part: number) => IconName };

const LOOKS: Record<Volume['name'], Look> = {
  media: { name: 'Media', says: 'Media', sign: (p) => (p <= 0 ? 'volume-mute' : p < 0.34 ? 'volume-low' : p < 0.67 ? 'volume-medium' : 'volume-high') },
  ring: { name: 'Ring', says: 'Ringtone', sign: (p) => (p <= 0 ? 'musical-notes-outline' : 'musical-notes') },
  notification: { name: 'Notification', says: 'Alerts and notifications', sign: (p) => (p <= 0 ? 'notifications-off' : 'notifications') },
  call: { name: 'Calls', says: 'Calls', sign: () => 'call' },
  alarm: { name: 'Alarm', says: 'Alarms and timers', sign: () => 'alarm' },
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
/** The knob, and where the track begins and ends in the panel. */
const KNOB = { width: 38, height: 24 };
const LEFT = 60;
const RIGHT = 24;
/** One sound with its name over it. */
const ROW = 78;

const bouncy = () => ({ ...atPace({ stiffness: 190, damping: 21 }), mass: 1, ...RESTS_PART, useNativeDriver: true }) as const;

/** One bar: where it stands, and what the finger does to it. Kept outside rendering, so that nothing is drawn anew by React while it moves. */
class Bar {
  readonly level: Animated.Value;
  readonly press = new Animated.Value(0);
  readonly pull = new Animated.Value(0);
  /** The sign's little jump. */
  readonly beat = new Animated.Value(0);
  part: number;
  way = 1;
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
        if (!this.moved && Math.abs(g.dx) < STILL) return;
        this.moved = true;
        const to = this.from + g.dx / this.way;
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
    this.way = way;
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

/**
 * Clear glass over what is behind it: lit from the upper left, with the light coming out again at the lower right, as the
 * iPhone's. `strong`: of a small thing, whose edge alone tells of the glass.
 */
const Glass = ({ round, strong }: { round: number; strong?: boolean }) => (
  <>
    <View pointerEvents="none" style={[styles.pane, { borderRadius: round }]}>
      <LinearGradient
        colors={['rgba(255,255,255,0.24)', 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0.19)']}
        locations={[0, 0.42, 1]}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
    </View>
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, strong ? styles.rimStrong : styles.rim, { borderRadius: round }]} />
  </>
);

/** One sound: its name, the sign, which switches it off and on, and the slider. Under the finger the knob is a drop of clear glass. */
function Slider({ bar, look, wide, tall }: { bar: Bar; look: Look; wide: number; tall: number }) {
  const [sign, setSign] = useState(() => look.sign(bar.part));
  // For a screen reader: in steps of five, so that the row isn't drawn anew with every hundredth.
  const [percent, setPercent] = useState(() => Math.round(bar.part * 20) * 5);
  const track = wide - LEFT - RIGHT;
  const way = track - KNOB.width;
  useEffect(() => {
    bar.stands(way);
    const id = bar.level.addListener(({ value }) => {
      setSign(look.sign(clamp(value) < 0.005 ? 0 : value));
      setPercent(Math.round(clamp(value) * 20) * 5);
    });
    return () => bar.level.removeListener(id);
  }, [bar, look, way]);
  const [moves] = useState(() => {
    const { press, pull, level, beat } = bar;
    const along = (none: number, full: number) => level.interpolate({ inputRange: [0, 1], outputRange: [none, full], extrapolate: 'clamp' });
    return {
      fill: { transform: [{ translateX: along(KNOB.width / 2 - track, -KNOB.width / 2) }] },
      knob: {
        transform: [
          { translateX: Animated.add(along(0, way), pull.interpolate({ inputRange: [-0.1, 0.1], outputRange: [-8, 8] })) },
          { scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, 1.42] }) },
        ],
      },
      white: { opacity: press.interpolate({ inputRange: [0, 0.7], outputRange: [1, 0], extrapolate: 'clamp' }) },
      clear: { opacity: press.interpolate({ inputRange: [0, 0.5], outputRange: [0, 1], extrapolate: 'clamp' }) },
      sign: { transform: [{ scale: beat.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.9, 1, 1.16] }) }] },
    };
  });
  return (
    <View style={{ height: tall }}>
      <Text importantForAccessibility="no" accessibilityElementsHidden numberOfLines={1} maxFontSizeMultiplier={1.15} style={[styles.name, { top: Math.round(tall * 0.1) }]}>{look.says}</Text>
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
        style={styles.touch}
      >
        <View pointerEvents="none" style={{ width: track, height: KNOB.height }}>
          <View style={styles.track}>
            <Animated.View style={[styles.full, { width: track }, moves.fill]} />
          </View>
          <Animated.View style={[styles.knob, moves.knob]}>
            <Animated.View style={[StyleSheet.absoluteFill, moves.clear]}>
              <Glass round={KNOB.height / 2} strong />
            </Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, styles.white, moves.white]} />
          </Animated.View>
        </View>
      </View>
      <Pressable
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        testID={`${look.name} sign`}
        onPress={() => {
          bar.toggle();
          bar.onEnd();
        }}
        style={styles.sign}
      >
        <Animated.View style={moves.sign}>
          <Ionicons name={sign} size={20} color="#FFFFFF" />
        </Animated.View>
      </Pressable>
    </View>
  );
}

const MODES: { name: string; sign: IconName }[] = [
  { name: 'Ring', sign: 'notifications' },
  { name: 'Vibrate', sign: 'phone-portrait' },
  { name: 'Silent', sign: 'notifications-off' },
];

/** Ring, Vibrate or Silent: a lighter piece of glass slides to the one that is chosen. */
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
    <View accessibilityRole="radiogroup" style={[styles.modes, { width: wide }]}>
      <Glass round={25} />
      <Animated.View style={[styles.chosen, { width: one, transform: [{ translateX: Animated.multiply(slides, one) }] }]} />
      {MODES.map((m, i) => (
        <Pressable key={m.name} accessibilityRole="radio" accessibilityLabel={m.name} accessibilityState={{ checked: i === at }} onPress={() => i !== at && onPick(i)} style={styles.mode}>
          <Ionicons name={m.sign} size={17} color="#FFFFFF" />
          <Text numberOfLines={1} maxFontSizeMultiplier={1.1} style={styles.modeName}>{m.name}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** What the sound comes out of, where a Bluetooth device is joined. */
const Device = ({ name }: { name?: string | null }) => (
  <View style={styles.device}>
    <Ionicons name={canPlay(name) ? 'bluetooth' : 'phone-portrait-outline'} size={17} color="#FFFFFF" />
    <Text accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={1.2} style={styles.told}>{`Playing on ${canPlay(name) ? name : 'this phone'}`}</Text>
  </View>
);

/**
 * Every loudness of the phone on one page of clear glass, a slider for each, as on the iPhone's Sounds page (the owner, 1 January:
 * "I need the Iphone IOS 27 Model bars", then look 3, "Glass knobs"). It comes out of the volume bar that was held.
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
  const room = height - PAD - (across ? 32 : 40 + HEAD + FOOT);
  const tall = Math.floor(Math.max(54, Math.min(ROW, room / bars.length)));
  const panelTall = bars.length * tall + PAD;
  const space = Math.max(0, height - HEAD - panelTall - FOOT);
  const top = across ? 0 : Math.max(28, Math.round(space * 0.3));
  // It grows out of the place of the held bar.
  const middle = { x: across ? width / 2 - beside / 2 - 12 : width / 2, y: across ? height / 2 : top + HEAD + panelTall / 2 };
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
      <Device name={device} />
    </Animated.View>
  );
  const panel: ReactNode = (
    <Animated.View key={`${width}-${height}`} style={[styles.panel, { width: wide }, there.panel]}>
      <Glass round={34} />
      {bars.map((bar) => (
        <Slider key={bar.volume.name} bar={bar} look={LOOKS[bar.volume.name]} wide={wide} tall={tall} />
      ))}
    </Animated.View>
  );
  const foot = (
    <Animated.View style={[styles.foot, there.foot]}>
      {ringer === undefined || !onRinger ? null : <Modes at={ringer} wide={across ? beside : wide} onPick={onRinger} />}
      <Soft accessibilityRole="button" accessibilityLabel="Sound settings" onPress={() => leave(onSettings)} style={styles.settings}>
        <Glass round={22} />
        <Text maxFontSizeMultiplier={1.2} style={styles.settingsName}>Sound settings</Text>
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

/** Above and below the sliders in the panel; what stands over the panel, and under it. */
const PAD = 12;
const HEAD = 44;
const FOOT = 130;

const styles = StyleSheet.create({
  scrim: { backgroundColor: 'rgba(14,14,20,0.36)' },
  pane: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  rim: {
    boxShadow:
      'inset 1.2px 1.4px 1px -0.5px rgba(255,255,255,0.72), inset -1.2px -1.4px 1px -0.5px rgba(255,255,255,0.5), inset 0px 10px 16px -12px rgba(255,255,255,0.5), inset 0px -12px 18px -13px rgba(255,255,255,0.42)',
  },
  rimStrong: {
    boxShadow:
      'inset 0px 0px 0px 0.7px rgba(255,255,255,0.66), inset 0px 4px 5px -3.5px rgba(255,255,255,1), inset 0px -4px 5px -3.5px rgba(255,255,255,0.8), 0px 3px 10px rgba(0,0,0,0.26)',
  },
  upright: { flex: 1, alignItems: 'center' },
  across: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 24 },
  head: { height: HEAD, alignItems: 'center' },
  device: { flexDirection: 'row', alignItems: 'center', gap: 7, maxWidth: '100%' },
  told: { flexShrink: 1, color: '#FFFFFF', fontSize: 15, lineHeight: 21, fontWeight: '600' },
  panel: { paddingVertical: PAD / 2 },
  name: { position: 'absolute', left: 22, right: 22, color: '#FFFFFF', fontSize: 14.5, lineHeight: 20, fontWeight: '600' },
  // As tall as a finger, with the slider in its middle.
  touch: { position: 'absolute', left: LEFT - 8, right: RIGHT - 14, bottom: 0, height: 44, paddingLeft: 8, justifyContent: 'center' },
  track: { position: 'absolute', left: 0, right: 0, top: (KNOB.height - 6) / 2, height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.26)' },
  full: { position: 'absolute', top: 0, bottom: 0, left: 0, backgroundColor: '#FFFFFF' },
  knob: { position: 'absolute', top: 0, left: 0, ...KNOB },
  white: { borderRadius: KNOB.height / 2, backgroundColor: '#FFFFFF', boxShadow: '0px 1px 6px rgba(0,0,0,0.34)' },
  sign: { position: 'absolute', left: 8, bottom: 0, width: LEFT - 16, height: 44, alignItems: 'center', justifyContent: 'center' },
  foot: { alignItems: 'center', gap: 18, marginTop: 20 },
  modes: { height: 50, borderRadius: 25, flexDirection: 'row', padding: 4 },
  chosen: {
    position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.3)',
    boxShadow: 'inset 0px 0px 0px 0.8px rgba(255,255,255,0.46), inset 0px 6px 8px -6px rgba(255,255,255,0.9), 0px 2px 8px rgba(0,0,0,0.18)',
  },
  mode: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  modeName: { color: '#FFFFFF', fontSize: 14, lineHeight: 20, fontWeight: '600' },
  settings: { height: 44, borderRadius: 22, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center' },
  settingsName: { color: '#FFFFFF', fontSize: 14.5, lineHeight: 20, fontWeight: '600' },
});
