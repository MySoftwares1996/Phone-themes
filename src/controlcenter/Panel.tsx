import { themed } from '../pixel/md';
import { StatusBar } from 'expo-status-bar';
import { memo, startTransition, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Animated, Dimensions, PanResponder, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit } from '../../modules/launcher-kit';
import { SOFT_SCROLL } from '../design/softScroll';
import { Appear } from '../design/Appear';
import { styles as ui } from '../components/help/ui';
import { reduceMotion } from '../design/motionPrefs';
import { slide } from '../design/slide';
import { motion, space } from '../design/tokens';
import { useLatest } from '../hooks/useLatest';
import { useNotifications } from '../hooks/useNotifications';
import { Controls } from './Controls';
import { holding } from './HoldPopup';
import { controlCenter } from './native';
import { Now } from './Now';
import { along, isAcross, Row, turning } from './row';
import { onCard } from './SwipeAway';
import { storedOptions } from '../settings/stored';

export type PanelKind = 'notifications' | 'controls';

/** A clearly upward drag, which closes a centre when it begins low on the screen. */
export const isUp = (dx: number, dy: number) => dy < -12 && -dy > Math.abs(dx) * 1.5;

/** The lowest fifth of the screen: a drag up from there puts the centre away. */
const isLow = (y: number, height: number) => y > height * 0.8;
/** Whether a drag began there. */
export const beganLow = (g: { moveY: number; dy: number }, height: number) => isLow(g.moveY - g.dy, height);

/** Where the list is: its scroll offset, how tall the window on it is, and how tall it is. */
export type ListPlace = { offset: number; view: number; content: number };
export const atEnd = (at: ListPlace) => at.offset + at.view >= at.content - 4;

/** The list's place, kept outside rendering: it changes with every scroll and draws nothing. */
class ListState implements ListPlace {
  offset = 0;
  view = 0;
  content = 0;
  private low = false;
  private fromEnd = false;
  measured(view: number) {
    this.view = view;
  }
  grew(content: number) {
    this.content = content;
  }
  scrolled(offset: number) {
    this.offset = offset;
  }
  touched(y: number) {
    this.low = isLow(y, Dimensions.get('window').height);
  }
  beganDrag() {
    this.fromEnd = this.low && atEnd(this);
  }
  /** A drag of a long list that began low, at its end, and ended there: it was pulled up with nothing more to show. */
  pulledPast(offset: number) {
    this.offset = offset;
    return this.fromEnd && atEnd(this);
  }
}

/** The tint is gone when the page has been pushed up this far, in screen heights. */
const TINT_FAR = 0.7;
/** How long that takes when the page goes by itself, and how long its way back is, in ms. */
const LEAVES_MS = 244;
const BACK_MS = 300;

/** A centre closes once, whatever asked for it. */
class Once {
  private done = false;
  first() {
    const first = !this.done;
    this.done = true;
    return first;
  }
}

const KINDS = ['notifications', 'controls'] as const;

function Notes({ shown, onOpened }: { shown: boolean; onOpened: () => void }) {
  return <Now items={useNotifications(true)} shown={shown} onOpened={onOpened} />;
}

/** One centre, whole. The row only shifts it: nothing in here is drawn again while it moves. */
const Page = memo(function Page({ kind, row, list, shown, still, bottom, onClose, onPast }: {
  kind: PanelKind;
  row: Row;
  list: ListState;
  shown: boolean;
  /** Made ready out of sight: it is simply there. */
  still: boolean;
  bottom: number;
  onClose: () => void;
  /** A long list was pulled on past its end. */
  onPast: () => void;
}) {
  // A list that fits is not one to scroll: Android would take a slanted swipe for it.
  const [long, setLong] = useState(false);
  const measure = () => setLong(list.content > list.view + 1);
  return (
    <ScrollView
      {...SOFT_SCROLL}
      style={styles.fill}
      contentContainerStyle={[ui.content, styles.tall, { paddingTop: 10, paddingBottom: bottom + (kind === 'controls' ? 12 : 32) }]}
      keyboardShouldPersistTaps="handled"
      scrollEnabled={long}
      scrollEventThrottle={16}
      onLayout={(e) => {
        list.measured(e.nativeEvent.layout.height);
        measure();
      }}
      onContentSizeChange={(_, h) => {
        list.grew(h);
        measure();
      }}
      onScroll={(e) => list.scrolled(e.nativeEvent.contentOffset.y)}
      onTouchStart={(e) => list.touched(e.nativeEvent.pageY)}
      onScrollBeginDrag={() => list.beganDrag()}
      onScrollEndDrag={(e) => list.pulledPast(e.nativeEvent.contentOffset.y) && onPast()}
      showsVerticalScrollIndicator={false}
    >
      <Appear still={still} style={styles.page}>
        {kind === 'controls' ? <Controls cc={controlCenter!} row={row} shown={shown} onClose={onClose} /> : <Notes shown={shown} onOpened={onClose} />}
      </Appear>
    </ScrollView>
  );
});

/**
 * The launcher's own Notification Center and Control Center, pulled down over the home screen. They are the first two
 * pages of one row (see `Row`): a swipe to the left goes from Notification Center to Control Center and on to its
 * further shortcuts, a swipe to the right goes back the same way. No other swipe turns anything. On Notification Center,
 * where a swipe to the right leads nowhere, it clears the notification it began on.
 * `blurred`: the phone is blurring what is behind the window, so they are frosted clear glass. Where it isn't, the
 * background is hidden.
 */
export function Panel({ kind: opened, onClose: closed, blurred }: { kind: PanelKind; onClose: () => void; blurred?: boolean }) {
  const onClose = useLatest(closed);
  // Read as the panel opens: it may be over another app, outside the launcher's own settings.
  const [options] = useState(storedOptions);
  // With one of the two switched off, there is nothing to swipe across to.
  const both = options.notificationCenter && options.controlCenter;
  const [row] = useState(() => new Row(opened === 'controls' ? 1 : 0, both));
  const kind: PanelKind = useSyncExternalStore(row.subscribe, row.resting) === 0 ? 'notifications' : 'controls';
  const [lists] = useState(() => ({ notifications: new ListState(), controls: new ListState() }));
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  useEffect(() => row.across(width), [row, width]);
  useEffect(() => {
    row.begin();
    return () => row.leave();
  }, [row]);

  // The other centre is made ready as soon as this one has come in, so that a swipe to it moves at once.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!both) return;
    const soon = setTimeout(() => startTransition(() => setReady(true)), motion.enter);
    return () => clearTimeout(soon);
  }, [both]);

  // How dark the page is behind. The status bar lies over it in a window of its own, and goes along with it.
  const dark = (blurred ? 0.65 : 0.97) * (1 - options.panelClear);
  const [anim] = useState(() => new Animated.Value(0));
  useEffect(() => {
    LauncherKit?.panelTint?.(dark, reduceMotion() ? 0 : motion.enter);
    return slide(anim, 1);
  }, [anim, dark]);
  // How far it has been pushed up, in dp; pushed far enough, or flicked, it goes on by itself and closes.
  const [lift] = useState(() => new Animated.Value(0));
  const [closing] = useState(() => new Once());
  const leave = useCallback(
    (vy = 0) => {
      if (!closing.first()) return;
      if (reduceMotion()) return onClose();
      const tall = Dimensions.get('window').height;
      LauncherKit?.panelTint?.(0, LEAVES_MS);
      // Closed once it is out of sight, not when the last pixel has come to rest.
      Animated.spring(lift, {
        toValue: -tall, velocity: Math.max(-tall * 8, Math.min(0, vy * 1000)), stiffness: 100, damping: 20, mass: 1, overshootClamping: true,
        restDisplacementThreshold: tall * 0.3, restSpeedThreshold: 1e6, useNativeDriver: true,
      }).start(() => onClose());
    },
    [closing, lift, onClose],
  );

  // Not from the editor or a tool: these have the page to themselves.
  const past = useCallback(() => {
    if (!row.still) leave();
  }, [row, leave]);

  const [swipe] = useState(() => {
    let way: 'across' | 'up' = 'across';
    // Where and when the finger came down. A busy phone tells of a quick flick in a single step, and that one is spent on
    // taking it: how long and how fast it was is then only known from here.
    let down = { x: 0, at: 0 };
    const settle = () => {
      LauncherKit?.panelTint?.(dark, BACK_MS);
      Animated.spring(lift, { toValue: 0, stiffness: 170, damping: 26, mass: 1, useNativeDriver: true }).start();
    };
    return PanResponder.create({
      onStartShouldSetPanResponderCapture: ({ nativeEvent }) => {
        down = { x: nativeEvent.pageX, at: nativeEvent.timestamp };
        onCard.now = false;
        return false;
      },
      onMoveShouldSetPanResponderCapture: (_, g) => {
        if (holding.now || row.still) return false;
        if (isAcross(g.dx, g.dy)) {
          // To the right of the first page there is nothing: there a notification under the finger is swiped off.
          if (onCard.now && row.page === 0 && !turning.now && (g.dx > 0 || row.last === 0)) return false;
          way = 'across';
        }
        // g.y0 is only filled in once the gesture is taken (it is 0 here): where the finger is now, less how far it came.
        else if (isUp(g.dx, g.dy) && beganLow(g, Dimensions.get('window').height) && atEnd(lists[row.page === 0 ? 'notifications' : 'controls'])) way = 'up';
        else return false;
        return true;
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        if (way === 'up') return;
        setReady(true);
        row.take();
      },
      onPanResponderMove: (_, g) => {
        if (way === 'across') return row.follow(g.dx);
        if (reduceMotion()) return;
        const up = Math.min(0, g.dy);
        lift.setValue(up);
        LauncherKit?.panelTint?.(dark * Math.max(0, 1 + up / (Dimensions.get('window').height * TINT_FAR)), 0);
      },
      onPanResponderTerminate: () => {
        if (way === 'across') row.release(0, 0);
        else settle();
      },
      onPanResponderRelease: ({ nativeEvent }, g) => {
        const far = nativeEvent.pageX - down.x;
        if (way === 'across') row.release(g.dx, g.dx === 0 ? far / Math.max(1, nativeEvent.timestamp - down.at) : g.vx, far);
        else if (g.dy < -60 || (g.dy < -16 && g.vy < -0.4)) leave(g.vy);
        else settle();
      },
    });
  });

  const place = useMemo(
    () => ({
      notifications: along(row.at, { from: 0, to: both ? 1 : 0, wide: width, before: true, after: !both }),
      controls: along(row.at, { from: both ? 0 : 1, to: 1, wide: width, start: both ? width : 0, before: !both }),
    }),
    [row, both, width],
  );
  const moves = useMemo(() => {
    const seen = (until: number) => Animated.multiply(anim, lift.interpolate({ inputRange: [-height * until, 0], outputRange: [0, 1], extrapolate: 'clamp' }));
    return {
      // Lies still: only what is on it comes down and goes up.
      tint: { opacity: seen(TINT_FAR) },
      page: { opacity: seen(0.55), transform: [{ translateY: lift }, { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-height * 0.12, 0] }) }] },
    };
  }, [anim, lift, height]);

  if (!controlCenter) return null;
  return (
    <View {...swipe.panHandlers} collapsable={false} style={StyleSheet.absoluteFill}>
      <StatusBar style="light" />
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(10,18,34,${dark.toFixed(2)})` }, moves.tint]}
      />
      <Animated.View style={[StyleSheet.absoluteFill, moves.page]}>
        {/* Clear of the clock and battery: a list scrolled up is cut off there. */}
        <View style={[styles.pages, { marginTop: insets.top }]}>
          {KINDS.filter((page) => page === opened || (both && ready)).map((page) => (
            <Animated.View
              key={page}
              style={[StyleSheet.absoluteFill, { transform: [{ translateX: place[page] }] }]}
              accessibilityElementsHidden={page !== kind}
              importantForAccessibility={page === kind ? 'auto' : 'no-hide-descendants'}
            >
              <Page kind={page} row={row} list={lists[page]} shown={page === kind} still={page !== opened} bottom={insets.bottom} onClose={onClose} onPast={past} />
            </Animated.View>
          ))}
        </View>
      </Animated.View>
    </View>
  );
}

const styles = themed(() => ({
  fill: { flex: 1 },
  pages: { flex: 1, overflow: 'hidden' },
  tall: { flexGrow: 1 },
  page: { flexGrow: 1, gap: space.md },
}));
