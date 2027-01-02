import { themed } from '../pixel/md';
import { memo, startTransition, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentRef } from 'react';
import { Animated, AppState, Dimensions, PanResponder, type ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit } from '../../modules/launcher-kit';
import { BarWords } from '../design/BarWords';
import { PageScroll } from '../design/PageScroll';
import { styles as ui } from '../components/help/ui';
import { sliding } from '../components/Slider';
import { lasting, reduceMotion } from '../design/motionPrefs';
import { paced } from '../design/pace';
import { slide } from '../design/slide';
import { RESTS_PART, soft } from '../design/soft';
import { motion, space } from '../design/tokens';
import { useLatest } from '../hooks/useLatest';
import { useNotifications } from '../hooks/useNotifications';
import { useBatterySaver } from '../hooks/powerSave';
import { Arrival, AsPictures } from './Arrives';
import { Controls } from './Controls';
import { holding } from './HoldPopup';
import { ACROSS, COLUMN } from './lying';
import { controlCenter } from './native';
import { Now } from './Now';
import { along, isAcross, Row, turning } from './row';
import { onCard } from './SwipeAway';
import { steps, useStepBack } from './useStepBack';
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
  private wants: { offset: number; since: number } | undefined;
  private scroll: (offset: number) => void = () => {};
  scrolledBy(scroll: (offset: number) => void) {
    this.scroll = scroll;
  }
  /** Scrolled there softly, as soon as the list is long enough for that. */
  to(offset: number) {
    const long = offset === 0 || this.content >= offset + this.view;
    this.wants = long ? undefined : { offset, since: Date.now() };
    if (long) this.scroll(offset);
  }
  measured(view: number) {
    this.view = view;
  }
  grew(content: number) {
    this.content = content;
    if (this.wants && Date.now() - this.wants.since < 1500 && content >= this.wants.offset + this.view) this.to(this.wants.offset);
  }
  scrolled(offset: number) {
    this.offset = offset;
  }
  touched(y: number) {
    this.wants = undefined;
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
/** How firmly the page is drawn to its place as it comes, off the screen as it goes, and back where it was. */
const COMES = 11;
const GOES = 9;
const RETURNS = 12;
/** From how far above its place it comes, in dp; what is on it unfolds from further up (Arrives). */
const FROM = 22;
/** By then it has come, in ms; and so much later the other centre is made ready. */
const COMES_MS = Math.round(8800 / COMES);
const READY_MS = 150;
/** How long the tint takes to go when the page goes by itself (the status bar does the same), and its way back, in ms. */
const LEAVES_MS = Math.round(2440 / GOES);
const BACK_MS = 300;
/** So fast it gets darker where the blur stops while it is open, in ms. */
const BARE_MS = 120;
/** An app that was opened is in front by then. */
const NOTHING_CAME_MS = 900;
/** How far up a swipe back from the side of the screen takes the page while the finger is down, in screen heights. */
const BACK_FAR = 0.12;
/** The page a swipe leaves behind sinks a little and fades, the one it brings rises: how small and how faint. */
const SINKS = 0.92;
const FAINT = 0.25;

/** A centre closes once, whatever asked for it. */
class Once {
  done = false;
  first() {
    const first = !this.done;
    this.done = true;
    return first;
  }
}

/** How dark the status bar is over the page: kept outside rendering, as the gestures read it. */
class Tint {
  constructor(private at: number) {}
  part(of: number) {
    return this.at * of;
  }
  /** False where it is that dark already. */
  turns(to: number) {
    const other = this.at !== to;
    this.at = to;
    return other;
  }
}

const KINDS = ['notifications', 'controls'] as const;

function Notes({ shown, onOpened, list }: { shown: boolean; onOpened: () => void; list: ListState }) {
  return <Now items={useNotifications(true)} shown={shown} onOpened={onOpened} list={list} />;
}

/** One centre, whole. The row only shifts it: nothing in here is drawn again while it moves. */
const Page = memo(function Page({ kind, row, list, shown, bottom, side, onClose, onOpened, onPast }: {
  kind: PanelKind;
  row: Row;
  list: ListState;
  shown: boolean;
  bottom: number;
  /** What a camera hole takes at the side, on a screen that lies on its side: kept free on both, so that all stays in the middle. */
  side: number;
  onClose: () => void;
  /** An app was opened from it. */
  onOpened: () => void;
  /** A long list was pulled on past its end. */
  onPast: () => void;
}) {
  // A list that fits is not one to scroll: Android would take a slanted swipe for it.
  const [long, setLong] = useState(false);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => list.scrolledBy((y) => scroller.current?.scrollTo({ y, animated: !reduceMotion() })), [list]);
  const measure = () => setLong(list.content > list.view + 1);
  const { width, height } = useWindowDimensions();
  return (
    <PageScroll
      ref={scroller}
      style={styles.fill}
      contentContainerStyle={[ui.content, styles.tall, { paddingTop: 10, paddingBottom: bottom + (kind === 'controls' ? 12 : 32), paddingHorizontal: Math.max(space.lg, side) }]}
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
      <View style={[styles.page, { maxWidth: kind === 'controls' && width > height ? ACROSS : COLUMN }]}>
        {kind === 'controls' ? <Controls cc={controlCenter!} row={row} shown={shown} onClose={onClose} onOpened={onOpened} /> : <Notes shown={shown} onOpened={onOpened} list={list} />}
      </View>
    </PageScroll>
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
export function Panel({ kind: opened, onClose: closed, blurred, ground }: { kind: PanelKind; onClose: () => void; blurred?: boolean; ground?: boolean }) {
  const onClose = useLatest(closed);
  // Read as the panel opens: it may be over another app, outside the launcher's own settings.
  const [options] = useState(storedOptions);
  // With one of the two switched off, there is nothing to swipe across to.
  const both = options.notificationCenter && options.controlCenter;
  const [row] = useState(() => new Row(opened === 'controls' ? 1 : 0, both));
  const kind: PanelKind = useSyncExternalStore(row.subscribe, row.resting) === 0 ? 'notifications' : 'controls';
  const turns = useSyncExternalStore(row.subscribe, row.moving);
  const [lists] = useState(() => ({ notifications: new ListState(), controls: new ListState() }));
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  useEffect(() => row.across(width), [row, width]);
  useEffect(() => {
    row.begin();
    return () => row.leave();
  }, [row]);

  // Until it lies still, each part of it is a picture for the phone (Arrives), and nothing else is made.
  const [coming, setComing] = useState(() => !reduceMotion());
  // The other centre is made ready as soon as this one lies still, so that a swipe to it moves at once.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!both || coming) return;
    const soon = setTimeout(() => startTransition(() => setReady(true)), READY_MS);
    return () => clearTimeout(soon);
  }, [both, coming]);

  // How dark the page is behind. The status bar lies over it in a window of its own, and goes along with it.
  const hides = 0.97 * (1 - options.panelClear);
  const dark = blurred ? 0.56 * (1 - options.panelClear) : hides;
  // Battery saver switched on in here: Android stops the blur that very moment, and the home screen stood sharp behind the
  // buttons (the owner's film of 31 Dec, 6:36 pm). As dark then as a page that never had any, and light again with the blur.
  const saver = useBatterySaver();
  const bare = !!blurred && saver;
  // On top of what is dark already: the window's own (PanelActivity.kt), or the tint in here.
  const more = 1 - (1 - hides) / (1 - (ground ? 0.65 * (1 - options.panelClear) : dark));
  const [bared] = useState(() => new Animated.Value(0));
  const [tint] = useState(() => new Tint(dark));
  const [anim] = useState(() => new Animated.Value(0));
  const [veil] = useState(() => new Animated.Value(0));
  // While the whole page goes it is one picture for the phone, which is all that is moved. As it comes, each part moves by itself.
  const [flat, setFlat] = useState(false);
  useEffect(() => {
    // What is blurred behind it comes by itself, before anything is drawn here; from newer apps on (`ground`) the darkness too.
    if (!ground) LauncherKit?.panelTint?.(dark, lasting(motion.enter));
    slide(veil, 1);
    if (reduceMotion()) anim.setValue(1);
    // With a little of the speed of the finger that pulled it down.
    else Animated.spring(anim, { ...soft(COMES), ...RESTS_PART, toValue: 1, velocity: 3 }).start();
    // Told by the clock: the phone does not say it where it halts what moves, as an app opens.
    const still = setTimeout(() => startTransition(() => setComing(false)), paced(COMES_MS));
    return () => clearTimeout(still);
  }, [anim, veil, dark, ground]);
  // How far it has been pushed up, in dp; pushed far enough, or flicked, it goes on by itself and closes.
  const [lift] = useState(() => new Animated.Value(0));
  const [closing] = useState(() => new Once());
  /** How much of the tint and of the blur behind the page is there. */
  const behind = useCallback(
    (part: number, time: number) => {
      LauncherKit?.panelTint?.(tint.part(part), time);
      LauncherKit?.panelBlur?.(part, time);
    },
    [tint],
  );
  useEffect(() => {
    const now = bare ? hides : dark;
    if (closing.done || !tint.turns(now)) return;
    const time = lasting(BARE_MS);
    LauncherKit?.panelTint?.(now, time);
    Animated.timing(bared, { toValue: bare ? 1 : 0, duration: time, useNativeDriver: true }).start();
  }, [bare, hides, dark, bared, closing, tint]);
  const push = useCallback(
    (up: number) => {
      lift.setValue(up);
      behind(Math.max(0, 1 + up / (Dimensions.get('window').height * TINT_FAR)), 0);
    },
    [lift, behind],
  );
  const settle = useCallback(() => {
    behind(1, paced(BACK_MS));
    Animated.spring(lift, { ...soft(RETURNS), ...RESTS_PART, toValue: 0 }).start(({ finished }) => finished && setFlat(false));
  }, [lift, behind]);
  const leave = useCallback(
    (vy = 0) => {
      if (!closing.first()) return console.log('Centre: asked to go, and it is going already');
      console.log('Centre: goes');
      if (reduceMotion()) return onClose();
      const tall = Dimensions.get('window').height;
      setFlat(true);
      behind(0, paced(LEAVES_MS));
      // Closed once it is out of sight, not when the last pixel has come to rest.
      Animated.spring(lift, {
        ...soft(GOES), toValue: -tall, velocity: Math.max(-tall * 8, Math.min(0, vy * 1000)), overshootClamping: true,
        restDisplacementThreshold: tall * 0.3, restSpeedThreshold: 1e6,
      }).start(() => onClose());
    },
    [closing, lift, onClose, behind],
  );
  /**
   * An app was opened from here. It comes over this page, and the phone closes this one once it is covered: closed at once,
   * it would fall off the screen while the app comes. Where nothing came after all, it goes by itself.
   */
  const late = useRef<ReturnType<typeof setTimeout>>(undefined);
  const covered = useCallback(() => {
    clearTimeout(late.current);
    late.current = setTimeout(() => AppState.currentState === 'active' && leave(), NOTHING_CAME_MS);
  }, [leave]);
  useEffect(() => () => clearTimeout(late.current), []);
  // Back puts it away as softly as a swipe does. What is open in it comes first.
  useStepBack(true, leave, 'the page');
  // Swiped back from the side of the screen, it comes along with the finger already, where Android tells how far that is.
  useEffect(() => {
    if (!LauncherKit?.panelBlur) return;
    const sub = LauncherKit.addListener('onPanelBack', ({ part }) => {
      if (steps.now > 1 || closing.done || reduceMotion()) return;
      if (part < 0) settle();
      else push(-part * BACK_FAR * Dimensions.get('window').height);
    });
    return () => sub.remove();
  }, [closing, push, settle]);

  // Not from the editor or a tool: these have the page to themselves.
  const past = useCallback(() => {
    if (!row.still) leave();
  }, [row, leave]);

  const [swipe] = useState(() => {
    let way: 'across' | 'up' = 'across';
    // Where and when the finger came down. A busy phone tells of a quick flick in a single step, and that one is spent on
    // taking it: how long and how fast it was is then only known from here.
    let down = { x: 0, y: 0, at: 0 };
    const lost = () => {
      if (way === 'across') row.release(0, 0);
      else settle();
    };
    return PanResponder.create({
      onStartShouldSetPanResponderCapture: ({ nativeEvent }) => {
        down = { x: nativeEvent.pageX, y: nativeEvent.pageY, at: nativeEvent.timestamp };
        onCard.now = onCard.goes = false;
        return false;
      },
      onMoveShouldSetPanResponderCapture: (_, g) => {
        // Asked for, the page is told that it has the finger before the one under it says no: it stood as if turning then.
        if (holding.now || onCard.goes || sliding() || row.still) return false;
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
        if (way === 'up') return setFlat(!reduceMotion());
        setReady(true);
        row.take();
      },
      onPanResponderMove: (_, g) => {
        if (way === 'across') return row.follow(g.dx);
        if (reduceMotion()) return;
        push(Math.min(0, g.dy));
      },
      onPanResponderTerminate: lost,
      onPanResponderReject: lost,
      onPanResponderRelease: ({ nativeEvent }, g) => {
        const far = nativeEvent.pageX - down.x;
        if (way === 'across') row.release(g.dx, g.dx === 0 ? far / Math.max(1, nativeEvent.timestamp - down.at) : g.vx, far);
        else {
          const high = nativeEvent.pageY - down.y;
          const speed = g.dy === 0 ? high / Math.max(1, nativeEvent.timestamp - down.at) : g.vy;
          if (high < -60 || (high < -16 && speed < -0.4)) leave(speed);
          else settle();
        }
      },
    });
  });

  const place = useMemo(() => {
    const [notes, controls] = [
      along(row.at, { from: 0, to: both ? 1 : 0, wide: width, before: true, after: !both }),
      along(row.at, { from: both ? 0 : 1, to: 1, wide: width, start: both ? width : 0, before: !both }),
    ];
    const near = (first: number, second: number) => row.at.interpolate({ inputRange: [0, 1], outputRange: [first, second], extrapolate: 'clamp' });
    return {
      notifications: { opacity: near(1, both ? FAINT : 1), transform: [{ translateX: notes }, { scale: near(1, both ? SINKS : 1) }] },
      controls: { opacity: near(both ? FAINT : 1, 1), transform: [{ translateX: controls }, { scale: near(both ? SINKS : 1, 1) }] },
    };
  }, [row, both, width]);
  const moves = useMemo(() => {
    const seen = (of: Animated.Value, until: number, there = 1) =>
      Animated.multiply(
        of.interpolate({ inputRange: [0, there], outputRange: [0, 1], extrapolate: 'clamp' }),
        lift.interpolate({ inputRange: [-height * until, 0], outputRange: [0, 1], extrapolate: 'clamp' }),
      );
    return {
      // Lies still: only what is on it comes down and goes up.
      tint: { opacity: seen(veil, TINT_FAR) },
      bare: { opacity: Animated.multiply(bared, seen(veil, TINT_FAR)) },
      page: { opacity: seen(anim, 0.55, 0.3), transform: [{ translateY: lift }, { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-FROM, 0] }) }] },
    };
  }, [anim, veil, bared, lift, height]);

  if (!controlCenter) return null;
  return (
    <View {...swipe.panHandlers} collapsable={false} style={StyleSheet.absoluteFill}>
      <BarWords of="over" />
      {!ground && (
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(38,24,36,${dark.toFixed(2)})` }, moves.tint]}
        />
      )}
      {blurred && (
        <Animated.View testID="bare" pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(10,18,34,${more.toFixed(3)})` }, moves.bare]} />
      )}
      <Animated.View renderToHardwareTextureAndroid={flat} style={[StyleSheet.absoluteFill, moves.page]}>
        {/* Clear of the clock and battery: a list scrolled up is cut off there. */}
        <View style={[styles.pages, { marginTop: insets.top }]}>
          {KINDS.filter((page) => page === opened || (both && ready)).map((page) => (
            <Animated.View
              key={page}
              renderToHardwareTextureAndroid={turns}
              style={[StyleSheet.absoluteFill, place[page]]}
              accessibilityElementsHidden={page !== kind}
              importantForAccessibility={page === kind ? 'auto' : 'no-hide-descendants'}
            >
              <Arrival value={anim}>
                <AsPictures value={coming}>
                  <Page kind={page} row={row} list={lists[page]} shown={page === kind} bottom={insets.bottom} side={Math.max(insets.left, insets.right)} onClose={onClose} onOpened={covered} onPast={past} />
                </AsPictures>
              </Arrival>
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
  page: { flexGrow: 1, gap: space.md, width: '100%', alignSelf: 'center' },
}));
