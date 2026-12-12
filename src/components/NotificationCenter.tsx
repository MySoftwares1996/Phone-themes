import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { useEffect, useMemo, useRef, useState, type ComponentRef, type RefObject } from 'react';
import {
  Animated,
  Image,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type GestureResponderHandlers,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit, type AppNotification } from '../../modules/launcher-kit';
import { useTopEdge } from '../hooks/useEdgeTrigger';
import type { SheetController } from '../hooks/useHomeSheets';
import { useNotifications } from '../hooks/useNotifications';
import { claimTouch, usePanelSwitch } from '../hooks/usePanelSwitch';
import { Frost } from './Frost';
import { shortTime } from './Clock';
import { useAppIcon } from './InstalledAppIcon';

const TEXT = '#FFFFFF';
const MUTED = 'rgba(255,255,255,0.68)';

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
      onPanResponderGrant: () => claimTouch(),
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
  const icon = useAppIcon(packageName, 'colorful', '#FFFFFF', 0.28);
  return <View style={styles.badge}>{icon ? <Image source={{ uri: icon }} style={styles.badgeImage} /> : null}</View>;
}

function Card({
  item,
  now,
  onPress,
  onDismiss,
  onAction,
}: {
  item: AppNotification;
  now: number;
  onPress: () => void;
  onDismiss: () => void;
  /** Run one of the app's buttons; true when it was sent. */
  onAction: (index: number, reply?: string) => boolean;
}) {
  const { width } = useWindowDimensions();
  const [swipe] = useState(() => new SwipeAway(width));
  useEffect(() => swipe.setOnDismiss(onDismiss), [swipe, onDismiss]);
  const actions = item.actions ?? [];
  const [replying, setReplying] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const replyAction = actions.find((a) => a.index === replying);
  const send = () => {
    const text = draft.trim();
    if (!text || replying == null) return;
    if (onAction(replying, text)) {
      setDraft('');
      setReplying(null);
    }
  };

  return (
    <Animated.View style={{ transform: [{ translateX: swipe.x }] }} {...(item.clearable && replying == null ? swipe.handlers : undefined)}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${item.appLabel}: ${item.title}. ${item.text}`}
        onPress={onPress}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <Frost radius={28} style={styles.card}>
          <AppBadge packageName={item.packageName} />
          <View style={styles.cardBody}>
            <View style={styles.cardTop}>
              <Text numberOfLines={1} style={styles.title}>
                {item.title || item.appLabel}
              </Text>
              <Text style={styles.when}>{ago(item.postTime, now)}</Text>
            </View>
            {!!item.text && (
              <Text numberOfLines={3} style={styles.text}>
                {item.text}
              </Text>
            )}
          </View>
        </Frost>
      </Pressable>
      {actions.length > 0 && (
        <View style={styles.actions}>
          {actions.map((a) => (
            <Pressable
              key={a.index}
              accessibilityRole="button"
              accessibilityLabel={`${a.title}, ${item.appLabel}`}
              onPress={() => (a.reply ? setReplying(replying === a.index ? null : a.index) : onAction(a.index))}
              style={({ pressed }) => [styles.chip, replying === a.index && styles.chipOn, pressed && styles.pressed]}
            >
              {a.reply && <Ionicons name="arrow-undo" size={14} color={replying === a.index ? '#0B1B2B' : TEXT} />}
              <Text numberOfLines={1} style={[styles.chipText, replying === a.index && styles.chipTextOn]}>
                {a.title}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {replyAction && (
        <Frost radius={22} style={styles.replyBox}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            autoFocus
            multiline
            placeholder={replyAction.hint || 'Reply'}
            placeholderTextColor="rgba(255,255,255,0.5)"
            style={styles.replyInput}
            accessibilityLabel={`Reply to ${item.title || item.appLabel}`}
            returnKeyType="send"
            blurOnSubmit
            onSubmitEditing={send}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send reply"
            disabled={!draft.trim()}
            onPress={send}
            style={[styles.sendButton, !draft.trim() && styles.sendOff]}
          >
            <Ionicons name="arrow-up" size={18} color="#0B1B2B" />
          </Pressable>
        </Frost>
      )}
    </Animated.View>
  );
}

/**
 * iOS 26-style notification centre: pulled down from the top-left of the home
 * screen (or of any app). The phone's notifications on clear glass cards,
 * one card each, newest first. Tap to open, swipe sideways to dismiss.
 */
export function NotificationCenter({
  controller,
  open,
  onClose,
  onSwitch,
  blurTarget,
}: {
  controller: SheetController;
  open: boolean;
  onClose: () => void;
  /** Swipe left: go to the control centre. */
  onSwitch?: () => void;
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const panelSwitch = usePanelSwitch('left', onSwitch);
  const notifications = useNotifications(open);
  const now = useNow(open);
  const topEdge = useTopEdge(open);
  const [confirmClear, setConfirmClear] = useState(false);

  // A swipe up closes the centre unless the list is in the way: it may scroll
  // further (a long list not yet at its end). Decided when each touch starts,
  // so a scroll that reaches the end never turns into a close halfway through.
  const scroll = useRef({ y: 0, content: 0, layout: 0 });
  const atEnd = useRef(true);
  const measure = () => {
    const m = scroll.current;
    atEnd.current = m.content - m.layout - m.y <= 4;
  };

  const { today, earlier } = useMemo(() => {
    const start = new Date(now).setHours(0, 0, 0, 0);
    const newestFirst = [...notifications.items].sort((x, y) => y.postTime - x.postTime);
    return {
      today: newestFirst.filter((n) => n.postTime >= start),
      earlier: newestFirst.filter((n) => n.postTime < start),
    };
  }, [notifications.items, now]);

  const progress = controller.translateY.interpolate({
    inputRange: [-height, 0],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  // The header settles first, then each card a little after the one above it.
  const settle = (i: number) => {
    const from = 0.1 + Math.min(i, 6) * 0.07;
    const to = Math.min(1, from + 0.55);
    return {
      opacity: progress.interpolate({ inputRange: [from, to], outputRange: [0, 1], extrapolate: 'clamp' }),
      transform: [
        { translateY: progress.interpolate({ inputRange: [from, to], outputRange: [-34, 0], extrapolate: 'clamp' }) },
        { scale: progress.interpolate({ inputRange: [from, to], outputRange: [0.95, 1], extrapolate: 'clamp' }) },
      ],
    };
  };
  const headerStyle = settle(0);

  const open_ = (n: AppNotification) => {
    notifications.open(n.key);
    onClose();
  };

  // Every notification is its own card, newest first (no stacks).
  const renderCards = (items: AppNotification[], offset = 0) =>
    items.map((n, i) => (
      <Animated.View key={n.key} style={settle(i + 1 + offset)}>
        <Card
          item={n}
          now={now.getTime()}
          onPress={() => open_(n)}
          onDismiss={() => notifications.dismiss(n.key)}
          onAction={(index, reply) => notifications.act(n.key, index, reply)}
        />
      </Animated.View>
    ));

  const time = shortTime(now);
  const date = now.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
  const empty = notifications.access && notifications.items.length === 0;

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents={open ? 'auto' : 'none'}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      // Swipe up anywhere to close (the list's own touches are the exception, below).
      onTouchStartCapture={(e) => {
        controller.setAtScrollStart(true);
        panelSwitch.onTouchStartCapture(e);
      }}
      onTouchEndCapture={panelSwitch.onTouchEndCapture}
      {...controller.sheetHandlers}
    >
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: progress }]}>
        {blurTarget ? (
          <>
            <BlurView
              blurTarget={blurTarget}
              blurMethod="dimezisBlurViewSdk31Plus"
              intensity={100}
              tint="dark"
              style={StyleSheet.absoluteFill}
            />
            <View style={[StyleSheet.absoluteFill, styles.dim]} />
          </>
        ) : (
          <View style={[StyleSheet.absoluteFill, styles.dimOverApp]} />
        )}
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close notification centre" />
      </Animated.View>

      <Animated.View
        style={[styles.fill, { opacity: progress.interpolate({ inputRange: [0, 0.12], outputRange: [0, 1], extrapolate: 'clamp' }) }]}
        pointerEvents="box-none"
      >
        {/* Swipe up on the clock (or the handle) to close. */}
        <Animated.View style={[styles.header, { paddingTop: insets.top + 28 }, headerStyle]}>
          <View>
            <Text style={styles.date}>{date}</Text>
            <Text style={styles.time}>{time}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Notification settings"
            onPress={notifications.requestAccess}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Frost radius={26} style={styles.bell}>
              <Ionicons name="notifications" size={24} color={TEXT} />
            </Frost>
          </Pressable>
        </Animated.View>

        <ScrollView
          style={styles.fill}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 64 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={16}
          onTouchStart={() => controller.setAtScrollStart(atEnd.current)}
          onScroll={(e) => {
            scroll.current.y = e.nativeEvent.contentOffset.y;
            measure();
          }}
          onContentSizeChange={(_, h) => {
            scroll.current.content = h;
            measure();
          }}
          onLayout={(e) => {
            scroll.current.layout = e.nativeEvent.layout.height;
            measure();
          }}
        >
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
                  <Frost radius={15} style={styles.clearPill}>
                    <Text style={styles.clearText}>Clear all</Text>
                  </Frost>
                </Pressable>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear notifications"
                  onPress={() => setConfirmClear(true)}
                  hitSlop={8}
                >
                  <Frost radius={15} style={styles.clearCircle}>
                    <Ionicons name="close" size={16} color={TEXT} />
                  </Frost>
                </Pressable>
              ))}
          </View>

          {notifications.access === null && (
            <Text style={styles.note}>The notification centre works in the Android build of the launcher.</Text>
          )}
          {notifications.access === false && (
            <Frost radius={28} style={styles.setup}>
              <Ionicons name="notifications" size={26} color={TEXT} />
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
            </Frost>
          )}
          {empty && <Text style={styles.empty}>No notifications</Text>}

          {renderCards(today)}
          {earlier.length > 0 && <Text style={styles.subheading}>Earlier</Text>}
          {renderCards(earlier, today.length)}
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
          {/* The rest of the screen: tap it to close. */}
          <Pressable style={styles.closeArea} onPress={onClose} accessibilityLabel="Close notification centre" />
        </ScrollView>
      </Animated.View>

      {/* Swipe up anywhere to close. */}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  dim: { backgroundColor: 'rgba(8,12,20,0.66)' },
  dimOverApp: { backgroundColor: 'rgba(8,12,20,0.55)' },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingBottom: 14,
  },
  date: { color: TEXT, fontSize: 16, fontWeight: '600' },
  time: { color: TEXT, fontSize: 52, fontWeight: '700', letterSpacing: -1, lineHeight: 60 },
  bell: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  list: { paddingHorizontal: 16, paddingBottom: 24, gap: 10, flexGrow: 1 },
  closeArea: { flexGrow: 1, minHeight: 72 },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    marginBottom: 2,
  },
  heading: { color: TEXT, fontSize: 24, fontWeight: '700' },
  subheading: {
    color: MUTED,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    paddingHorizontal: 6,
    marginTop: 8,
  },
  clearCircle: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  clearPill: { height: 30, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  clearText: { color: TEXT, fontSize: 13, fontWeight: '600' },
  card: { flexDirection: 'row', gap: 14, padding: 14, paddingHorizontal: 16, alignItems: 'flex-start' },
  cardBody: { flex: 1, minWidth: 0 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  app: { flex: 1, color: MUTED, fontSize: 12, fontWeight: '600' },
  when: { color: MUTED, fontSize: 12 },
  title: { flex: 1, color: TEXT, fontSize: 16, fontWeight: '700' },
  text: { color: 'rgba(255,255,255,0.9)', fontSize: 15, marginTop: 2, lineHeight: 20 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8, paddingHorizontal: 6 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.18)',
    maxWidth: '100%',
  },
  chipOn: { backgroundColor: 'rgba(255,255,255,0.92)' },
  chipText: { color: TEXT, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  chipTextOn: { color: '#0B1B2B' },
  replyBox: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 8, padding: 6, paddingLeft: 14 },
  replyInput: { flex: 1, color: TEXT, fontSize: 15, maxHeight: 96, paddingVertical: 8 },
  sendButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendOff: { opacity: 0.4 },
  badge: { width: 40, height: 40, borderRadius: 11, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.12)' },
  badgeImage: { width: 40, height: 40 },
  pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
  setup: { padding: 18, gap: 8, alignItems: 'flex-start' },
  setupTitle: { color: TEXT, fontSize: 17, fontWeight: '700' },
  setupBody: { color: MUTED, fontSize: 14, lineHeight: 19 },
  setupButton: {
    marginTop: 6,
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 18,
    height: 36,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  setupButtonText: { color: '#0B1B2B', fontSize: 14, fontWeight: '700' },
  empty: { color: MUTED, fontSize: 15, textAlign: 'center', marginTop: 40 },
  note: { color: MUTED, fontSize: 13, textAlign: 'center' },
  systemLink: { color: MUTED, fontSize: 13, textAlign: 'center', paddingVertical: 18 },
});
