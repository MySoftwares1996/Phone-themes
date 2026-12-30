import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, Easing, Modal, PanResponder, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { feel } from '../design/feel';
import { reduceMotion } from '../design/motionPrefs';
import { atPace } from '../design/pace';
import { RESTS_PART, soft } from '../design/soft';
import { Text } from '../design/systemFont';
import { useHolding } from './HoldPopup';
import type { PhoneState } from './native';
import { Soft } from './Soft';
import type { IconName } from './tiles';

type Volume = PhoneState['volumes'][number];
type Look = { name: string; ink: string; sign: (part: number) => IconName; swings?: boolean };

const LOOKS: Record<Volume['name'], Look> = {
  media: { name: 'Media', ink: '#0A84FF', sign: (p) => (p <= 0 ? 'volume-mute' : p < 0.34 ? 'volume-low' : p < 0.67 ? 'volume-medium' : 'volume-high') },
  ring: { name: 'Ring', ink: '#FF375F', sign: () => 'musical-notes', swings: true },
  notification: { name: 'Notification', ink: '#FF9F0A', sign: (p) => (p <= 0 ? 'notifications-off' : 'notifications'), swings: true },
  call: { name: 'Speaker', ink: '#30B352', sign: () => 'call', swings: true },
  alarm: { name: 'Alarm', ink: '#8E5CF0', sign: () => 'alarm', swings: true },
};

/** Four bars. An app built before it could tell how loud calls are has the alarm in that place. */
export function shownVolumes(all: Volume[]) {
  const names = ['media', 'ring', 'notification', all.some((v) => v.name === 'call') ? 'call' : 'alarm'];
  return names.flatMap((name) => all.filter((v) => v.name === name));
}

export const partOf = (v: Volume) => (v.max > v.min ? (v.level - v.min) / (v.max - v.min) : 0);
export const levelAt = (v: Volume, part: number) => Math.round(v.min + part * (v.max - v.min));

const clamp = (p: number) => Math.min(1, Math.max(0, p));
/** Pulled past an end the glass stretches, ever less the further it is pulled. */
export const stretch = (over: number) => Math.sign(over) * 0.1 * (1 - 1 / (Math.abs(over) * 5 + 1));

/** How far a finger may drift and still count as a tap. */
const STILL = 6;
/** The lowest part of a bar, where its sign is: a tap there switches the sound off and on again. */
const SIGN = 0.32;
/** The waves on top of what is filled: how tall their picture is, and how high the surface lies in it. */
const WAVE = 14;
const SURFACE = WAVE / 2;
const WAVE_MS = 2600;
const RING_MS = 2700;
const RINGS = [0, 1 / 3, 2 / 3];

const bouncy = () => ({ ...atPace({ stiffness: 190, damping: 17.5 }), mass: 1, ...RESTS_PART, useNativeDriver: true }) as const;

/** What is written at the top: the bar touched last, and how loud it is. */
class Told {
  readonly loud = new Animated.Value(0);
  readonly beat = new Animated.Value(0);
  now: { name: Volume['name']; part: number };
  private listeners = new Set<() => void>();
  constructor(name: Volume['name'], part: number) {
    this.now = { name, part };
    this.loud.setValue(part);
  }
  tell(name: Volume['name'], part: number) {
    if (this.now.name === name && this.now.part === part) return;
    this.now = { name, part };
    this.loud.setValue(part);
    this.listeners.forEach((f) => f());
  }
  subscribe = (f: () => void) => {
    this.listeners.add(f);
    return () => void this.listeners.delete(f);
  };
  read = () => this.now;
}

/** One bar: where it stands, and what the finger does to it. Kept outside rendering, so that nothing is drawn anew by React while it moves. */
class Bar {
  readonly level: Animated.Value;
  /** 0 not there, 1 in its place. */
  readonly come = new Animated.Value(0);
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
  private low = false;
  private pulled = false;
  private tenth = 0;
  private check: ReturnType<typeof setTimeout> | undefined;
  volume: Volume;
  onChange: (part: number) => void = () => {};
  onEnd: () => void = () => {};
  readonly handlers;

  constructor(volume: Volume, private readonly told: Told) {
    this.volume = volume;
    this.part = this.kept = partOf(volume);
    this.level = new Animated.Value(this.part);
    this.handlers = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        this.touched = true;
        this.moved = false;
        this.from = this.part;
        this.tenth = Math.round(this.part * 10);
        this.low = e.nativeEvent.locationY > this.height * (1 - SIGN);
        this.spring(this.press, 1);
        told.tell(this.volume.name, this.part);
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
      onPanResponderRelease: () => {
        if (!this.moved && this.low) this.toggle();
        this.lift();
      },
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
      this.jump();
    }
    this.tenth = tenth;
    this.told.tell(this.volume.name, part);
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
    this.told.tell(this.volume.name, this.part);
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

  /** How tall it is drawn. */
  stands(tall: number) {
    this.height = tall;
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
    if (this.told.now.name === this.volume.name) this.told.tell(this.volume.name, part);
  }

  stop() {
    clearTimeout(this.check);
  }
}

export type Place = { x: number; y: number; width: number; height: number };

const wave = (wide: number, tall: number) =>
  `M0 ${SURFACE}q${wide / 4} ${-tall * 2} ${wide / 2} 0t${wide / 2} 0t${wide / 2} 0t${wide / 2} 0V${WAVE + 2}H0Z`;

/** A bar of glass, filled as far as it is loud; the surface is never quite still. */
function GlassBar({ bar, look, x, y, wide, tall, from, flow }: { bar: Bar; look: Look; x: number; y: number; wide: number; tall: number; from?: Place; flow: Animated.Value }) {
  const [sign, setSign] = useState(() => look.sign(bar.part));
  const [percent, setPercent] = useState(() => Math.round(bar.part * 100));
  useEffect(() => {
    bar.stands(tall);
    const id = bar.level.addListener(({ value }) => {
      setSign(look.sign(clamp(value) < 0.005 ? 0 : value));
      setPercent(Math.round(clamp(value) * 100));
    });
    return () => bar.level.removeListener(id);
  }, [bar, look, tall]);
  const [moves] = useState(() => {
    const { come, press, pull, level, beat } = bar;
    const comes = (first: number) => come.interpolate({ inputRange: [0, 1], outputRange: [first, 1] });
    const goes = (first: number) => come.interpolate({ inputRange: [0, 1], outputRange: [first, 0] });
    const [low, high] = [tall - SURFACE + WAVE, -WAVE];
    const surface = level.interpolate({ inputRange: [0, 0.06, 0.94, 1], outputRange: [low, tall * 0.94 - SURFACE, tall * 0.06 - SURFACE, high], extrapolate: 'clamp' });
    const across = (first: number, last: number) => flow.interpolate({ inputRange: [0, 1], outputRange: [first, last] });
    return {
      whole: {
        opacity: from ? come.interpolate({ inputRange: [0, 0.12], outputRange: [0, 1], extrapolate: 'clamp' }) : come.interpolate({ inputRange: [0, 0.6], outputRange: [0, 1], extrapolate: 'clamp' }),
        transform: from
          ? [
              { translateX: goes(from.x + from.width / 2 - x - wide / 2) },
              { translateY: goes(from.y + from.height / 2 - y - tall / 2) },
              { scaleX: comes(from.width / wide) },
              { scaleY: comes(from.height / tall) },
            ]
          : [{ translateY: goes(74) }, { scale: comes(0.8) }],
      },
      glass: {
        transform: [
          { translateY: pull.interpolate({ inputRange: [-0.1, 0.1], outputRange: [tall * 0.05, -tall * 0.05] }) },
          { scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) },
          { scaleX: pull.interpolate({ inputRange: [-0.1, 0, 0.1], outputRange: [0.94, 1, 0.94] }) },
          { scaleY: pull.interpolate({ inputRange: [-0.1, 0, 0.1], outputRange: [1.1, 1, 1.1] }) },
        ],
      },
      fill: { transform: [{ translateY: surface }] },
      against: { transform: [{ translateY: Animated.multiply(surface, -1) }] },
      wave: { transform: [{ translateX: across(0, -wide) }] },
      behind: { opacity: press.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.8], extrapolate: 'clamp' }), transform: [{ translateY: Animated.add(surface, press.interpolate({ inputRange: [0, 1], outputRange: [-2, -6] })) }, { translateX: across(-wide, 0) }] },
      sign: {
        transform: [
          { scale: beat.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.8, 1, 1.24] }) },
          { rotate: beat.interpolate({ inputRange: [-1, 1], outputRange: look.swings ? ['-22deg', '22deg'] : ['0deg', '0deg'] }) },
        ],
      },
    };
  });
  const size = Math.round(wide * 0.42);
  const place = { top: tall - Math.round(wide * 0.29) - size };
  const picture = (color: string) => (
    <Animated.View style={[styles.sign, place, moves.sign]}>
      <Ionicons name={sign} size={size} color={color} />
    </Animated.View>
  );
  return (
    <Animated.View style={[styles.bar, { left: x, top: y, width: wide, height: tall }, moves.whole]}>
      <Animated.View style={[StyleSheet.absoluteFill, moves.glass]}>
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
          style={[styles.pane, { borderRadius: wide / 2 }]}
        >
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {picture('#FFFFFF')}
            <Animated.View style={[styles.behind, { width: wide * 2 }, moves.behind]}>
              <Svg width={wide * 2} height={WAVE}>
                <Path d={wave(wide, 4.5)} fill="#FFFFFF" fillOpacity={0.6} />
              </Svg>
            </Animated.View>
            <Animated.View style={[styles.fill, { height: tall + WAVE * 2 }, moves.fill]}>
              <Animated.View style={[{ width: wide * 2 }, moves.wave]}>
                <Svg width={wide * 2} height={WAVE}>
                  <Path d={wave(wide, 2.4)} fill="#FFFFFF" />
                </Svg>
              </Animated.View>
              <View style={styles.full} />
              <Animated.View style={[styles.sheet, { height: tall }, moves.against]}>{picture(look.ink)}</Animated.View>
            </Animated.View>
          </View>
          <View pointerEvents="none" style={[styles.edge, { borderRadius: wide / 2 }]} />
        </View>
      </Animated.View>
    </Animated.View>
  );
}

/** The light a bar throws on the glass behind it, the louder the brighter. Under all bars, so that none lies over its neighbour. */
function Glow({ bar, ink, x, y, wide, tall }: { bar: Bar; ink: string; x: number; y: number; wide: number; tall: number }) {
  const [opacity] = useState(() => Animated.multiply(bar.come, bar.level.interpolate({ inputRange: [0, 1], outputRange: [0, 0.75], extrapolate: 'clamp' })));
  return <Animated.View pointerEvents="none" style={[styles.bar, { left: x, top: y, width: wide, height: tall, borderRadius: wide / 2, boxShadow: `0px 0px 40px 3px ${ink}` }, { opacity }]} />;
}

/** The speaker at the top, with sound going out from it: the louder, the clearer. */
function Head({ told, spread, small }: { told: Told; spread: Animated.Value; small: boolean }) {
  const { name, part } = useSyncExternalStore(told.subscribe, told.read);
  const look = LOOKS[name];
  const [rings] = useState(() =>
    RINGS.map((late) => {
      const turn = 1 - late;
      const along = (of: (t: number) => number) =>
        late === 0
          ? spread.interpolate({ inputRange: [0, 1], outputRange: [of(0), of(1)] })
          : spread.interpolate({ inputRange: [0, turn, turn + 0.0001, 1], outputRange: [of(late), of(1), of(0), of(late)] });
      const loud = told.loud.interpolate({ inputRange: [0, 0.02, 1], outputRange: [0, 0.35, 1], extrapolate: 'clamp' });
      return { opacity: Animated.multiply(loud, along((t) => 0.5 * (1 - t))), transform: [{ scale: along((t) => 0.7 + 1.5 * t) }] };
    }),
  );
  const [jump] = useState(() => ({ transform: [{ scale: told.beat.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.86, 1, 1.18] }) }] }));
  return (
    <>
      {!small && (
        <View style={styles.speaker}>
          {!reduceMotion() && rings.map((ring, i) => <Animated.View key={i} style={[styles.ring, ring]} />)}
          <Animated.View style={jump}>
            <Ionicons name={look.sign(part)} size={58} color="#FFFFFF" />
          </Animated.View>
        </View>
      )}
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} style={styles.title}>System volume</Text>
      <Text maxFontSizeMultiplier={1.2} style={styles.told}>{`${look.name} ${Math.round(part * 100)}%`}</Text>
    </>
  );
}

const HEAD = 124;
const FOOT = 154;
const GAP = 14;

/**
 * Every loudness of the phone on one screen, over the centre's own glass: the volume bar that was held grows into the
 * first of four, the others come up beside it. `away`: how far it is there, by which the page under it goes.
 */
export function VolumeStage({ volumes, from, away, onChange, onEnd, onLeave, onSettings, onClose }: {
  volumes: Volume[];
  /** Where the bar is that was held. */
  from?: Place;
  away: Animated.Value;
  onChange: (volume: Volume, part: number) => void;
  onEnd: () => void;
  /** It begins to go. */
  onLeave?: () => void;
  onSettings: () => void;
  onClose: () => void;
}) {
  useHolding();
  const { width, height } = useWindowDimensions();
  const all = shownVolumes(volumes);
  const [told] = useState(() => new Told(all[0].name, partOf(all[0])));
  const [bars] = useState(() => all.map((v) => new Bar(v, told)));
  const [flow] = useState(() => new Animated.Value(0));
  const [spread] = useState(() => new Animated.Value(0));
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
      bars.forEach((bar) => bar.come.setValue(1));
    } else {
      Animated.spring(away, { ...soft(12), ...RESTS_PART, toValue: 1 }).start();
      bars.forEach((bar, i) => Animated.spring(bar.come, { ...bouncy(), toValue: 1, delay: i ? 70 + i * 45 : 0 }).start(() => !closing.current && bar.jump()));
    }
    const round = (value: Animated.Value, duration: number) => Animated.loop(Animated.timing(value, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true }));
    const loops = still ? [] : [round(flow, WAVE_MS), round(spread, RING_MS)];
    loops.forEach((l) => l.start());
    return () => {
      loops.forEach((l) => l.stop());
      bars.forEach((bar) => bar.stop());
      // The page is there again, whatever closed this.
      if (still) away.setValue(0);
      else Animated.spring(away, { ...soft(13), ...RESTS_PART, toValue: 0 }).start();
    };
  }, [away, bars, flow, spread]);

  /** Back to where it came from; `then` once it is gone. */
  const leave = (then: () => void) => {
    if (closing.current) return;
    closing.current = true;
    onLeave?.();
    if (reduceMotion()) return then();
    Animated.spring(away, { ...soft(14), ...RESTS_PART, toValue: 0 }).start();
    Animated.parallel(bars.map((bar) => Animated.spring(bar.come, { ...soft(14), ...RESTS_PART, restDisplacementThreshold: 0.02, restSpeedThreshold: 0.4, toValue: 0 }))).start(() => then());
  };

  const small = height < 520;
  const head = small ? 54 : HEAD;
  const wide = Math.min(66, Math.floor((width - 32 - GAP * (bars.length - 1)) / bars.length));
  const [space, foot] = small ? [12, 108] : [46, FOOT];
  const tall = Math.max(96, Math.min(246, Math.round(height - head - space - foot - 60)));
  const top = Math.max(16, Math.round((height - head - space - tall - foot) / 2));
  const left = Math.round((width - wide * bars.length - GAP * (bars.length - 1)) / 2);
  const [there] = useState(() => ({
    scrim: { opacity: away },
    head: { opacity: away, transform: [{ translateY: away.interpolate({ inputRange: [0, 1], outputRange: [-22, 0] }) }, { scale: away.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] },
    foot: { opacity: away, transform: [{ translateY: away.interpolate({ inputRange: [0, 1], outputRange: [44, 0] }) }, { scale: away.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] },
  }));
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => leave(onClose)}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, there.scrim]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" style={StyleSheet.absoluteFill} onPress={() => leave(onClose)} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.head, { top }, there.head]}>
        <Head told={told} spread={spread} small={small} />
      </Animated.View>
      {bars.map((bar, i) => (
        <Glow key={bar.volume.name} bar={bar} ink={LOOKS[bar.volume.name].ink} x={left + i * (wide + GAP)} y={top + head + space} wide={wide} tall={tall} />
      ))}
      {bars.map((bar, i) => {
        const [look, x, y] = [LOOKS[bar.volume.name], left + i * (wide + GAP), top + head + space];
        return (
          <View key={`${bar.volume.name}-${width}-${height}`} pointerEvents="box-none" style={StyleSheet.absoluteFill}>
            <GlassBar bar={bar} look={look} x={x} y={y} wide={wide} tall={tall} from={i === 0 ? from : undefined} flow={flow} />
            <Animated.View pointerEvents="none" style={[styles.under, { left: x - GAP / 2 - 4, top: y + tall + 12, width: wide + GAP + 8 }, there.scrim]}>
              <Text numberOfLines={1} maxFontSizeMultiplier={1.1} style={styles.name}>{look.name}</Text>
            </Animated.View>
          </View>
        );
      })}
      <Animated.View pointerEvents="box-none" style={[styles.foot, { top: top + head + space + tall + (small ? 38 : 64) }, there.foot]}>
        <Soft accessibilityRole="button" accessibilityLabel="Sound settings" onPress={() => leave(onSettings)} style={styles.settings}>
          <View style={[styles.round, small && styles.less]}>
            <Ionicons name="settings-sharp" size={small ? 22 : 28} color="#FFFFFF" />
          </View>
          {!small && <Text maxFontSizeMultiplier={1.2} style={styles.name}>Settings</Text>}
        </Soft>
      </Animated.View>
    </Modal>
  );
}

const LIGHT = 'inset 0px 1.2px 1px rgba(255,255,255,0.55), inset 0px -1px 1px rgba(255,255,255,0.2), inset 0px 0px 0px 0.8px rgba(255,255,255,0.2)';
const styles = StyleSheet.create({
  scrim: { backgroundColor: 'rgba(12,8,20,0.42)' },
  head: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  speaker: { height: 66, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  ring: { position: 'absolute', width: 74, height: 74, borderRadius: 37, borderWidth: 1.5, borderColor: '#FFFFFF' },
  title: { color: '#FFFFFF', fontSize: 22, lineHeight: 28, fontWeight: '600' },
  told: { color: 'rgba(255,255,255,0.78)', fontSize: 15, lineHeight: 22, fontWeight: '500', fontVariant: ['tabular-nums'] },
  bar: { position: 'absolute' },
  pane: { flex: 1, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.18)' },
  edge: { ...StyleSheet.absoluteFill, boxShadow: LIGHT },
  sign: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  behind: { position: 'absolute', top: 0, left: 0 },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  // A little under the wave, so that no seam shows.
  full: { position: 'absolute', top: WAVE - 1, left: 0, right: 0, bottom: 0, backgroundColor: '#FFFFFF' },
  sheet: { position: 'absolute', top: 0, left: 0, right: 0 },
  under: { position: 'absolute', alignItems: 'center' },
  name: { color: '#FFFFFF', fontSize: 14, lineHeight: 20, fontWeight: '500', textAlign: 'center' },
  foot: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  settings: { alignItems: 'center', gap: 8, minWidth: 96 },
  round: { width: 62, height: 62, borderRadius: 31, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)', boxShadow: LIGHT },
  less: { width: 48, height: 48, borderRadius: 24 },
});
