import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit, type AppNotification } from '../../modules/launcher-kit';
import { reduceMotion } from '../design/motionPrefs';
import { atPace, paced } from '../design/pace';
import { RESTS_PART, soft } from '../design/soft';
import { SOFT_SCROLL } from '../design/softScroll';
import { Text } from '../design/systemFont';
import { useNotifications } from '../hooks/useNotifications';
import { AppBadge } from './AppBadge';
import { ago } from './logic';
import { useMutedApps } from './muted';
import { loadNc } from './NcLook';
import { byApp } from './Now';
import { Soft } from './Soft';
import { useStepBack } from './useStepBack';

const LEAVES_MS = 220;
/** The app that was chosen is in front by then. */
const NOTHING_CAME_MS = 900;
/** Where the icons are in the bar, from the left edge: the window grows out of them. */
const ICONS_AT = 78;

/** The same order as the icons in the bar: the app with the newest one first, and all of an app together. */
export const inOrder = (items: AppNotification[]) => byApp([...items].sort((a, b) => b.postTime - a.postTime)).flat();

/** Rows come one after another, the first few only: the others are out of sight. */
const waits = (i: number) => paced(40 + Math.min(i, 7) * 38);

function Line({ n, i, now, hidden, onPress }: { n: AppNotification; i: number; now: number; hidden: boolean; onPress: () => void }) {
  const [come] = useState(() => new Animated.Value(reduceMotion() ? 1 : 0));
  useEffect(() => {
    if (!reduceMotion()) Animated.spring(come, { ...soft(13), ...RESTS_PART, toValue: 1, delay: waits(i) }).start();
    // Only as it comes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [come]);
  const [look] = useState(() => ({ opacity: come, transform: [{ translateY: come.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }));
  const name = n.appName ?? n.packageName;
  const title = hidden ? name : n.title || name;
  return (
    <Animated.View style={look}>
      <Soft accessibilityRole="button" accessibilityLabel={`${title}. ${hidden ? '' : n.text}`} onPress={onPress} style={styles.line}>
        <AppBadge packageName={n.packageName} sign={n.icon} size={42} />
        <View style={styles.words}>
          <View style={styles.first}>
            <Text numberOfLines={1} style={styles.title}>{title}</Text>
            <Text style={styles.time}>{ago(n.postTime, now)}</Text>
          </View>
          {!!n.text && !hidden && <Text numberOfLines={2} style={styles.text}>{n.text.replace(/\s*\n\s*/g, ' ')}</Text>}
        </View>
      </Soft>
    </Animated.View>
  );
}

/**
 * Opened with a tap on the apps' icons in the status bar: a small window that grows out of them, with what those apps
 * have to say. A tap on one opens it; beside the window, or Back, closes it.
 */
export function IconsPopup({ onClose }: { onClose: () => void }) {
  const all = useNotifications(true);
  const muted = useMutedApps();
  const [hidden] = useState(() => loadNc().hidden);
  const [now] = useState(() => Date.now());
  const items = useMemo(() => inOrder(all.filter((n) => !muted.some((m) => m.packageName === n.packageName))), [all, muted]);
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
  useStepBack(true, leave);

  const open = (n: AppNotification) => {
    if (!LauncherKit?.openNotification?.(n.key)) return;
    // It comes over this window, which the phone then closes. Where nothing came after all, it goes by itself.
    clearTimeout(late.current);
    late.current = setTimeout(() => AppState.currentState === 'active' && leave(), NOTHING_CAME_MS);
  };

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
          <Soft accessibilityRole="button" hitSlop={8} onPress={() => LauncherKit?.openPanelWindow('notifications')} style={styles.all}>
            <Text style={styles.allText}>See all</Text>
          </Soft>
        </View>
        <ScrollView {...SOFT_SCROLL} style={styles.scroll} contentContainerStyle={styles.list}>
          {items.map((n, i) => (
            <Line key={n.key} n={n} i={i} now={now} hidden={hidden.includes(n.packageName)} onPress={() => open(n)} />
          ))}
          {items.length === 0 && <Text style={styles.none}>Nothing new</Text>}
        </ScrollView>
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
  scroll: { flexGrow: 0 },
  list: { paddingHorizontal: 8, paddingTop: 6, paddingBottom: 12, gap: 2 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 24 },
  words: { flex: 1, minWidth: 0 },
  first: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  title: { flex: 1, color: '#FFFFFF', fontSize: 15, lineHeight: 20, fontWeight: '600' },
  time: { color: 'rgba(255,255,255,0.66)', fontSize: 12 },
  text: { color: 'rgba(255,255,255,0.84)', fontSize: 14, lineHeight: 19 },
  none: { color: 'rgba(255,255,255,0.84)', fontSize: 15, textAlign: 'center', paddingVertical: 24 },
});
