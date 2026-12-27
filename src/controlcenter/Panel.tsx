import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { themed, useLightScheme } from '../pixel/md';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState, type ComponentRef, type RefObject } from 'react';
import { Animated, PanResponder, ScrollView, StyleSheet, View, useWindowDimensions, Dimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SOFT_SCROLL } from '../design/softScroll';
import { Appear } from '../design/Appear';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { INK, PAGE, styles as ui } from '../components/help/ui';
import { reduceMotion } from '../design/motionPrefs';
import { slide } from '../design/slide';
import { Text } from '../design/systemFont';
import { space } from '../design/tokens';
import { useNotifications } from '../hooks/useNotifications';
import { usePowerSave } from '../hooks/powerSave';
import { Controls } from './Controls';
import { History } from './History';
import { controlCenter } from './native';
import { Now } from './Now';
import { onCard } from './SwipeAway';
import { useStepBack } from './useStepBack';
import { LauncherKit } from '../../modules/launcher-kit';
import { readHomeOptions } from '../settings/homeOptions';

export type PanelKind = 'notifications' | 'controls';

/** A clearly sideways drag. A slider being dragged keeps the finger: it refuses to hand it over. */
export const isAcross = (dx: number, dy: number) => Math.abs(dx) > 16 && Math.abs(dx) > Math.abs(dy) * 1.3;

/** A clearly upward drag, which closes a centre once its list has nothing more to scroll to. */
export const isUp = (dx: number, dy: number) => dy < -24 && -dy > Math.abs(dx) * 2;

/** Where the list is: its scroll offset, how tall the window on it is, and how tall it is. */
export type ListPlace = { offset: number; view: number; content: number };
export const atEnd = (at: ListPlace) => at.offset + at.view >= at.content - 4;

/** The list's place, kept outside rendering: it changes with every scroll and draws nothing. */
class ListState implements ListPlace {
  offset = 0;
  view = 0;
  content = 0;
  private fromEnd = false;
  private left = false;
  measured(view: number) {
    this.view = view;
  }
  grew(content: number) {
    this.content = content;
  }
  scrolled(offset: number) {
    this.offset = offset;
  }
  beganDrag() {
    this.fromEnd = atEnd(this);
  }
  /** A drag of a long list that began and ended at its end: it was pulled up with nothing more to show. */
  pulledPast(offset: number) {
    this.offset = offset;
    return this.fromEnd && atEnd(this) && this.content > this.view;
  }
  /** True the first time only: a centre closes once. */
  leave() {
    const first = !this.left;
    this.left = true;
    return first;
  }
}

/** There are two centres, so a sideways swipe either way goes to the other one. */
export function swipedTo(now: PanelKind, dx: number): PanelKind {
  if (Math.abs(dx) <= 40) return now;
  return now === 'notifications' ? 'controls' : 'notifications';
}


const KINDS = ['notifications', 'controls'] as const;
const other = (kind: PanelKind): PanelKind => (kind === 'notifications' ? 'controls' : 'notifications');

/** The centre in front, kept outside rendering for the gesture, which is made once. */
class Front {
  constructor(public kind: PanelKind) {}
  show(kind: PanelKind) {
    this.kind = kind;
  }
}

const spring = (value: Animated.Value, toValue: number) =>
  Animated.spring(value, { toValue, stiffness: 170, damping: 26, mass: 1, useNativeDriver: true });

/**
 * The launcher's own Notification Center and Control Center, pulled down over the home screen.
 * Over the home screen (`blurTarget`) they are frosted clear glass; over another app, which cannot be blurred, a deeper tint.
 */
export function Panel({ kind: opened, onClose, blurTarget }: { kind: PanelKind; onClose: () => void; blurTarget?: RefObject<ComponentRef<typeof View> | null> }) {
  // A swipe across moves between the two: right from notifications to controls, left from controls back.
  const [kind, setKind] = useState(opened);
  const [from, setFrom] = useState(opened);
  if (opened !== from) {
    setFrom(opened);
    setKind(opened);
  }
  // The two are side by side only while one is giving way to the other.
  const [moving, setMoving] = useState(false);
  const [front] = useState(() => new Front(opened));
  // Where each one is, sideways. The one not on show waits just off the screen.
  const [at] = useState(() => {
    const away = Dimensions.get('window').width;
    return {
      notifications: new Animated.Value(opened === 'notifications' ? 0 : away),
      controls: new Animated.Value(opened === 'controls' ? 0 : away),
    };
  });
  useEffect(() => {
    front.show(opened);
    at[opened].setValue(0);
    at[other(opened)].setValue(Dimensions.get('window').width);
  }, [opened, front, at]);
  const [lists] = useState(() => ({ notifications: new ListState(), controls: new ListState() }));
  // Closing happens once, whichever centre asked.
  const [closing] = useState(() => new ListState());
  // Up and away, then closed.
  const [lift] = useState(() => new Animated.Value(1));
  const leave = useCallback(() => {
    if (closing.leave()) slide(lift, 0, onClose);
  }, [closing, lift, onClose]);
  // Notifications: what is there now, or the history.
  const [history, setHistory] = useState(false);
  const leaveHistory = useCallback(() => setHistory(false), []);

  // Both slide together, like two pages: `way` is the side the one on show leaves by (-1 left, 1 right).
  const [turn] = useState(() => (to: PanelKind, way: number) => {
    const was = other(to);
    front.show(to);
    setKind(to);
    if (reduceMotion()) {
      at[to].setValue(0);
      at[was].setValue(way * Dimensions.get('window').width);
      setMoving(false);
      if (to === 'controls') setHistory(false);
      return;
    }
    setMoving(true);
    Animated.parallel([spring(at[to], 0), spring(at[was], way * Dimensions.get('window').width)]).start(({ finished }) => {
      if (!finished) return;
      setMoving(false);
      if (to === 'controls') setHistory(false);
    });
  });
  // What is on show follows the finger, and the other one comes with it.
  const [swipe] = useState(() => {
    let up = false;
    const place = (dx: number) => {
      const side = Math.sign(dx) || 1;
      at[front.kind].setValue(dx);
      at[other(front.kind)].setValue(dx - side * Dimensions.get('window').width);
    };
    const back = (dx: number) => {
      const side = Math.sign(dx) || 1;
      Animated.parallel([spring(at[front.kind], 0), spring(at[other(front.kind)], -side * Dimensions.get('window').width)]).start(
        ({ finished }) => finished && setMoving(false),
      );
    };
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => {
        up = !isAcross(g.dx, g.dy) && isUp(g.dx, g.dy) && atEnd(lists[front.kind]);
        // Sideways on a notification is for clearing it.
        return up || (isAcross(g.dx, g.dy) && !onCard.now);
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        if (up || reduceMotion()) return;
        const next = other(front.kind);
        at[front.kind].stopAnimation();
        at[next].stopAnimation();
        at[next].setValue(Dimensions.get('window').width);
        lists[next].scrolled(0);
        setMoving(true);
      },
      onPanResponderMove: (_, g) => {
        if (!up && !reduceMotion()) place(g.dx);
      },
      onPanResponderTerminate: () => back(1),
      onPanResponderRelease: (_, g) => {
        if (up) {
          if (g.dy < -60) leave();
          return;
        }
        // Kept now: React Native empties the gesture's numbers as soon as the finger is up.
        const { dx } = g;
        const to = swipedTo(front.kind, dx);
        if (to === front.kind) return back(dx);
        if (!reduceMotion()) place(dx);
        turn(to, Math.sign(dx));
      },
    });
  });
  // The tabs at the top move the same way as a swipe does: Notifications is on the left, Controls on the right.
  const show = (to: PanelKind) => {
    if (to === kind) return;
    const way = to === 'controls' ? -1 : 1;
    lists[to].scrolled(0);
    at[to].setValue(-way * Dimensions.get('window').width);
    turn(to, way);
  };
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [anim] = useState(() => new Animated.Value(0));
  // Only while History is what is on show: a swipe to Control Center leaves it behind.
  useStepBack(history && kind === 'notifications', leaveHistory);
  const items = useNotifications(kind === 'notifications' || moving);
  useEffect(() => slide(anim, 1), [anim]);
  const glass = kind === 'controls' || !history;
  const lightScheme = useLightScheme();
  // Battery saver on, or a hot phone: no live blur, the deeper tint instead.
  const saving = usePowerSave();
  const frost = !!blurTarget && !saving;
  // Read as the panel opens: it may be over another app, outside the launcher's own settings.
  const [clear] = useState(() => {
    try {
      return readHomeOptions(JSON.parse(LauncherKit?.getSetting('launcherSettings') || '{}')).panelClear;
    } catch {
      return 0;
    }
  });
  const cc = controlCenter;
  if (!cc) return null;
  return (
    <Animated.View
      {...swipe.panHandlers}
      style={[
        StyleSheet.absoluteFill,
        {
          backgroundColor: glass ? 'transparent' : PAGE,
          opacity: anim,
          transform: [
            { translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [-height, 0] }) },
            // Both centres come down from the top the same way.
            { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-height * 0.12, 0] }) },
          ],
        },
      ]}
    >
      {glass ? (
        <>
          <StatusBar style="light" />
          {frost && <BlurView blurTarget={blurTarget} blurMethod="dimezisBlurViewSdk31Plus" intensity={40} tint="dark" style={StyleSheet.absoluteFill} />}
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(10,18,34,${((frost ? 0.22 : 0.74) * (1 - clear)).toFixed(2)})` }]} />
        </>
      ) : (
        <>
          <StatusBar style={lightScheme ? 'dark' : 'light'} />
          <View style={[ui.header, styles.header, { paddingTop: insets.top + 10 }]}>
            <View style={styles.fill}>
              <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={styles.title}>
                History
              </Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Show current" onPress={() => setHistory(false)} style={ui.back}>
              <Ionicons name="notifications" size={20} color={INK} />
            </Pressable>
          </View>
        </>
      )}
      {glass && (
        <View style={[styles.tabs, { marginTop: insets.top + 6 }]}>
          {TABS.map(([to, name]) => (
            <Pressable key={to} accessibilityRole="tab" accessibilityState={{ selected: kind === to }} hitSlop={8} onPress={() => show(to)} style={[styles.tab, kind === to && styles.tabOn]}>
              <Text style={[styles.tabText, { color: kind === to ? '#111111' : '#FFFFFF' }]}>{name}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <View style={styles.pages}>
        {KINDS.filter((page) => moving || page === kind).map((page) => (
          <Animated.View
            key={page}
            style={[StyleSheet.absoluteFill, { transform: [{ translateX: at[page] }] }]}
            pointerEvents={page === kind ? 'auto' : 'none'}
            accessibilityElementsHidden={page !== kind}
            importantForAccessibility={page === kind ? 'auto' : 'no-hide-descendants'}
          >
            <ScrollView {...SOFT_SCROLL}
              // Starts under the clock, battery and tabs: a list scrolled up is cut off there instead of running into them.
              style={styles.fill}
              contentContainerStyle={[ui.content, styles.tall, glass && { paddingTop: 10 }, { paddingBottom: insets.bottom + (page === 'controls' ? 12 : 32) }]}
              keyboardShouldPersistTaps="handled"
              // A long list scrolls itself: pulled up again when it is already at its end, it closes the centre.
              scrollEventThrottle={16}
              onLayout={(e) => lists[page].measured(e.nativeEvent.layout.height)}
              onContentSizeChange={(_, h) => lists[page].grew(h)}
              onScroll={(e) => lists[page].scrolled(e.nativeEvent.contentOffset.y)}
              onScrollBeginDrag={() => lists[page].beganDrag()}
              onScrollEndDrag={(e) => {
                if (lists[page].pulledPast(e.nativeEvent.contentOffset.y)) leave();
              }}
              showsVerticalScrollIndicator={false}
            >
              {/* A new one for History, so that it arrives softly. One sliding in is already there: fading it in from
                  nothing as well looked like a gap. */}
              <Appear key={history && page === 'notifications' ? 'history' : 'main'} still={moving} style={styles.page}>
                {page === 'controls' ? (
                  <Controls cc={cc} onClose={onClose} />
                ) : history ? (
                  <History cc={cc} />
                ) : (
                  <Now items={items} onOpened={onClose} onHistory={() => setHistory(true)} />
                )}
              </Appear>
            </ScrollView>
          </Animated.View>
        ))}
      </View>
    </Animated.View>
  );
}

const TABS = [['notifications', 'Notifications'], ['controls', 'Controls']] as const;

const styles = themed(() => ({
  fill: { flex: 1 },
  pages: { flex: 1, overflow: 'hidden' },
  tabs: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  tab: { paddingHorizontal: space.lg, paddingVertical: 7, borderRadius: 18, backgroundColor: 'rgba(128,128,150,0.24)' },
  tabOn: { backgroundColor: '#FFFFFF' },
  tabText: { fontSize: 13, fontWeight: '600' },
  tall: { flexGrow: 1 },
  page: { flexGrow: 1, gap: space.md },
  header: { alignItems: 'flex-end', gap: space.sm },
  title: { color: INK, fontSize: 30, fontWeight: '800' },
}));
