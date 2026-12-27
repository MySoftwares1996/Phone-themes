import Ionicons from '@expo/vector-icons/Ionicons';
import { themed, useLightScheme } from '../pixel/md';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { Animated, Image, PanResponder, ScrollView, StyleSheet, View, useWindowDimensions, Dimensions, Easing } from 'react-native';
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
import { Controls } from './Controls';
import { History } from './History';
import { controlCenter } from './native';
import { Now } from './Now';
import { onCard } from './SwipeAway';
import { useStepBack } from './useStepBack';
import { LauncherKit } from '../../modules/launcher-kit';
import { readHomeOptions } from '../settings/homeOptions';

// The colours of the pictures the owner chose: dark behind Control Center, light frost behind the Notification Center.
const BACKGROUNDS = {
  controls: require('../../assets/control-background-27.jpg') as number,
  notifications: require('../../assets/notification-background-light.jpg') as number,
};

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


/** The launcher's own Notification Center and Control Center, pulled down over the home screen. */
export function Panel({ kind: opened, onClose }: { kind: PanelKind; onClose: () => void }) {
  // A swipe across moves between the two: right from notifications to controls, left from controls back.
  const [kind, setKind] = useState(opened);
  const [from, setFrom] = useState(opened);
  if (opened !== from) {
    setFrom(opened);
    setKind(opened);
  }
  const [list] = useState(() => new ListState());
  // Up and away, then closed.
  const [lift] = useState(() => new Animated.Value(1));
  const leave = useCallback(() => {
    if (list.leave()) slide(lift, 0, onClose);
  }, [list, lift, onClose]);
  // Sideways, what is on show follows the finger, glides out, and the other centre glides in after it.
  const [across] = useState(() => new Animated.Value(0));
  const [swipe] = useState(() => {
    let up = false;
    const settle = () => {
      if (reduceMotion()) return across.setValue(0);
      Animated.spring(across, { toValue: 0, stiffness: 180, damping: 24, mass: 1, useNativeDriver: true }).start();
    };
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => {
        up = !isAcross(g.dx, g.dy) && isUp(g.dx, g.dy) && atEnd(list);
        // Sideways on a notification is for clearing it.
        return up || (isAcross(g.dx, g.dy) && !onCard.now);
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => {
        if (!up && !reduceMotion()) across.setValue(g.dx * 0.6);
      },
      onPanResponderTerminate: settle,
      onPanResponderRelease: (_, g) => {
        if (!up) {
          // Kept now: React Native empties the gesture's numbers as soon as the finger is up, before the glide ends.
          const { dx } = g;
          const change = () => setKind((now) => swipedTo(now, dx));
          if (Math.abs(dx) <= 40 || reduceMotion()) {
            change();
            settle();
          } else {
            // Out the way the finger went, then the new one comes in from the side it is pulled from.
            const out = Math.sign(dx) * Dimensions.get('window').width * GLIDE;
            Animated.timing(across, { toValue: out, duration: 110, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => {
              change();
              across.setValue(-out);
              settle();
            });
          }
        } else if (g.dy < -60 && list.leave()) slide(lift, 0, onClose);
      },
    });
  });
  // The tabs at the top move the same way as a swipe does.
  const show = (to: PanelKind) => {
    if (to === kind) return;
    if (reduceMotion()) return setKind(to);
    const out = (to === 'controls' ? 1 : -1) * Dimensions.get('window').width * GLIDE;
    Animated.timing(across, { toValue: out, duration: 110, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => {
      setKind(to);
      across.setValue(-out);
      Animated.spring(across, { toValue: 0, stiffness: 180, damping: 24, mass: 1, useNativeDriver: true }).start();
    });
  };
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  // The two backgrounds melt into each other: how much of the Notification Center's is on top.
  const [mix] = useState(() => new Animated.Value(opened === 'notifications' ? 1 : 0));
  useEffect(() => {
    const to = kind === 'notifications' ? 1 : 0;
    if (reduceMotion()) return mix.setValue(to);
    Animated.timing(mix, { toValue: to, duration: 280, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start();
  }, [kind, mix]);
  const [anim] = useState(() => new Animated.Value(0));
  // Notifications: what is there now, or the history.
  const [history, setHistory] = useState(false);
  const leaveHistory = useCallback(() => setHistory(false), []);
  // Only while History is what is on show: a swipe to Control Center leaves it behind.
  useStepBack(history && kind === 'notifications', leaveHistory);
  const items = useNotifications(kind === 'notifications');
  useEffect(() => slide(anim, 1), [anim]);
  const glass = kind === 'controls' || !history;
  // Control Center is always dark glass; the Notification Center is as chosen under Appearance.
  const lightScheme = useLightScheme();
  const dark = kind === 'controls' || !lightScheme;
  // Read as the panel opens: it may be over another app, outside the launcher's own settings.
  const [clear] = useState(() => {
    try {
      return readHomeOptions(JSON.parse(LauncherKit?.getSetting('launcherSettings') || '{}')).panelClear;
    } catch {
      return 0;
    }
  });
  if (!controlCenter) return null;
  return (
    <Animated.View
      {...swipe.panHandlers}
      style={[
        StyleSheet.absoluteFill,
        {
          backgroundColor: !glass ? PAGE : clear ? 'transparent' : dark ? '#141A30' : '#EAE7F8',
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
          <StatusBar style={dark ? 'light' : 'dark'} />
          <Image source={BACKGROUNDS.controls} resizeMode="cover" style={[StyleSheet.absoluteFill, styles.background, { opacity: 1 - clear }]} />
          {lightScheme && <Animated.Image source={BACKGROUNDS.notifications} resizeMode="cover" style={[StyleSheet.absoluteFill, styles.background, { opacity: Animated.multiply(mix, 1 - clear) }]} />}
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
              <Text style={[styles.tabText, { color: kind === to ? '#111111' : dark ? '#FFFFFF' : '#1C1C28' }]}>{name}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <Animated.View
        style={[
          styles.fill,
          {
            opacity: across.interpolate({ inputRange: [-width * GLIDE, 0, width * GLIDE], outputRange: [0.1, 1, 0.1], extrapolate: 'clamp' }),
            transform: [{ translateX: across }],
          },
        ]}
      >
      <ScrollView {...SOFT_SCROLL}
        // Starts under the clock, battery and tabs: a list scrolled up is cut off there instead of running into them.
        style={styles.fill}
        contentContainerStyle={[ui.content, styles.tall, glass && { paddingTop: 10 }, { paddingBottom: insets.bottom + (kind === 'controls' ? 12 : 32) }]}
        keyboardShouldPersistTaps="handled"
        // A long list scrolls itself: pulled up again when it is already at its end, it closes the centre.
        scrollEventThrottle={16}
        onLayout={(e) => list.measured(e.nativeEvent.layout.height)}
        onContentSizeChange={(_, h) => list.grew(h)}
        onScroll={(e) => list.scrolled(e.nativeEvent.contentOffset.y)}
        onScrollBeginDrag={() => list.beganDrag()}
        onScrollEndDrag={(e) => {
          if (list.pulledPast(e.nativeEvent.contentOffset.y)) leave();
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* A new one for History, so that it arrives softly. Between the centres the sideways glide does that: fading in
            from nothing as well looked like a flash. */}
        <Appear key={`${history && kind === 'notifications' ? 'history' : 'main'}-${lightScheme}`} style={styles.page}>
          {kind === 'controls' ? (
            <Controls cc={controlCenter} onClose={onClose} />
          ) : history ? (
            <History cc={controlCenter} />
          ) : (
            <Now items={items} onOpened={onClose} onHistory={() => setHistory(true)} />
          )}
        </Appear>
      </ScrollView>
      </Animated.View>
    </Animated.View>
  );
}

/** How far, as a share of the screen's width, a centre glides out and the next one in. */
const GLIDE = 0.22;

const TABS = [['notifications', 'Notifications'], ['controls', 'Controls']] as const;

const styles = themed(() => ({
  fill: { flex: 1 },
  tabs: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  tab: { paddingHorizontal: space.lg, paddingVertical: 7, borderRadius: 18, backgroundColor: 'rgba(128,128,150,0.24)' },
  tabOn: { backgroundColor: '#FFFFFF' },
  tabText: { fontSize: 13, fontWeight: '600' },
  tall: { flexGrow: 1 },
  page: { flexGrow: 1, gap: space.md },
  header: { alignItems: 'flex-end', gap: space.sm },
  background: { width: '100%', height: '100%' },
  title: { color: INK, fontSize: 30, fontWeight: '800' },
}));
