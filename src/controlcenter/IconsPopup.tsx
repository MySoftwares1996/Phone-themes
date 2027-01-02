import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Easing, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit, type AppNotification } from '../../modules/launcher-kit';
import { reduceMotion } from '../design/motionPrefs';
import { atPace, paced } from '../design/pace';
import { Glide, RESTS_PART, soft } from '../design/soft';
import { SOFT_SCROLL } from '../design/softScroll';
import { Text } from '../design/systemFont';
import { setKept, useKept } from '../settings/kept';
import { useNotifications } from '../hooks/useNotifications';
import { AppBadge } from './AppBadge';
import { ago } from './logic';
import { useMutedApps } from './muted';
import { loadNc } from './NcLook';
import { byApp, takeOff } from './Now';
import { Soft } from './Soft';
import { SoftList, type Going } from './SoftList';
import { SwipeAway } from './SwipeAway';
import type { IconName } from './tiles';
import { useStepBack } from './useStepBack';

const LEAVES_MS = 220;
/** The app that was chosen is in front by then. */
const NOTHING_CAME_MS = 900;
/** Where the icons are in the bar, from the left edge: the window grows out of them. */
const ICONS_AT = 78;

const VIEW = 'iconsView';

/** The same order as the icons in the bar: the app with the newest one first, and all of an app together. */
export const inOrder = (items: AppNotification[]) => byApp([...items].sort((a, b) => b.postTime - a.postTime)).flat();

/** The ways to look at them; the one chosen stays. */
type ViewKind = 'list' | 'cards' | 'apps';
const VIEWS: { id: ViewKind; name: string; icon: IconName }[] = [
  { id: 'list', name: 'List', icon: 'list' },
  { id: 'cards', name: 'Cards', icon: 'albums' },
  { id: 'apps', name: 'By app', icon: 'grid' },
];
const TAB = 38;

const nameOf = (n: AppNotification) => n.appName ?? n.packageName;
const said = (n: AppNotification) => n.text.replace(/\s*\n\s*/g, ' ');

/** One after another, the first few only: the others are out of sight. */
const waits = (i: number) => paced(40 + Math.min(i, 7) * 42);

/** From 0 to 1 on a spring that swings a little, each one a moment after the one before. */
function useComes(i: number, swing = 17) {
  const [come] = useState(() => new Animated.Value(reduceMotion() ? 1 : 0));
  useEffect(() => {
    if (!reduceMotion()) Animated.spring(come, { ...atPace({ stiffness: 210, damping: swing }), mass: 1, ...RESTS_PART, toValue: 1, delay: waits(i), useNativeDriver: true }).start();
    // Only as it comes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [come]);
  return come;
}

/** To and fro between 0 and 1 for as long as it is seen. */
function useBreath(ms: number, on = true) {
  const [breath] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!on || reduceMotion()) return;
    const half = { duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true };
    const run = Animated.loop(Animated.sequence([Animated.timing(breath, { ...half, toValue: 1 }), Animated.timing(breath, { ...half, toValue: 0 })]));
    run.start();
    return () => run.stop();
  }, [breath, ms, on]);
  return breath;
}

type Shown = { items: AppNotification[]; now: number; hidden: string[]; open: (n: AppNotification) => void; clear: (n: AppNotification) => void; ways: ReadonlyMap<string, Going> };

/** A live dot on the newest one. */
function Newest() {
  const breath = useBreath(900);
  const [ring] = useState(() => ({ opacity: breath.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }), transform: [{ scale: breath.interpolate({ inputRange: [0, 1], outputRange: [1, 2.4] }) }] }));
  return (
    <View style={styles.dot}>
      <Animated.View style={[styles.dot, styles.ring, ring]} />
    </View>
  );
}

function Line({ n, i, newest, now, hidden, open, clear }: { n: AppNotification; i: number; newest: boolean; now: number; hidden: boolean; open: Shown['open']; clear: Shown['clear'] }) {
  const come = useComes(i);
  const [look] = useState(() => ({
    opacity: come.interpolate({ inputRange: [0, 0.6], outputRange: [0, 1], extrapolate: 'clamp' }),
    transform: [{ translateX: come.interpolate({ inputRange: [0, 1], outputRange: [-26, 0] }) }, { translateY: come.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
  }));
  const [badge] = useState(() => ({ transform: [{ scale: come.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }));
  const title = hidden ? nameOf(n) : n.title || nameOf(n);
  return (
    <Animated.View style={look}>
      <Soft accessibilityRole="button" accessibilityLabel={`${title}. ${hidden ? '' : n.text}`} accessibilityActions={[{ name: 'clear', label: 'Clear' }]} onAccessibilityAction={(e) => e.nativeEvent.actionName === 'clear' && clear(n)} onPress={() => open(n)} style={styles.line}>
        <Animated.View style={badge}>
          <AppBadge packageName={n.packageName} sign={n.icon} size={42} />
        </Animated.View>
        <View style={styles.words}>
          <View style={styles.first}>
            {newest && <Newest />}
            <Text numberOfLines={1} style={styles.title}>{title}</Text>
            <Text style={styles.time}>{ago(n.postTime, now)}</Text>
          </View>
          {!!n.text && !hidden && <Text numberOfLines={2} style={styles.text}>{said(n)}</Text>}
        </View>
      </Soft>
    </Animated.View>
  );
}

/** One under another. A swipe to the right clears one, and those below it move up. */
function Lines({ items, now, hidden, open, clear, ways }: Shown) {
  const newest = Math.max(...items.map((n) => n.postTime));
  const entries = items.map((n, i) => ({
    key: n.key,
    node: (
      <SwipeAway toRight onClear={() => clear(n)}>
        <Line n={n} i={i} newest={items.length > 1 && n.postTime === newest} now={now} hidden={hidden.includes(n.packageName)} open={open} clear={clear} />
      </SwipeAway>
    ),
  }));
  return (
    <ScrollView {...SOFT_SCROLL} style={styles.scroll} contentContainerStyle={styles.list}>
      <SoftList entries={entries} ways={ways} gap={2} />
    </ScrollView>
  );
}

const CARD_TALL = 168;
/** What a card leaves of the window's width, so that the next one is seen. */
const PEEKS = 56;

/** One large card, turned a little for as long as it is on its way to the middle. */
function Card({ n, i, wide, along, now, hidden, open }: { n: AppNotification; i: number; wide: number; along: Animated.Value; now: number; hidden: boolean; open: Shown['open'] }) {
  const come = useComes(i, 15);
  const breath = useBreath(2300, i < 2);
  const look = useMemo(() => {
    const at = (values: (number | string)[]) => along.interpolate({ inputRange: [(i - 1) * wide, i * wide, (i + 1) * wide], outputRange: values as number[], extrapolate: 'clamp' });
    return {
      opacity: Animated.multiply(come.interpolate({ inputRange: [0, 0.6], outputRange: [0, 1], extrapolate: 'clamp' }), at([0.6, 1, 0.6])),
      transform: [
        { perspective: 900 },
        { translateX: come.interpolate({ inputRange: [0, 1], outputRange: [70, 0] }) },
        { translateX: at([-34, 0, 34]) },
        { scale: at([0.88, 1, 0.88]) },
        { rotateY: at(['-16deg', '0deg', '16deg']) as unknown as string },
      ],
    };
  }, [along, come, i, wide]);
  const [floats] = useState(() => ({ transform: [{ translateY: breath.interpolate({ inputRange: [0, 1], outputRange: [1.5, -2.5] }) }] }));
  const title = hidden ? nameOf(n) : n.title || nameOf(n);
  return (
    <Animated.View style={[{ width: wide }, look]}>
      <Soft accessibilityRole="button" accessibilityLabel={`${title}. ${hidden ? '' : n.text}`} onPress={() => open(n)} style={styles.card}>
        <View style={styles.cardHead}>
          <Animated.View style={floats}>
            <AppBadge packageName={n.packageName} sign={n.icon} size={46} />
          </Animated.View>
          <View style={styles.words}>
            <Text numberOfLines={1} style={styles.small}>{nameOf(n)}</Text>
            <Text style={styles.time}>{ago(n.postTime, now)}</Text>
          </View>
        </View>
        {!hidden && <Text numberOfLines={1} style={styles.cardTitle}>{title}</Text>}
        {!!n.text && !hidden && <Text numberOfLines={3} style={styles.text}>{said(n)}</Text>}
      </Soft>
    </Animated.View>
  );
}

const DOTS = 8;

function Cards({ items, now, hidden, open, wide: window }: Shown & { wide: number }) {
  const wide = window - PEEKS;
  const [along] = useState(() => new Animated.Value(0));
  const [scrolls] = useState(() => Animated.event([{ nativeEvent: { contentOffset: { x: along } } }], { useNativeDriver: true }));
  const dots = items.length > 1 && items.length <= DOTS;
  return (
    <View>
      <Animated.ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={wide}
        onScroll={scrolls}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingHorizontal: PEEKS / 2, paddingTop: 10, paddingBottom: dots ? 8 : 18 }}
      >
        {items.map((n, i) => (
          <Card key={n.key} n={n} i={i} wide={wide} along={along} now={now} hidden={hidden.includes(n.packageName)} open={open} />
        ))}
      </Animated.ScrollView>
      {dots && (
        <View style={styles.dots}>
          {items.map((n, i) => {
            const at = (values: number[]) => along.interpolate({ inputRange: [(i - 1) * wide, i * wide, (i + 1) * wide], outputRange: values, extrapolate: 'clamp' });
            return <Animated.View key={n.key} style={[styles.pageDot, { opacity: at([0.35, 1, 0.35]), transform: [{ scale: at([1, 1.35, 1]) }] }]} />;
          })}
        </View>
      )}
    </View>
  );
}

/** An app's icon, large, with how many it has to say; it floats a little until it is chosen. */
function AppIcon({ list, i, chosen, onPress }: { list: AppNotification[]; i: number; chosen: boolean; onPress: () => void }) {
  const come = useComes(i, 13);
  const breath = useBreath(1700 + (i % 3) * 260, !chosen);
  const [picked] = useState(() => new Animated.Value(chosen ? 1 : 0));
  useEffect(() => {
    if (reduceMotion()) picked.setValue(chosen ? 1 : 0);
    else Animated.spring(picked, { ...atPace({ stiffness: 260, damping: 17 }), mass: 1, ...RESTS_PART, toValue: chosen ? 1 : 0, useNativeDriver: true }).start();
  }, [picked, chosen]);
  const [look] = useState(() => ({
    opacity: come.interpolate({ inputRange: [0, 0.4], outputRange: [0, 1], extrapolate: 'clamp' }),
    transform: [
      { translateY: Animated.add(come.interpolate({ inputRange: [0, 1], outputRange: [-34, 0] }), breath.interpolate({ inputRange: [0, 1], outputRange: [0, -3] })) },
      { scale: Animated.multiply(come.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }), picked.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] })) },
    ],
  }));
  const [halo] = useState(() => ({ opacity: picked, transform: [{ scale: picked.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] }));
  return (
    <Soft accessibilityRole="button" accessibilityState={{ selected: chosen }} accessibilityLabel={`${nameOf(list[0])}, ${list.length}`} onPress={onPress} style={styles.app}>
      <Animated.View style={look}>
        <Animated.View style={[styles.halo, halo]} />
        <AppBadge packageName={list[0].packageName} sign={list[0].icon} size={50} />
        {list.length > 1 && (
          <View style={styles.count}>
            <Text style={styles.countText}>{list.length > 99 ? '99+' : list.length}</Text>
          </View>
        )}
      </Animated.View>
      <Text numberOfLines={1} style={styles.appName}>{nameOf(list[0])}</Text>
    </Soft>
  );
}

function Apps({ items, ...shown }: Shown) {
  const apps = useMemo(() => byApp(items), [items]);
  const [of, setOf] = useState(apps[0]?.[0].packageName);
  const list = apps.find((a) => a[0].packageName === of) ?? apps[0] ?? [];
  return (
    <View style={styles.apps}>
      <ScrollView {...SOFT_SCROLL} horizontal showsHorizontalScrollIndicator={false} style={styles.scroll} contentContainerStyle={styles.appRow}>
        {apps.map((a, i) => (
          <AppIcon key={a[0].packageName} list={a} i={i} chosen={a === list} onPress={() => setOf(a[0].packageName)} />
        ))}
      </ScrollView>
      {list.length > 0 && <Lines key={list[0].packageName} {...shown} items={list} />}
    </View>
  );
}

/** Which way to look at them: the light patch glides to the one that is chosen. */
function Ways({ view, onChange }: { view: ViewKind; onChange: (view: ViewKind) => void }) {
  const at = VIEWS.findIndex((v) => v.id === view);
  const [glide] = useState(() => new Glide(at * TAB, 16));
  useEffect(() => glide.to(at * TAB), [glide, at]);
  return (
    <View accessibilityRole="tablist" style={styles.ways}>
      <Animated.View style={[styles.patch, { transform: [{ translateX: glide.value }] }]} />
      {VIEWS.map((v) => (
        <Soft key={v.id} accessibilityRole="tab" accessibilityLabel={v.name} accessibilityState={{ selected: v.id === view }} hitSlop={{ top: 6, bottom: 6 }} onPress={() => onChange(v.id)} style={styles.way}>
          <Ionicons name={v.icon} size={18} color="#FFFFFF" />
        </Soft>
      ))}
    </View>
  );
}

/**
 * Opened with a tap on the apps' icons in the status bar: a small window that grows out of them, with what those apps
 * have to say. A tap on one opens it, a swipe to the right clears it; beside the window, or Back, closes it.
 */
export function IconsPopup({ onClose }: { onClose: () => void }) {
  const all = useNotifications(true);
  const muted = useMutedApps();
  const [hidden] = useState(() => loadNc().hidden);
  const [now] = useState(() => Date.now());
  // Cleared here: gone at once, without waiting for the phone to say so.
  const [cleared, setCleared] = useState<string[]>([]);
  const items = useMemo(() => inOrder(all.filter((n) => !cleared.includes(`${n.key} ${n.postTime}`) && !muted.some((m) => m.packageName === n.packageName))), [all, muted, cleared]);
  const [ways, setWays] = useState<ReadonlyMap<string, Going>>(new Map());
  const clear = (n: AppNotification) => {
    setWays(new Map([[n.key, 'thrown']]));
    const gone = takeOff([n]).map((g) => `${g.key} ${g.postTime}`);
    setCleared((before) => [...before, ...gone]);
  };
  const kept = useKept(VIEW);
  const view = VIEWS.find((v) => v.id === kept)?.id ?? 'list';
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = Math.min(360, width - 24);
  const [tall, setTall] = useState(0);
  const [come] = useState(() => new Animated.Value(0));
  const closing = useRef(false);
  const late = useRef<ReturnType<typeof setTimeout>>(undefined);

  const begun = tall > 0;
  useEffect(() => {
    if (!begun) return;
    if (reduceMotion()) come.setValue(1);
    else Animated.spring(come, { ...atPace({ stiffness: 230, damping: 21 }), mass: 1, ...RESTS_PART, toValue: 1, useNativeDriver: true }).start();
  }, [come, begun]);
  useEffect(() => () => clearTimeout(late.current), []);

  const leave = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    if (reduceMotion()) return onClose();
    LauncherKit?.panelTint?.(0, paced(LEAVES_MS));
    LauncherKit?.panelBlur?.(0, paced(LEAVES_MS));
    Animated.spring(come, { ...soft(19), ...RESTS_PART, restDisplacementThreshold: 0.03, restSpeedThreshold: 1, toValue: 0 }).start(() => onClose());
  }, [come, onClose]);
  useStepBack(true, leave, 'the icons');

  const open = (n: AppNotification) => {
    if (!LauncherKit?.openNotification?.(n.key)) return;
    // It comes over this window, which the phone then closes. Where nothing came after all, it goes by itself.
    clearTimeout(late.current);
    late.current = setTimeout(() => AppState.currentState === 'active' && leave(), NOTHING_CAME_MS);
  };

  const shown = { items, now, hidden, open, clear, ways };
  const look = useMemo(() => {
    const small = 0.24;
    const from = (first: number) => come.interpolate({ inputRange: [0, 1], outputRange: [first, 0] });
    return {
      opacity: come.interpolate({ inputRange: [0, 0.35], outputRange: [0, 1], extrapolate: 'clamp' }),
      // Out of the icons: that point of its upper edge stays where it is.
      transform: [
        { translateX: from((ICONS_AT - 12 - wide / 2) * (1 - small)) },
        { translateY: from((-tall / 2) * (1 - small) - 14) },
        { scale: come.interpolate({ inputRange: [0, 1], outputRange: [small, 1] }) },
      ],
    };
  }, [come, wide, tall]);

  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" style={StyleSheet.absoluteFill} onPress={leave} />
      <Animated.View
        onLayout={(e) => setTall(e.nativeEvent.layout.height)}
        style={[styles.box, { left: 12, top: insets.top + 6, width: wide, maxHeight: Math.round((height - insets.top) * 0.66) }, look]}
      >
        <View style={styles.head}>
          <Text accessibilityRole="header" style={styles.heading}>Notifications</Text>
          {items.length > 0 && <Ways view={view} onChange={(v) => setKept(VIEW, v)} />}
          <Soft accessibilityRole="button" hitSlop={8} onPress={() => LauncherKit?.openPanelWindow('notifications')} style={styles.all}>
            <Text style={styles.allText}>See all</Text>
          </Soft>
        </View>
        {items.length === 0 ? <Text style={styles.none}>Nothing new</Text> : view === 'cards' ? <Cards {...shown} wide={wide} /> : view === 'apps' ? <Apps {...shown} /> : <Lines {...shown} />}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    position: 'absolute', borderRadius: 32, overflow: 'hidden', backgroundColor: 'rgba(44,38,54,0.82)', borderWidth: 0.8, borderColor: 'rgba(255,255,255,0.2)',
    boxShadow: '0px 18px 44px rgba(0,0,0,0.34), inset 0px 1.2px 1px rgba(255,255,255,0.36)',
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 20, paddingRight: 12, paddingTop: 12 },
  heading: { color: '#FFFFFF', fontSize: 18, lineHeight: 24, fontWeight: '700' },
  all: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.14)' },
  allText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  scroll: { flexGrow: 0, flexShrink: 1 },
  list: { paddingHorizontal: 8, paddingTop: 6, paddingBottom: 12 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 24 },
  words: { flex: 1, minWidth: 0 },
  first: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  title: { flex: 1, color: '#FFFFFF', fontSize: 15, lineHeight: 20, fontWeight: '600' },
  time: { color: 'rgba(255,255,255,0.66)', fontSize: 13 },
  text: { color: 'rgba(255,255,255,0.84)', fontSize: 14, lineHeight: 19 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#5EB0FF', alignSelf: 'center' },
  ring: { position: 'absolute', left: 0, top: 0 },
  card: {
    minHeight: CARD_TALL, marginHorizontal: 6, padding: 16, gap: 6, borderRadius: 28, backgroundColor: 'rgba(255,255,255,0.13)', borderWidth: 0.8, borderColor: 'rgba(255,255,255,0.18)',
    boxShadow: '0px 8px 20px rgba(0,0,0,0.2), inset 0px 1px 1px rgba(255,255,255,0.34)',
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 },
  cardTitle: { color: '#FFFFFF', fontSize: 17, lineHeight: 23, fontWeight: '700' },
  small: { color: 'rgba(255,255,255,0.9)', fontSize: 14, lineHeight: 18, fontWeight: '600' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, paddingBottom: 14 },
  pageDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFFFFF' },
  apps: { flexShrink: 1 },
  appRow: { paddingHorizontal: 12, paddingTop: 16, paddingBottom: 6, gap: 6 },
  app: { width: 70, alignItems: 'center', gap: 9 },
  appName: { color: 'rgba(255,255,255,0.84)', fontSize: 13, maxWidth: 68 },
  halo: { position: 'absolute', left: -7, top: -7, right: -7, bottom: -7, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.2)' },
  count: { position: 'absolute', right: -7, top: -6, minWidth: 21, height: 21, paddingHorizontal: 5, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FF3B30' },
  countText: { color: '#FFFFFF', fontSize: 12, lineHeight: 15, fontWeight: '700' },
  ways: { flexDirection: 'row', marginLeft: 'auto', marginRight: 8, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.1)' },
  patch: { position: 'absolute', left: 0, top: 0, bottom: 0, width: TAB, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.24)' },
  way: { width: TAB, height: 36, alignItems: 'center', justifyContent: 'center' },
  none: { color: 'rgba(255,255,255,0.84)', fontSize: 15, textAlign: 'center', paddingVertical: 24 },
});
