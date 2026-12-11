import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { useEffect, useMemo, useState, type ComponentRef, type RefObject } from 'react';
import {
  Animated,
  Image,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type GestureResponderHandlers,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit, type AppNotification } from '../../modules/launcher-kit';
import { useTopEdge } from '../hooks/useEdgeTrigger';
import type { SheetController } from '../hooks/useHomeSheets';
import { useNotifications } from '../hooks/useNotifications';
import { Glass } from './Glass';
import { shortTime } from './Clock';
import { useAppIcon } from './InstalledAppIcon';
import { useTheme, useThemedStyles } from '../theme/ThemeContext';
import type { LauncherTheme } from '../theme/themes';


function useNow(active: boolean) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!active) return;
    const first = setTimeout(() => setNow(new Date()), 0);
    const id = setInterval(() => setNow(new Date()), 15000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [active]);
  return now;
}

function ago(time: number, now: number) {
  const min = Math.floor((now - time) / 60000);
  if (min < 1) return 'now';
  if (min < 60) return `${min}m ago`;
  const startOfToday = new Date(now).setHours(0, 0, 0, 0);
  if (time >= startOfToday) return `${Math.floor(min / 60)}h ago`;
  if (time >= startOfToday - 86400000) return 'Yesterday';
  return new Date(time).toLocaleDateString([], { day: 'numeric', month: 'short' });
}

/** Horizontal swipe to dismiss a card; vertical moves are left to the list. */
class SwipeAway {
  readonly x = new Animated.Value(0);
  readonly handlers: GestureResponderHandlers;
  private onDismiss: () => void = () => {};

  constructor(width: number) {
    this.handlers = PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => this.x.setValue(g.dx),
      onPanResponderRelease: (_, g) => {
        if (Math.abs(g.dx) > width * 0.3 || Math.abs(g.vx) > 0.6) {
          const dir = (g.dx || g.vx) > 0 ? 1 : -1;
          Animated.timing(this.x, { toValue: dir * width, duration: 160, useNativeDriver: true }).start(() =>
            this.onDismiss(),
          );
        } else {
          Animated.spring(this.x, { toValue: 0, useNativeDriver: true }).start();
        }
      },
      onPanResponderTerminate: () => Animated.spring(this.x, { toValue: 0, useNativeDriver: true }).start(),
    }).panHandlers;
  }

  setOnDismiss(fn: () => void) {
    this.onDismiss = fn;
  }
}

function AppBadge({ packageName }: { packageName: string }) {
  const styles = useThemedStyles(makeStyles);
  const icon = useAppIcon(packageName, 'colorful', '#FFFFFF', 0.28);
  return <View style={styles.badge}>{icon ? <Image source={{ uri: icon }} style={styles.badgeImage} /> : null}</View>;
}

function Card({
  item,
  now,
  count,
  stacked,
  onPress,
  onDismiss,
}: {
  item: AppNotification;
  now: number;
  /** Notifications in this app's group (shown on a collapsed stack). */
  count: number;
  stacked: boolean;
  onPress: () => void;
  onDismiss: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const { width } = useWindowDimensions();
  const [swipe] = useState(() => new SwipeAway(width));
  useEffect(() => swipe.setOnDismiss(onDismiss), [swipe, onDismiss]);

  return (
    <Animated.View style={{ transform: [{ translateX: swipe.x }] }} {...(item.clearable ? swipe.handlers : undefined)}>
      {stacked && (
        <View pointerEvents="none" style={styles.stackClip}>
          <Glass radius={22} intensity={0.6} style={[styles.stackBack, styles.stackBack2]} />
          <Glass radius={23} intensity={0.8} style={[styles.stackBack, styles.stackBack1]} />
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${item.appLabel}: ${item.title}. ${item.text}`}
        onPress={onPress}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <Glass radius={24} intensity={1.1} style={[styles.card, stacked && styles.cardOnStack]}>
          <AppBadge packageName={item.packageName} />
          <View style={styles.cardBody}>
            <View style={styles.cardTop}>
              <Text numberOfLines={1} style={styles.app}>
                {item.appLabel}
                {count > 1 ? ` · ${count}` : ''}
              </Text>
              <Text style={styles.when}>{ago(item.postTime, now)}</Text>
            </View>
            {!!item.title && (
              <Text numberOfLines={1} style={styles.title}>
                {item.title}
              </Text>
            )}
            {!!item.text && (
              <Text numberOfLines={3} style={styles.text}>
                {item.text}
              </Text>
            )}
          </View>
        </Glass>
      </Pressable>
    </Animated.View>
  );
}

type Group = { packageName: string; items: AppNotification[] };

function groupByApp(items: AppNotification[]): Group[] {
  const groups = new Map<string, Group>();
  for (const n of items) {
    const g = groups.get(n.packageName) ?? { packageName: n.packageName, items: [] };
    g.items.push(n);
    groups.set(n.packageName, g);
  }
  return [...groups.values()];
}

/**
 * iOS 26-style notification centre: pulled down from the top-left of the home
 * screen (or of any app). The phone's notifications on clear glass cards,
 * stacked per app. Tap to open, swipe sideways to dismiss.
 */
export function NotificationCenter({
  controller,
  open,
  onClose,
  blurTarget,
}: {
  controller: SheetController;
  open: boolean;
  onClose: () => void;
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
}) {
  const styles = useThemedStyles(makeStyles);
  const theme = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const notifications = useNotifications(open);
  const now = useNow(open);
  const topEdge = useTopEdge(open);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [confirmClear, setConfirmClear] = useState(false);

  const { today, earlier } = useMemo(() => {
    const start = new Date(now).setHours(0, 0, 0, 0);
    return {
      today: groupByApp(notifications.items.filter((n) => n.postTime >= start)),
      earlier: groupByApp(notifications.items.filter((n) => n.postTime < start)),
    };
  }, [notifications.items, now]);

  const progress = controller.translateY.interpolate({
    inputRange: [-height, 0],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const contentStyle = {
    opacity: progress.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 0.6, 1] }),
    transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-height * 0.3, 0] }) }],
  };

  const toggle = (pkg: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(pkg)) next.delete(pkg);
      else next.add(pkg);
      return next;
    });

  const open_ = (n: AppNotification) => {
    notifications.open(n.key);
    onClose();
  };

  const renderGroups = (groups: Group[]) =>
    groups.map((g) => {
      const isOpen = expanded.has(g.packageName) || g.items.length === 1;
      if (!isOpen) {
        const top = g.items[0];
        return (
          <View key={g.packageName} style={styles.stack}>
            <Card
              item={top}
              now={now.getTime()}
              count={g.items.length}
              stacked
              onPress={() => toggle(g.packageName)}
              onDismiss={() => g.items.forEach((n) => n.clearable && notifications.dismiss(n.key))}
            />
          </View>
        );
      }
      return (
        <View key={g.packageName} style={styles.group}>
          {g.items.length > 1 && (
            <Pressable onPress={() => toggle(g.packageName)} style={styles.groupHeader} hitSlop={8}>
              <Text style={styles.groupTitle}>{g.items[0].appLabel}</Text>
              <Glass radius={14} style={styles.lessPill}>
                <Text style={styles.lessText}>Show less</Text>
              </Glass>
            </Pressable>
          )}
          {g.items.map((n) => (
            <Card
              key={n.key}
              item={n}
              now={now.getTime()}
              count={1}
              stacked={false}
              onPress={() => open_(n)}
              onDismiss={() => notifications.dismiss(n.key)}
            />
          ))}
        </View>
      );
    });

  const time = shortTime(now);
  const date = now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
  const empty = notifications.access && notifications.items.length === 0;

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents={open ? 'auto' : 'none'}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
    >
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: progress }]}>
        {blurTarget ? (
          <>
            <BlurView
              blurTarget={blurTarget}
              blurMethod="dimezisBlurViewSdk31Plus"
              intensity={90}
              tint={theme.blurTint}
              style={StyleSheet.absoluteFill}
            />
            <View style={[StyleSheet.absoluteFill, styles.dim]} />
          </>
        ) : (
          <View style={[StyleSheet.absoluteFill, styles.dimOverApp]} />
        )}
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close notification centre" />
      </Animated.View>

      <Animated.View style={[styles.fill, contentStyle]} pointerEvents="box-none">
        {/* Swipe up on the clock (or the handle) to close. */}
        <View {...controller.sheetHandlers} style={[styles.header, { paddingTop: insets.top + 24 }]}>
          <Text style={styles.date}>{date}</Text>
          <Text style={styles.time}>{time}</Text>
        </View>

        <ScrollView style={styles.fill} contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          <View style={styles.sectionRow}>
            <Text style={styles.heading}>Notifications</Text>
            {notifications.items.some((n) => n.clearable) &&
              (confirmClear ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    notifications.dismissAll();
                    setConfirmClear(false);
                  }}
                >
                  <Glass radius={15} style={styles.clearPill}>
                    <Text style={styles.clearText}>Clear all</Text>
                  </Glass>
                </Pressable>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear notifications"
                  onPress={() => setConfirmClear(true)}
                  hitSlop={8}
                >
                  <Glass radius={15} style={styles.clearCircle}>
                    <Ionicons name="close" size={16} color={c.text} />
                  </Glass>
                </Pressable>
              ))}
          </View>

          {notifications.access === null && (
            <Text style={styles.note}>The notification centre works in the Android build of the launcher.</Text>
          )}
          {notifications.access === false && (
            <Glass radius={24} intensity={1.1} style={styles.setup}>
              <Ionicons name="notifications" size={26} color={c.text} />
              <Text style={styles.setupTitle}>See your notifications here</Text>
              <Text style={styles.setupBody}>
                Turn on &quot;Notification access&quot; for Phone Themes Launcher. It also lets the music widget show
                what&apos;s playing.
              </Text>
              <Pressable accessibilityRole="button" onPress={notifications.requestAccess}>
                <View style={styles.setupButton}>
                  <Text style={styles.setupButtonText}>Allow access</Text>
                </View>
              </Pressable>
            </Glass>
          )}
          {empty && <Text style={styles.empty}>No notifications</Text>}

          {renderGroups(today)}
          {earlier.length > 0 && <Text style={styles.subheading}>Earlier</Text>}
          {renderGroups(earlier)}
          {topEdge && (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                onClose();
                LauncherKit?.expandSystemShade(false);
              }}
            >
              <Text style={styles.systemLink}>Open Android’s notification panel</Text>
            </Pressable>
          )}
        </ScrollView>

        {/* Swipe up here to close. No drawn bar: Android shows its own gesture bar. */}
        <View
          {...controller.sheetHandlers}
          style={[styles.handleArea, { height: insets.bottom + 56 }]}
          accessibilityLabel="Swipe up to close"
        />
      </Animated.View>
    </View>
  );
}

const makeStyles = ({ colors: c, style }: LauncherTheme) =>
  StyleSheet.create({
  fill: { flex: 1 },
  dim: { backgroundColor: style === 'soft' ? c.scrim : 'rgba(0,0,0,0.3)' },
  dimOverApp: { backgroundColor: style === 'soft' ? c.scrimOverApp : 'rgba(0,0,0,0.42)' },
  header: { alignItems: 'center', paddingBottom: 12 },
  date: { color: c.text, fontSize: 16, fontWeight: '600' },
  time: { color: c.text, fontSize: 68, fontWeight: '600', letterSpacing: -2, lineHeight: 76 },
  list: { paddingHorizontal: 14, paddingBottom: 24, gap: 8 },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    marginBottom: 2,
  },
  heading: { color: c.text, fontSize: 20, fontWeight: '700' },
  subheading: {
    color: c.textMuted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    paddingHorizontal: 6,
    marginTop: 8,
  },
  clearCircle: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  clearPill: { height: 30, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  clearText: { color: c.text, fontSize: 13, fontWeight: '600' },
  stack: { paddingBottom: 18 },
  // Cards tucked behind the top one, peeking out below it (like iOS).
  // Only the strip below the top card is drawn, so the plates never show through it.
  stackClip: { position: 'absolute', left: 0, right: 0, top: '100%', height: 18, overflow: 'hidden' },
  stackBack: { position: 'absolute', height: 60 },
  stackBack1: {
    left: 10,
    right: 10,
    bottom: 9,
    backgroundColor: style === 'soft' ? c.surface : 'rgba(52,56,72,0.7)',
    borderRadius: 23,
  },
  stackBack2: {
    left: 22,
    right: 22,
    bottom: 0,
    backgroundColor: style === 'soft' ? c.surface : 'rgba(52,56,72,0.45)',
    borderRadius: 22,
  },
  cardOnStack: style === 'soft' ? {} : { backgroundColor: 'rgba(46,50,66,0.92)' },
  group: { gap: 8 },
  groupHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6 },
  groupTitle: { color: c.text, fontSize: 17, fontWeight: '700' },
  lessPill: { height: 28, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  lessText: { color: c.text, fontSize: 12.5, fontWeight: '600' },
  card: { flexDirection: 'row', gap: 12, padding: 12, paddingHorizontal: 14, alignItems: 'flex-start' },
  cardBody: { flex: 1, minWidth: 0 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  app: { flex: 1, color: c.textMuted, fontSize: 12, fontWeight: '600' },
  when: { color: c.textMuted, fontSize: 12 },
  title: { color: c.text, fontSize: 15, fontWeight: '600', marginTop: 2 },
  text: { color: style === 'soft' ? c.text : 'rgba(255,255,255,0.88)', fontSize: 14, marginTop: 1, lineHeight: 19 },
  badge: { width: 38, height: 38, borderRadius: 10, overflow: 'hidden', backgroundColor: c.fill },
  badgeImage: { width: 38, height: 38 },
  pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
  setup: { padding: 18, gap: 8, alignItems: 'flex-start' },
  setupTitle: { color: c.text, fontSize: 17, fontWeight: '700' },
  setupBody: { color: c.textMuted, fontSize: 14, lineHeight: 19 },
  setupButton: {
    marginTop: 6,
    backgroundColor: style === 'soft' ? c.accent : 'rgba(255,255,255,0.92)',
    borderRadius: 18,
    height: 36,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  setupButtonText: { color: style === 'soft' ? c.onAccent : '#0B1B2B', fontSize: 14, fontWeight: '700' },
  empty: { color: c.textMuted, fontSize: 15, textAlign: 'center', marginTop: 40 },
  note: { color: c.textMuted, fontSize: 13, textAlign: 'center' },
  handleArea: { alignSelf: 'stretch' },
  systemLink: { color: c.textMuted, fontSize: 13, textAlign: 'center', paddingVertical: 18 },
});
