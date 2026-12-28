import { themed } from '../pixel/md';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { Animated, PanResponder, ScrollView, StyleSheet, View, useWindowDimensions, Dimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SOFT_SCROLL } from '../design/softScroll';
import { Appear } from '../design/Appear';
import { styles as ui } from '../components/help/ui';
import { reduceMotion } from '../design/motionPrefs';
import { slide } from '../design/slide';
import { space } from '../design/tokens';
import { useNotifications } from '../hooks/useNotifications';
import { faces } from './CcFaces';
import { Controls } from './Controls';
import { holding } from './HoldPopup';
import { controlCenter } from './native';
import { Now } from './Now';
import { onCard } from './SwipeAway';
import { storedOptions } from '../settings/stored';

export type PanelKind = 'notifications' | 'controls';

/** A clearly sideways drag. A slider being dragged keeps the finger: it refuses to hand it over. */
export const isAcross = (dx: number, dy: number) => Math.abs(dx) > 16 && Math.abs(dx) > Math.abs(dy) * 1.3;

/** A clearly upward drag, which closes a centre once its list has nothing more to scroll to. */
export const isUp = (dx: number, dy: number) => dy < -24 && -dy > Math.abs(dx) * 2;

/** Whether a drag began in the lowest quarter of the screen. */
export const beganLow = (g: { moveY: number; dy: number }, height: number) => g.moveY - g.dy > height * 0.75;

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
 * `blurred`: the phone is blurring what is behind the window, so they are frosted clear glass. Where it isn't, the
 * background is hidden.
 */
export function Panel({ kind: opened, onClose, blurred }: { kind: PanelKind; onClose: () => void; blurred?: boolean }) {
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
  // Read as the panel opens: it may be over another app, outside the launcher's own settings.
  const [options] = useState(storedOptions);
  // With one of the two switched off, there is nothing to swipe across to.
  const both = options.notificationCenter && options.controlCenter;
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
  // Both slide together, like two pages: `way` is the side the one on show leaves by (-1 left, 1 right).
  const [turn] = useState(() => (to: PanelKind, way: number) => {
    const was = other(to);
    front.show(to);
    setKind(to);
    if (reduceMotion()) {
      at[to].setValue(0);
      at[was].setValue(way * Dimensions.get('window').width);
      setMoving(false);
      return;
    }
    setMoving(true);
    Animated.parallel([spring(at[to], 0), spring(at[was], way * Dimensions.get('window').width)]).start(({ finished }) => {
      if (finished) setMoving(false);
    });
  });
  // What is on show follows the finger, and the other one comes with it.
  const [swipe] = useState(() => {
    let up = false;
    // Pulled down, for the page before in Control Center.
    let down = false;
    // A swipe up that begins low on the screen closes, whichever page is on show.
    let low = false;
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
        if (holding.now) return false;
        up = !faces.onRail && !isAcross(g.dx, g.dy) && isUp(g.dx, g.dy) && atEnd(lists[front.kind]);
        down = !faces.onRail && front.kind === 'controls' && !!faces.turn && lists.controls.offset <= 0 && isUp(g.dx, -g.dy);
        // g.y0 is only filled in once the gesture is taken (it is 0 here): where the finger is now, less how far it came.
        low = beganLow(g, Dimensions.get('window').height);
        // Sideways on a notification is for clearing it.
        return up || down || (both && isAcross(g.dx, g.dy) && !onCard.now);
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        if (up || down || reduceMotion()) return;
        const next = other(front.kind);
        at[front.kind].stopAnimation();
        at[next].stopAnimation();
        at[next].setValue(Dimensions.get('window').width);
        lists[next].scrolled(0);
        setMoving(true);
      },
      onPanResponderMove: (_, g) => {
        if (!up && !down && !reduceMotion()) place(g.dx);
      },
      onPanResponderTerminate: () => back(1),
      onPanResponderRelease: (_, g) => {
        if (up) {
          // In Control Center a swipe up goes on to the next page first; on the last one, or from low down, it closes.
          if (g.dy < -60 && !(front.kind === 'controls' && !low && faces.turn?.(1))) leave();
          return;
        }
        if (down) {
          if (g.dy > 60) faces.turn?.(-1);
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
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [anim] = useState(() => new Animated.Value(0));
  const items = useNotifications(kind === 'notifications' || moving);
  useEffect(() => slide(anim, 1), [anim]);
  const cc = controlCenter;
  if (!cc) return null;
  return (
    <Animated.View
      {...swipe.panHandlers}
      style={[
        StyleSheet.absoluteFill,
        {
          opacity: anim,
          transform: [
            { translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [-height, 0] }) },
            // Both centres come down from the top the same way.
            { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-height * 0.12, 0] }) },
          ],
        },
      ]}
    >
      <StatusBar style="light" />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(10,18,34,${((blurred ? 0.65 : 0.97) * (1 - options.panelClear)).toFixed(2)})` }]} />
      {/* Clear of the clock and battery: a list scrolled up is cut off there. */}
      <View style={[styles.pages, { marginTop: insets.top }]}>
        {KINDS.filter((page) => moving || page === kind).map((page) => (
          <Animated.View
            key={page}
            style={[StyleSheet.absoluteFill, { transform: [{ translateX: at[page] }] }]}
            pointerEvents={page === kind ? 'auto' : 'none'}
            accessibilityElementsHidden={page !== kind}
            importantForAccessibility={page === kind ? 'auto' : 'no-hide-descendants'}
          >
            <ScrollView {...SOFT_SCROLL}
              style={styles.fill}
              contentContainerStyle={[ui.content, styles.tall, { paddingTop: 10 }, { paddingBottom: insets.bottom + (page === 'controls' ? 12 : 32) }]}
              keyboardShouldPersistTaps="handled"
              // A long list scrolls itself: pulled up again when it is already at its end, it closes the centre.
              scrollEventThrottle={16}
              onLayout={(e) => lists[page].measured(e.nativeEvent.layout.height)}
              onContentSizeChange={(_, h) => lists[page].grew(h)}
              onScroll={(e) => lists[page].scrolled(e.nativeEvent.contentOffset.y)}
              onScrollBeginDrag={() => lists[page].beganDrag()}
              onScrollEndDrag={(e) => {
                if (lists[page].pulledPast(e.nativeEvent.contentOffset.y) && !(page === 'controls' && faces.turn?.(1))) leave();
              }}
              showsVerticalScrollIndicator={false}
            >
              {/* One sliding in is already there: fading it in from nothing as well looked like a gap. */}
              <Appear still={moving} style={styles.page}>
                {page === 'controls' ? <Controls cc={cc} onClose={onClose} /> : <Now items={items} onOpened={onClose} />}
              </Appear>
            </ScrollView>
          </Animated.View>
        ))}
      </View>
    </Animated.View>
  );
}

const styles = themed(() => ({
  fill: { flex: 1 },
  pages: { flex: 1, overflow: 'hidden' },
  tall: { flexGrow: 1 },
  page: { flexGrow: 1, gap: space.md },
}));
