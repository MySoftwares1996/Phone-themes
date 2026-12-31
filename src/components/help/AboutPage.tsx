import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient as Fade, RadialGradient, Stop } from 'react-native-svg';

import { lasting, reduceMotion } from '../../design/motionPrefs';
import { paced } from '../../design/pace';
import { SoftPressable } from '../../design/SoftPressable';
import { Text } from '../../design/systemFont';
import type { useOtaUpdates } from '../../hooks/useOtaUpdates';
import { themed } from '../../pixel/md';
import { CrashCard, ReportRow } from './sections';
import { Card, CARD, DIM, INK, Row, TINTS } from './ui';

type Updates = ReturnType<typeof useOtaUpdates>;

/** What the page is showing. 'off': this build takes no updates. */
type Stage = 'idle' | 'checking' | 'downloading' | 'ready' | 'latest' | 'error' | 'off';

const stageOf = (u: Updates): Stage => {
  if (!u.supported) return 'off';
  if (u.busy) return u.manual === 'downloading' ? 'downloading' : 'checking';
  if (u.isUpdatePending || u.manual === 'downloaded') return 'ready';
  return u.manual === 'up-to-date' ? 'latest' : u.manual === 'error' ? 'error' : 'idle';
};

const WORDS: Record<Stage, string> = {
  idle: 'Press below to look for a new version.',
  checking: 'Looking for a new version…',
  downloading: 'A new version was found.',
  ready: 'The new version is ready.',
  latest: 'You have the latest version.',
  error: 'Could not check. Are you online?',
  off: 'Updates work in release builds of the app.',
};
const BUTTON: Record<Exclude<Stage, 'off' | 'downloading'>, string> = {
  idle: 'Check for updates',
  checking: 'Checking…',
  ready: 'Restart now',
  latest: 'Up to date',
  error: 'Try again',
};

const VIOLET = '#8E5CF6';
const BLUE = '#3D7BFF';
const CYAN = '#22C7E8';
const GOOD = '#1FA34A';
const BAD = '#E0413A';

/** A value that goes from 0 to 1 over and over while [on]. It rests with "Remove animations". */
function useLoop(ms: number, on = true) {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!on || reduceMotion()) return;
    value.setValue(0);
    const run = Animated.loop(Animated.timing(value, { toValue: 1, duration: paced(ms), easing: Easing.linear, useNativeDriver: true }));
    run.start();
    return () => run.stop();
  }, [value, ms, on]);
  return value;
}

/** A value that goes to [to] with a little swing whenever [to] changes. */
function useSprung(to: number, from = to) {
  const [value] = useState(() => new Animated.Value(from));
  useEffect(() => {
    if (reduceMotion()) return value.setValue(to);
    const run = Animated.spring(value, { toValue: to, tension: 70, friction: 6, useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [value, to]);
  return value;
}

/** What is inside comes up softly as it is put there. */
function Rise({ children, after = 0 }: { children: ReactNode; after?: number }) {
  const [come] = useState(() => new Animated.Value(reduceMotion() ? 1 : 0));
  useEffect(() => {
    const run = Animated.timing(come, { toValue: 1, duration: lasting(380), delay: lasting(after), easing: Easing.out(Easing.cubic), useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [come, after]);
  return <Animated.View style={{ opacity: come, transform: [{ translateY: come.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>{children}</Animated.View>;
}

/** The side of one layer before it is turned and laid flat. */
const SIDE = 114;
/** From the bottom one up. */
const LAYERS: { colors: [string, string]; up: number }[] = [
  { colors: ['#6FDDF0', CYAN], up: 1 },
  { colors: ['#74A2FF', BLUE], up: 0 },
  { colors: ['#AD85F9', VIOLET], up: -1 },
];
const GREY: [string, string] = ['#B9B9C0', '#85858E'];
/** How far apart the layers stand. */
const APART: Record<Stage, number> = { idle: 30, checking: 52, downloading: 20, ready: 8, latest: 8, error: 30, off: 30 };
/** One breath up and down; each layer begins at another point of it. */
const BOB = [0, -3.5, -7, -3.5];

/** The app's sign as three layers that float, part while it looks, fill while it downloads and close when it is done. */
function Layers({ stage, fill }: { stage: Stage; fill: Animated.Value }) {
  // A tap on them parts them for a moment.
  const [fanned, setFanned] = useState(false);
  useEffect(() => {
    if (!fanned) return;
    const back = setTimeout(() => setFanned(false), 900);
    return () => clearTimeout(back);
  }, [fanned]);
  const apart = useSprung(fanned && stage === 'idle' ? APART.checking : APART[stage]);
  const bob = useLoop(3400);
  const sheen = useLoop(stage === 'checking' ? 1100 : 4200);
  return (
    <Pressable onPress={() => setFanned(true)} accessibilityRole="image" accessibilityLabel="Phone Themes" style={styles.stack}>
      {LAYERS.map((layer, i) => (
        <Animated.View
          key={i}
          style={[
            styles.layer,
            {
              transform: [
                { translateY: Animated.multiply(apart, layer.up) },
                { translateY: bob.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, 1, 2, 3, 4].map((n) => BOB[(n + i) % 4]) }) },
              ],
            },
          ]}
        >
          {/* Laid flat by the outer view and turned by the inner one: in one view Android cannot do both. */}
          <View style={styles.flat}>
            <View style={styles.tile}>
              <LinearGradient colors={stage === 'error' ? GREY : layer.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
              <Animated.View style={[styles.liquid, { transform: [{ translateY: fill.interpolate({ inputRange: [i / 3, (i + 1) / 3], outputRange: [SIDE, 0], extrapolate: 'clamp' }) }] }]} />
              <Animated.View style={[styles.sheen, { transform: [{ translateX: sheen.interpolate({ inputRange: [0, 0.55, 1], outputRange: [-SIDE, SIDE, SIDE] }) }, { rotate: '20deg' }] }]} />
            </View>
          </View>
        </Animated.View>
      ))}
    </Pressable>
  );
}

/** Soft colour that slowly goes round behind the layers. No further out than 126, and faint there: the page is cut off at its top, also when it is scrolled a little. */
function Glow({ dim }: { dim: boolean }) {
  const turn = useLoop(9000);
  const spots = [
    { id: 'violet', color: VIOLET, x: 197, y: 150 },
    { id: 'blue', color: BLUE, x: 126, y: 191 },
    { id: 'cyan', color: CYAN, x: 126, y: 109 },
  ];
  return (
    <Animated.View pointerEvents="none" style={[styles.glow, { opacity: dim ? 0.2 : 0.75, transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]}>
      <Svg width={300} height={300}>
        <Defs>
          {spots.map((s) => (
            <RadialGradient key={s.id} id={`about-${s.id}`} cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={s.color} stopOpacity="0.8" />
              <Stop offset="0.6" stopColor={s.color} stopOpacity="0.27" />
              <Stop offset="1" stopColor={s.color} stopOpacity="0" />
            </RadialGradient>
          ))}
        </Defs>
        {spots.map((s) => (
          <Circle key={s.id} cx={s.x} cy={s.y} r={79} fill={`url(#about-${s.id})`} />
        ))}
      </Svg>
    </Animated.View>
  );
}

/** The light that runs round while it looks and downloads. */
function Ring({ on }: { on: boolean }) {
  const turn = useLoop(1500, on);
  const show = useSprung(on ? 1 : 0, 0);
  return (
    <Animated.View pointerEvents="none" style={[styles.ring, { opacity: show, transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]}>
      <Svg width={236} height={236} viewBox="0 0 100 100">
        <Defs>
          <Fade id="about-comet" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={CYAN} stopOpacity="0" />
            <Stop offset="1" stopColor={VIOLET} stopOpacity="1" />
          </Fade>
        </Defs>
        <Circle cx={50} cy={50} r={46} fill="none" stroke="url(#about-comet)" strokeWidth={2.6} strokeLinecap="round" strokeDasharray="190 100" />
      </Svg>
    </Animated.View>
  );
}

const MARKS = { ready: { icon: 'arrow-up', color: BLUE }, latest: { icon: 'checkmark', color: GOOD }, error: { icon: 'close', color: BAD } } as const;

/** How it ended, on a round sign that jumps into the middle. */
function Mark({ stage }: { stage: keyof typeof MARKS }) {
  const come = useSprung(1, 0);
  const { icon, color } = MARKS[stage];
  return (
    <Animated.View pointerEvents="none" style={[styles.mark, { backgroundColor: color, transform: [{ scale: come }, { rotate: come.interpolate({ inputRange: [0, 1], outputRange: ['-90deg', '0deg'] }) }] }]}>
      <Ionicons name={icon} size={40} color="#FFFFFF" />
    </Animated.View>
  );
}

const BITS = Array.from({ length: 34 }, (_, n) => {
  const angle = (n / 34) * Math.PI * 2;
  const far = 80 + (n % 5) * 22;
  return { x: Math.cos(angle) * far, y: Math.sin(angle) * far, color: [VIOLET, BLUE, CYAN, '#FFD166', '#32D25C'][n % 5] };
});

/** Small coloured pieces that fly out once when it has gone well. */
function Burst() {
  const [fly] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const run = Animated.timing(fly, { toValue: 1, duration: lasting(950), easing: Easing.out(Easing.cubic), useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [fly]);
  if (reduceMotion()) return null;
  return (
    <View pointerEvents="none" style={styles.burst}>
      {BITS.map((b, i) => (
        <Animated.View
          key={i}
          style={[
            styles.bit,
            {
              backgroundColor: b.color,
              opacity: fly.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 0.9, 0] }),
              transform: [
                { translateX: fly.interpolate({ inputRange: [0, 1], outputRange: [0, b.x] }) },
                { translateY: fly.interpolate({ inputRange: [0, 1], outputRange: [0, b.y] }) },
                { rotate: fly.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '220deg'] }) },
                { scale: fly.interpolate({ inputRange: [0, 1], outputRange: [1, 0.3] }) },
              ],
            },
          ]}
        />
      ))}
    </View>
  );
}

/** The one button: it looks, shows how far the download is, and restarts into what came. */
function Go({ stage, fill, percent, onPress }: { stage: Exclude<Stage, 'off'>; fill: Animated.Value; percent: number | null; onPress: () => void }) {
  const busy = stage === 'checking' || stage === 'downloading';
  const [wide, setWide] = useState(0);
  const shine = useLoop(3000, stage !== 'latest');
  const pulse = useLoop(1600, stage === 'ready');
  const label = stage === 'downloading' ? (percent === null ? 'Downloading…' : `Downloading ${percent}%`) : BUTTON[stage];
  return (
    <View>
      {stage === 'ready' && (
        <Animated.View
          pointerEvents="none"
          style={[styles.pulse, { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }), transform: [{ scaleX: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] }) }, { scaleY: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.55] }) }] }]}
        />
      )}
      <SoftPressable accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={onPress} onLayout={(e) => setWide(e.nativeEvent.layout.width)} style={styles.go}>
        <LinearGradient colors={stage === 'latest' ? [GOOD, GOOD] : [VIOLET, BLUE]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.4 }} style={StyleSheet.absoluteFill} />
        {stage === 'downloading' && <Animated.View style={[styles.done, { transform: [{ scaleX: fill }] }]} />}
        {stage !== 'latest' && wide > 0 && (
          <Animated.View style={[styles.shine, { transform: [{ translateX: shine.interpolate({ inputRange: [0, 0.6, 1], outputRange: [-80, wide, wide] }) }] }]}>
            <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.35)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
        )}
        <Text style={styles.goText}>{label}</Text>
      </SoftPressable>
    </View>
  );
}

const versionOf = (u: Updates) => (u.runningUpdateDate ? u.runningUpdateDate.toLocaleDateString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Built-in');

/** Settings → About and updates. */
export function About({ updates }: { updates: Updates }) {
  const stage = stageOf(updates);
  // How far the download is, 0 to 1; null while the phone has not said.
  const part = stage === 'downloading' && typeof updates.progress === 'number' ? Math.min(1, Math.max(0, updates.progress)) : null;
  const [fill] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (stage !== 'downloading') return fill.setValue(0);
    const run = Animated.timing(fill, { toValue: part ?? 0, duration: lasting(250), useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [fill, stage, part]);
  const [shake] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (stage !== 'error' || reduceMotion()) return;
    const run = Animated.sequence([-14, 12, -8, 5, 0].map((toValue) => Animated.timing(shake, { toValue, duration: paced(105), useNativeDriver: true })));
    run.start();
    return () => run.stop();
  }, [shake, stage]);
  const ended = stage === 'ready' || stage === 'latest' || stage === 'error' ? stage : null;
  return (
    <>
      <View style={styles.stage}>
        <Glow dim={stage === 'error'} />
        <Ring on={stage === 'checking' || stage === 'downloading'} />
        <Animated.View style={{ transform: [{ translateX: shake }] }}>
          <Layers stage={stage} fill={fill} />
        </Animated.View>
        {ended && <Mark key={ended} stage={ended} />}
        {(stage === 'ready' || stage === 'latest') && <Burst key={`burst-${stage}`} />}
      </View>

      <View style={styles.head}>
        <Text accessibilityRole="header" style={styles.name}>Phone Themes</Text>
        {updates.supported && (
          <View style={styles.chips}>
            {[`Version ${versionOf(updates)}`, updates.channel ?? '–', (updates.runtimeVersion ?? '–').slice(0, 8)].map((chip, i) => (
              <View key={i} style={styles.chip}>
                <Text style={styles.chipText}>{chip}</Text>
              </View>
            ))}
          </View>
        )}
      </View>

      <Rise key={stage}>
        <Text accessibilityLiveRegion="polite" style={styles.say}>{WORDS[stage]}</Text>
      </Rise>
      {stage !== 'off' && <Go stage={stage} fill={fill} percent={part === null ? null : Math.round(part * 100)} onPress={stage === 'ready' ? updates.apply : updates.checkNow} />}

      <Rise after={90}>
        <Card icons>
          {updates.supported && (
            <Row
              title="Last checked"
              icon="time"
              tint={TINTS.green}
              subtitle={updates.lastChecked ? `At ${updates.lastChecked.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Not yet since the app started'}
            />
          )}
          {updates.supported && <Row title="Updates come by themselves" icon="download" tint={TINTS.violet} subtitle="Downloaded quietly, used after a restart" />}
          <ReportRow />
        </Card>
      </Rise>
      <CrashCard />
    </>
  );
}

const styles = themed(() => ({
  stage: { height: 268, alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute', width: 300, height: 300 },
  ring: { position: 'absolute', width: 236, height: 236 },
  stack: { width: 170, height: 170, alignItems: 'center', justifyContent: 'center' },
  layer: { position: 'absolute' },
  flat: { transform: [{ scaleY: 0.55 }] },
  tile: { width: SIDE, height: SIDE, borderRadius: 28, overflow: 'hidden', transform: [{ rotate: '45deg' }], boxShadow: '10px 10px 24px rgba(0,0,0,0.2), inset 0px 0px 0px 1.5px rgba(255,255,255,0.5)' },
  liquid: { position: 'absolute', left: 0, top: 0, width: SIDE, height: SIDE, backgroundColor: 'rgba(255,255,255,0.66)' },
  sheen: { position: 'absolute', top: -SIDE / 2, left: SIDE / 2 - 13, width: 26, height: SIDE * 2, backgroundColor: 'rgba(255,255,255,0.3)' },
  mark: { position: 'absolute', width: 74, height: 74, borderRadius: 37, alignItems: 'center', justifyContent: 'center', boxShadow: '0px 10px 30px rgba(0,0,0,0.28)' },
  burst: { position: 'absolute', left: '50%', top: '50%' },
  bit: { position: 'absolute', left: -4, top: -4, width: 9, height: 9, borderRadius: 3 },
  head: { alignItems: 'center', gap: 8 },
  name: { color: INK, fontSize: 28, fontWeight: '800', letterSpacing: -0.4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  chip: { borderRadius: 20, backgroundColor: CARD, paddingHorizontal: 9, paddingVertical: 5 },
  chipText: { color: DIM, fontSize: 12.5 },
  say: { color: DIM, fontSize: 15, lineHeight: 21, textAlign: 'center', minHeight: 24 },
  go: { minHeight: 56, borderRadius: 28, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  goText: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  done: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, transformOrigin: 'left', backgroundColor: 'rgba(255,255,255,0.24)' },
  shine: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 70 },
  pulse: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 28, backgroundColor: BLUE },
}));
