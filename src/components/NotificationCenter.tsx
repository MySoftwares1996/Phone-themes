import { endOfToday, muteApp, unmuteApp, useMutedApps } from '../notifyMute';
import { isLive } from '../liveAlerts/liveAlerts';
import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { useEffect, useMemo, useRef, useState, type ComponentRef, type RefObject } from 'react';
import {
  Animated,
  Image,
  LayoutAnimation,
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

import { launchIntent } from '../launch';
import { LauncherKit, type AppNotification } from '../../modules/launcher-kit';
import { backdropOpacity, type SheetController } from '../hooks/useHomeSheets';
import { useNotifications } from '../hooks/useNotifications';
import { usePowerSave } from '../hooks/powerSave';
import { claimTouch, usePanelSwitch } from '../hooks/usePanelSwitch';
import { useBattery } from '../widgets/useWidgetData';
import { BatteryIcon } from './BatteryIcon';
import { PixelShadeHeader } from '../pixel/PixelShadeHeader';
import { md, ink, themed } from '../pixel/md';
import { useLightScheme } from '../pixel/scheme';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { Frost } from './Frost';
import { PanelStatusBar } from './PanelStatusBar';
import { shortTime } from './Clock';
import { useAppIcon } from './InstalledAppIcon';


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

/** How far a card slides left to show its buttons: Options and Clear, or Options alone. */
const REVEAL_BOTH = 148;
const REVEAL_ONE = 76;
/** How far the cards folded under a stack peek out below it. */
const STACK_PEEK = 12;

/**
 * Sideways swipes on a card. Right: dismiss. Left: the card stops part-way to show Options and Clear behind
 * it; a long or fast swipe left dismisses straight away. Vertical moves are left to the list.
 */
class SwipeAway {
  readonly x = new Animated.Value(0);
  readonly handlers: GestureResponderHandlers;
  /** The buttons behind the card are showing. */
  revealed = false;
  private onDismiss: () => void = () => {};

  constructor(
    private readonly width: number,
    readonly reveal: number,
    private readonly canDismiss: boolean,
  ) {
    this.handlers = PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => claimTouch(),
      onPanResponderMove: (_, g) => {
        const at = this.base + g.dx;
        // Without a dismiss, the card only slides left, and no further than its buttons (with some give).
        this.x.setValue(this.canDismiss ? at : Math.min(0, Math.max(-this.reveal * 1.25, at)));
      },
      onPanResponderRelease: (_, g) => {
        const at = this.base + g.dx;
        if (this.canDismiss && (at > width * 0.3 || (g.vx > 0.6 && !this.revealed))) this.away(1);
        else if (this.canDismiss && (at < -width * 0.55 || g.vx < -1.4)) this.away(-1);
        else if (at < -this.reveal / 3) this.settle(-this.reveal);
        else this.settle(0);
      },
      onPanResponderTerminate: () => this.settle(this.revealed ? -this.reveal : 0),
    }).panHandlers;
  }

  private get base() {
    return this.revealed ? -this.reveal : 0;
  }

  private settle(to: number) {
    this.revealed = to !== 0;
    Animated.spring(this.x, { toValue: to, useNativeDriver: true, speed: 22, bounciness: 0 }).start();
  }

  close() {
    this.settle(0);
  }

  /** Slide the card off the screen, then dismiss it. */
  away(dir: 1 | -1) {
    this.revealed = false;
    Animated.timing(this.x, { toValue: dir * this.width, duration: 170, useNativeDriver: true }).start(() =>
      this.onDismiss(),
    );
  }

  setOnDismiss(fn: () => void) {
    this.onDismiss = fn;
  }
}

function AppBadge({ packageName, avatar }: { packageName: string; avatar?: string | null }) {
  const icon = useAppIcon(packageName, 'colorful', ink.text, 0.28);
  if (avatar) {
    // A contact's photo, with the app's icon small in the corner.
    return (
      <View style={styles.avatarWrap}>
        <Image source={{ uri: avatar }} style={styles.avatar} />
        <View style={styles.avatarApp}>{icon ? <Image source={{ uri: icon }} style={styles.avatarAppImage} /> : null}</View>
      </View>
    );
  }
  return <View style={styles.badge}>{icon ? <Image source={{ uri: icon }} style={styles.badgeImage} /> : null}</View>;
}

const SNOOZE_CHOICES = [
  { minutes: 15, label: '15 min' },
  { minutes: 60, label: '1 hour' },
  { minutes: 180, label: '3 hours' },
];

function Card({
  item,
  now,
  stack,
  onPress,
  onDismiss,
  onAction,
  onSnooze,
  onManage,
  muted,
  onMute,
}: {
  item: AppNotification;
  now: number;
  /** The newest of several from one app, folded into a stack: a tap opens the stack, Clear clears them all. */
  stack?: { count: number; clearable: boolean };
  onPress: () => void;
  onDismiss: () => void;
  /** Run one of the app's buttons; true when it was sent. */
  onAction: (index: number, reply?: string) => boolean;
  /** Hide it for a while; false when this build can't. */
  onSnooze: (minutes: number) => boolean;
  /** Open the app's notification settings. */
  onManage: () => void;
  /** The app is muted here for now. */
  muted?: boolean;
  /** Mute the app until a time (0: unmute). */
  onMute?: (until: number) => void;
}) {
  const { width } = useWindowDimensions();
  const clearable = stack ? stack.clearable : item.clearable;
  const [swipe] = useState(() => new SwipeAway(width, clearable ? REVEAL_BOTH : REVEAL_ONE, clearable));
  useEffect(() => swipe.setOnDismiss(onDismiss), [swipe, onDismiss]);
  const actions = stack ? [] : (item.actions ?? []);
  const [options, setOptions] = useState(false);
  // Like Android's own shade: a card with buttons or a picture starts open, the rest start as one line.
  // The arrow beside the time opens or closes it. A folded stack is always one line.
  const hasMore = !stack && (actions.length > 0 || !!item.picture || (item.text?.length ?? 0) > 44);
  const [expanded, setExpanded] = useState(() => actions.length > 0 || !!item.picture);
  const open = expanded && hasMore;
  const canSnooze = typeof LauncherKit?.snoozeNotification === 'function' && item.clearable;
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

  // The card fades as it leaves the screen; the buttons behind it appear as it slides left.
  const fade = swipe.x.interpolate({
    inputRange: [-width, -swipe.reveal, 0, width],
    outputRange: [0, 1, 1, 0],
    extrapolate: 'clamp',
  });
  const showButtons = swipe.x.interpolate({ inputRange: [-swipe.reveal, -24, 0], outputRange: [1, 0, 0], extrapolate: 'clamp' });
  /** A tap on a card whose buttons are showing just slides it back. */
  const tap = (fn: () => void) => () => (swipe.revealed ? swipe.close() : fn());

  return (
    <Animated.View style={{ opacity: fade }}>
      <View>
        <Animated.View style={[styles.behind, { bottom: stack ? STACK_PEEK : 0, opacity: showButtons }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Options for ${item.appLabel}`}
            onPress={() => {
              setOptions((o) => !o);
              swipe.close();
            }}
            style={({ pressed }) => [styles.behindButton, styles.behindOptions, pressed && styles.pressed]}
          >
            <Ionicons name="ellipsis-horizontal" size={20} color={ink.text} />
            <Text style={styles.behindText}>Options</Text>
          </Pressable>
          {clearable && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={stack ? `Clear all ${stack.count} from ${item.appLabel}` : `Clear ${item.title || item.appLabel}`}
              onPress={() => swipe.away(-1)}
              style={({ pressed }) => [styles.behindButton, styles.behindClear, pressed && styles.pressed]}
            >
              <Ionicons name="trash-outline" size={19} color={ink.text} />
              <Text style={styles.behindText}>Clear</Text>
            </Pressable>
          )}
        </Animated.View>
        <Animated.View
          style={[{ transform: [{ translateX: swipe.x }] }, stack && { paddingBottom: STACK_PEEK }]}
          {...(replying == null ? swipe.handlers : undefined)}
        >
          {stack && (
            <>
              <View pointerEvents="none" style={[styles.peek, styles.peekFar]} />
              <View pointerEvents="none" style={[styles.peek, styles.peekNear]} />
            </>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              stack
                ? `${item.appLabel}, ${stack.count} notifications. ${item.title}. ${item.text}. Tap to show all`
                : `${item.appLabel}: ${item.title}. ${item.text}`
            }
            onPress={tap(onPress)}
            onLongPress={() => setOptions((o) => !o)}
            delayLongPress={350}
            style={({ pressed }) => pressed && styles.pressed}
          >
        <Frost radius={28} style={styles.card}>
          <AppBadge packageName={item.packageName} avatar={item.avatar} />
          <View style={styles.cardBody}>
            <View style={styles.cardTop}>
              <Text numberOfLines={1} style={styles.title}>
                {item.title || item.appLabel}
              </Text>
              <Text style={styles.when}>{ago(item.postTime, now)}</Text>
              {hasMore && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={open ? 'Collapse notification' : 'Expand notification'}
                  accessibilityState={{ expanded: open }}
                  hitSlop={12}
                  onPress={() => {
                    if (open) setReplying(null);
                    setExpanded(!open);
                  }}
                  style={({ pressed }) => [styles.chevron, pressed && styles.pressed]}
                >
                  <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={ink.a(0.75)} />
                </Pressable>
              )}
            </View>
            {!!item.text && (
              <Text numberOfLines={open ? 12 : 1} style={styles.text}>
                {item.text}
              </Text>
            )}
            {item.progress && (
              <View style={styles.progress} accessibilityRole="progressbar">
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: item.progress.indeterminate
                        ? '40%'
                        : `${Math.min(100, Math.round((item.progress.value / Math.max(1, item.progress.max)) * 100))}%`,
                    },
                  ]}
                />
              </View>
            )}
            {open && !!item.picture && <Image source={{ uri: item.picture }} style={styles.picture} resizeMode="cover" />}
          </View>
        </Frost>
          </Pressable>
        </Animated.View>
      </View>
      {stack && (
        <Text style={styles.stackNote} numberOfLines={1}>
          {item.appLabel} · {stack.count - 1} more
        </Text>
      )}
      {options && (
        <View style={styles.actions}>
          {canSnooze &&
            SNOOZE_CHOICES.map((c) => (
              <Pressable
                key={c.minutes}
                accessibilityRole="button"
                accessibilityLabel={`Snooze ${c.label}`}
                onPress={() => onSnooze(c.minutes)}
                style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
              >
                <Ionicons name="alarm-outline" size={14} color={ink.text} />
                <Text style={styles.chipText}>{c.label}</Text>
              </Pressable>
            ))}
          {onMute &&
            (muted
              ? [{ label: 'Unmute', hours: 0 }]
              : [
                  { label: 'Mute 1 hour', hours: 1 },
                  { label: 'Mute today', hours: -1 },
                ]
            ).map((m) => (
              <Pressable
                key={m.label}
                accessibilityRole="button"
                accessibilityLabel={`${m.label}: ${item.appLabel}`}
                onPress={() => {
                  setOptions(false);
                  onMute(m.hours === 0 ? 0 : m.hours > 0 ? Date.now() + m.hours * 3600 * 1000 : endOfToday());
                }}
                style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
              >
                <Ionicons name={m.hours ? 'notifications-off-outline' : 'notifications-outline'} size={14} color={ink.text} />
                <Text style={styles.chipText}>{m.label}</Text>
              </Pressable>
            ))}
          {!item.packageName.includes('@') && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Notification settings for ${item.appLabel}`}
              onPress={onManage}
              style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
            >
              <Ionicons name="settings-outline" size={14} color={ink.text} />
              <Text style={styles.chipText}>Settings</Text>
            </Pressable>
          )}
        </View>
      )}
      {open && actions.length > 0 && (
        <View style={styles.actions}>
          {actions.map((a) => (
            <Pressable
              key={a.index}
              accessibilityRole="button"
              accessibilityLabel={`${a.title}, ${item.appLabel}`}
              onPress={() => (a.reply ? setReplying(replying === a.index ? null : a.index) : onAction(a.index))}
              style={({ pressed }) => [styles.chip, replying === a.index && styles.chipOn, pressed && styles.pressed]}
            >
              {a.reply && <Ionicons name="arrow-undo" size={14} color={replying === a.index ? ink.inverse : ink.text} />}
              <Text numberOfLines={1} style={[styles.chipText, replying === a.index && styles.chipTextOn]}>
                {a.title}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {open && replyAction && (
        <Frost radius={22} style={styles.replyBox}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            autoFocus
            multiline
            placeholder={replyAction.hint || 'Reply'}
            placeholderTextColor={ink.a(0.5)}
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
            <Ionicons name="arrow-up" size={18} color={ink.inverse} />
          </Pressable>
        </Frost>
      )}
    </Animated.View>
  );
}

/** Several notifications from one app, newest first; groups are in the order of their newest. */
type AppGroup = { packageName: string; items: AppNotification[] };

function byApp(items: AppNotification[]): AppGroup[] {
  const groups = new Map<string, AppGroup>();
  for (const n of items) {
    const g = groups.get(n.packageName);
    if (g) g.items.push(n);
    else groups.set(n.packageName, { packageName: n.packageName, items: [n] });
  }
  return [...groups.values()];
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
  const battery = useBattery(open);
  const { settings } = useLauncherSettings();
  const pixel = settings.design === 'pixel';
  useLightScheme(); // redraw in the other colours when the phone's theme changes
  // Our status row is on top (never Android's): on the home screen this panel draws it while open; over other apps
  // the screen that holds the panel draws it the whole time, so the two bars never swap while it opens or closes.
  const ownStatusBar = settings.panelStatusBar && (open || !blurTarget);
  const saving = usePowerSave();
  const now = useNow(open);
  const [confirmClear, setConfirmClear] = useState(false);
  // "Tap to clear" goes back to "Clear all" if the second tap doesn't come.
  useEffect(() => {
    if (!confirmClear) return;
    const t = setTimeout(() => setConfirmClear(false), 3000);
    return () => clearTimeout(t);
  }, [confirmClear]);
  /** The app stacks opened by a tap ("section|package"); all fold again when the centre closes. */
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(() => new Set());
  const fold = (id: string, show: boolean) => {
    LayoutAnimation.configureNext(LayoutAnimation.create(240, 'easeInEaseOut', 'opacity'));
    setUnfolded((prev) => {
      const next = new Set(prev);
      if (show) next.add(id);
      else next.delete(id);
      return next;
    });
  };
  useEffect(() => {
    if (open) return;
    const t = setTimeout(() => {
      setUnfolded(new Set());
      setConfirmClear(false);
    }, 300);
    return () => clearTimeout(t);
  }, [open]);

  // A swipe up closes the centre unless the list is in the way: it may scroll
  // further (a long list not yet at its end). Decided when each touch starts,
  // so a scroll that reaches the end never turns into a close halfway through.
  const scroll = useRef({ y: 0, content: 0, layout: 0 });
  const atEnd = useRef(true);
  const measure = () => {
    const m = scroll.current;
    atEnd.current = m.content - m.layout - m.y <= 4;
  };

  const mutedApps = useMutedApps();
  // Open by default, as Android's own panel shows its silent ones: folded away they looked missing.
  const [showLess, setShowLess] = useState(true);
  /**
   * Live things first (a ride, a download, a timer), then people (messages, calls), then the rest of today and
   * earlier; silent ones, promotions and muted apps fold into "Less important".
   */
  const { live, people, today, earlier, less, summary } = useMemo(() => {
    const t = now.getTime();
    const start = new Date(now).setHours(0, 0, 0, 0);
    const newestFirst = [...notifications.items].sort((x, y) => y.postTime - x.postTime);
    const liveNow = newestFirst.filter((n) => isLive(n, t));
    const rest = newestFirst.filter((n) => !isLive(n, t));
    const quiet = (n: AppNotification) =>
      n.silent || n.category === 'promo' || (mutedApps[n.packageName] ?? 0) > t;
    const loud = rest.filter((n) => !quiet(n));
    const person = (n: AppNotification) => n.category === 'msg' || n.category === 'call' || n.category === 'missed_call';
    const apps = new Map<string, { label: string; count: number }>();
    for (const n of loud) {
      const a = apps.get(n.packageName);
      if (a) a.count += 1;
      else apps.set(n.packageName, { label: n.appLabel, count: 1 });
    }
    return {
      live: liveNow,
      people: loud.filter(person),
      today: loud.filter((n) => !person(n) && n.postTime >= start),
      earlier: loud.filter((n) => !person(n) && n.postTime < start),
      less: rest.filter(quiet),
      summary: loud.length >= 6 ? { count: loud.length, apps: Array.from(apps.values()).sort((a, b) => b.count - a.count) } : null,
    };
  }, [notifications.items, now, mutedApps]);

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

  const manage = (n: AppNotification) => {
    onClose();
    launchIntent('android.settings.APP_NOTIFICATION_SETTINGS', {
      extra: { 'android.provider.extra.APP_PACKAGE': n.packageName },
    }).catch(() => {});
  };
  const card = (n: AppNotification, i: number) => (
    <Animated.View key={n.key} style={settle(i)}>
      <Card
        item={n}
        now={now.getTime()}
        onPress={() => open_(n)}
        onDismiss={() => notifications.dismiss(n.key)}
        onAction={(index, reply) => notifications.act(n.key, index, reply)}
        onSnooze={(minutes) => notifications.snooze(n.key, minutes)}
        onManage={() => manage(n)}
        muted={(mutedApps[n.packageName] ?? 0) > now.getTime()}
        onMute={(until) => (until ? muteApp(n.packageName, until) : unmuteApp(n.packageName))}
      />
    </Animated.View>
  );

  // Newest first. Several from one app fold into one stack: a tap opens it, "Show less" folds it again.
  let index = 0;
  const renderSection = (section: string, items: AppNotification[]) =>
    byApp(items).flatMap((g) => {
      const [top] = g.items;
      if (g.items.length === 1) return [card(top, ++index)];
      const id = `${section}|${g.packageName}`;
      if (!unfolded.has(id)) {
        const clearable = g.items.filter((n) => n.clearable);
        return [
          <Animated.View key={`stack:${id}`} style={settle(++index)}>
            <Card
              item={top}
              now={now.getTime()}
              stack={{ count: g.items.length, clearable: clearable.length > 0 }}
              onPress={() => fold(id, true)}
              onDismiss={() => clearable.forEach((n) => notifications.dismiss(n.key))}
              onAction={() => false}
              onSnooze={(minutes) => notifications.snooze(top.key, minutes)}
              onManage={() => manage(top)}
              muted={(mutedApps[top.packageName] ?? 0) > now.getTime()}
              onMute={(until) => (until ? muteApp(top.packageName, until) : unmuteApp(top.packageName))}
            />
          </Animated.View>,
        ];
      }
      return [
        <Animated.View key={`head:${id}`} style={[styles.stackHead, settle(++index)]}>
          <Text style={styles.stackTitle} numberOfLines={1}>
            {top.appLabel}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Show less from ${top.appLabel}`}
            hitSlop={8}
            onPress={() => fold(id, false)}
          >
            <Frost radius={15} style={styles.clearPill}>
              <Text style={styles.clearText}>Show less</Text>
            </Frost>
          </Pressable>
        </Animated.View>,
        ...g.items.map((n) => card(n, ++index)),
      ];
    });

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
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: backdropOpacity(controller, height) }]}>
        {settings.design === 'pixel' ? (
          // Pixel: the shade is a near-solid surface in the wallpaper's colours, no blur.
          <View style={[StyleSheet.absoluteFill, { backgroundColor: md.surface }]} />
        ) : blurTarget && !saving ? (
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
          // Hot or on Battery saver: a frosted tint instead of the live blur, which is real work for the phone.
          <View style={[StyleSheet.absoluteFill, blurTarget ? styles.frosted : styles.dimOverApp]} />
        )}
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close notification centre" />
      </Animated.View>

      <Animated.View
        style={[styles.fill, { opacity: progress.interpolate({ inputRange: [0, 0.12], outputRange: [0, 1], extrapolate: 'clamp' }) }]}
        pointerEvents="box-none"
      >
        <PanelStatusBar show={!!blurTarget && ownStatusBar} surface />
        {/* Swipe up on the clock (or the handle) to close. */}
        {pixel ? (
          // Pixel: the date, round quick tiles that flip right here, the brightness bar, then the notifications.
          <Animated.View style={[styles.pixelHeader, { paddingTop: insets.top + 20 }, headerStyle]}>
            <PixelShadeHeader open={open} onClose={onClose} onExpand={onSwitch} />
          </Animated.View>
        ) : (
        <Animated.View style={[styles.header, { paddingTop: insets.top + 28 }, headerStyle]}>
          <View>
            <View style={styles.dateRow}>
              <Text style={styles.date}>{date}</Text>
              {!ownStatusBar && (
                <BatteryIcon level={battery?.batteryLevel ?? null} charging={battery?.charging} height={15} color={ink.text} />
              )}
              {!ownStatusBar && battery?.batteryLevel != null && <Text style={styles.batteryText}>{battery.batteryLevel}%</Text>}
            </View>
            <Text style={styles.time}>{time}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Notification settings"
            onPress={notifications.requestAccess}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Frost radius={26} style={styles.bell}>
              <Ionicons name="notifications" size={24} color={ink.text} />
            </Frost>
          </Pressable>
        </Animated.View>
        )}

        <ScrollView
          style={styles.fill}
          contentContainerStyle={[styles.list, { paddingBottom: 24 }]}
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
            <Text style={[styles.heading, pixel && { fontSize: 15, fontWeight: '500', color: md.onSurfaceVariant }]}>Notifications</Text>
            {notifications.items.some((n) => n.clearable) && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={confirmClear ? 'Tap again to clear all notifications' : 'Clear all notifications'}
                hitSlop={8}
                onPress={() => {
                  if (!confirmClear) return setConfirmClear(true);
                  notifications.dismissAll();
                  setConfirmClear(false);
                }}
                style={({ pressed }) => pressed && styles.pressed}
              >
                {confirmClear ? (
                  <View style={[styles.clearAll, styles.clearConfirm]}>
                    <Ionicons name="trash-outline" size={16} color={ink.text} />
                    <Text style={styles.clearText}>Tap to clear</Text>
                  </View>
                ) : (
                  <Frost radius={17} style={styles.clearAll}>
                    <Ionicons name="close-circle" size={17} color={ink.text} />
                    <Text style={styles.clearText}>Clear all</Text>
                  </Frost>
                )}
              </Pressable>
            )}
          </View>

          {notifications.access === null && (
            <Text style={styles.note}>The notification centre works in the Android build of the launcher.</Text>
          )}
          {notifications.access === false && (
            <Frost radius={28} style={styles.setup}>
              <Ionicons name="notifications" size={26} color={ink.text} />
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
          {empty && (
            <View style={[styles.emptyBox, { minHeight: height * 0.5 }]}>
              <Ionicons name="notifications-off-outline" size={54} color={ink.a(0.4)} />
              <Text style={styles.empty}>You&apos;re all caught up</Text>
              <Text style={styles.emptySub}>No notifications</Text>
            </View>
          )}

          {pixel ? (
            // Pixel: one list, every notification in the same style. Ongoing ones first, then people, then the
            // rest newest first, silent ones last; no section headings, nothing folded away.
            renderSection('all', [...live, ...people, ...today, ...earlier, ...less])
          ) : (
            <>
            {summary && (
              <Animated.View style={settle(1)}>
                <Frost radius={22} style={styles.summary}>
                  <Ionicons name="sparkles" size={18} color="#9CC9FF" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.summaryTitle}>
                      {summary.count} notifications from {summary.apps.length} {summary.apps.length === 1 ? 'app' : 'apps'}
                    </Text>
                    <Text style={styles.summaryText} numberOfLines={2}>
                      {summary.apps
                        .slice(0, 5)
                        .map((a) => `${a.label} ${a.count}`)
                        .join(' · ')}
                    </Text>
                  </View>
                </Frost>
              </Animated.View>
            )}
            {live.length > 0 && <Text style={styles.subheading}>Live</Text>}
            {renderSection('live', live)}
            {people.length > 0 && <Text style={styles.subheading}>People</Text>}
            {renderSection('people', people)}
            {today.length > 0 && (live.length > 0 || people.length > 0) && <Text style={styles.subheading}>Today</Text>}
            {renderSection('today', today)}
            {earlier.length > 0 && <Text style={styles.subheading}>Earlier</Text>}
            {renderSection('earlier', earlier)}
            {less.length > 0 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={showLess ? 'Hide less important notifications' : `Show ${less.length} less important notifications`}
                onPress={() => {
                  LayoutAnimation.configureNext(LayoutAnimation.create(220, 'easeInEaseOut', 'opacity'));
                  setShowLess((v) => !v);
                }}
                style={styles.lessRow}
              >
                <Text style={styles.subheading}>Less important · {less.length}</Text>
                <Text style={styles.lessToggle}>{showLess ? 'Hide' : 'Show'}</Text>
              </Pressable>
            )}
            {showLess && renderSection('less', less)}
            </>
          )}
          {/* The rest of the screen: tap it to close. */}
          <Pressable style={styles.closeArea} onPress={onClose} accessibilityLabel="Close notification centre" />
        </ScrollView>

        {/* A swipe up on this bar always closes, however long the list is. */}
        <View style={[styles.grabber, { paddingBottom: insets.bottom + 10 }]} accessibilityLabel="Swipe up to close">
          <View style={styles.grabPill} />
        </View>
      </Animated.View>

      {/* Swipe up anywhere to close. */}
    </View>
  );
}

const styles = themed(() => ({
  fill: { flex: 1 },
  dim: { backgroundColor: 'rgba(8,12,20,0.66)' },
  dimOverApp: { backgroundColor: 'rgba(10,14,26,0.95)' },
  frosted: { backgroundColor: 'rgba(14,18,30,0.92)' },
  pixelHeader: { paddingHorizontal: 16, paddingBottom: 12, height: undefined },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingBottom: 14,
  },
  date: { color: ink.text, fontSize: 16, fontWeight: '600' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  batteryText: { color: ink.text, fontSize: 14, fontWeight: '600', marginLeft: -4 },
  time: { color: ink.text, fontSize: 52, fontWeight: '700', letterSpacing: -1, lineHeight: 60 },
  bell: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', boxShadow: '0px 6px 14px rgba(0,0,0,0.28)' },
  list: { paddingHorizontal: 16, paddingBottom: 24, gap: 10, flexGrow: 1 },
  closeArea: { flexGrow: 1, minHeight: 72 },
  grabber: { alignItems: 'center', paddingTop: 12, gap: 6 },
  grabPill: { width: 44, height: 5, borderRadius: 3, backgroundColor: ink.a(0.5) },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    marginBottom: 2,
  },
  heading: { color: ink.text, fontSize: 24, fontWeight: '700' },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, marginBottom: 10, backgroundColor: 'rgba(10,132,255,0.22)', boxShadow: '0px 8px 20px rgba(0,0,0,0.25)' },
  summaryTitle: { color: ink.text, fontSize: 15, fontWeight: '700' },
  summaryText: { color: ink.muted, fontSize: 13, marginTop: 2 },
  lessRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 8 },
  lessToggle: { color: '#9CC9FF', fontSize: 14, fontWeight: '600', marginTop: 14 },
  subheading: {
    color: ink.muted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    paddingHorizontal: 6,
    marginTop: 8,
  },
  clearAll: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 14, boxShadow: '0px 4px 10px rgba(0,0,0,0.25)' },
  clearConfirm: { borderRadius: 17, backgroundColor: '#E5322D' },
  behind: { position: 'absolute', top: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
  behindButton: { width: 66, alignSelf: 'stretch', minHeight: 56, borderRadius: 22, alignItems: 'center', justifyContent: 'center', gap: 3 },
  behindOptions: { backgroundColor: ink.a(0.2) },
  behindClear: { backgroundColor: '#E5322D' },
  behindText: { color: ink.text, fontSize: 11.5, fontWeight: '600' },
  peek: { position: 'absolute', height: 14, borderBottomLeftRadius: 16, borderBottomRightRadius: 16 },
  peekNear: { left: 10, right: 10, bottom: STACK_PEEK - 7, backgroundColor: ink.a(0.13), borderWidth: StyleSheet.hairlineWidth, borderTopWidth: 0, borderColor: ink.a(0.18) },
  peekFar: { left: 22, right: 22, bottom: 0, backgroundColor: ink.a(0.07), borderWidth: StyleSheet.hairlineWidth, borderTopWidth: 0, borderColor: ink.a(0.12) },
  stackNote: { color: ink.muted, fontSize: 12, paddingLeft: 70, marginTop: 4 },
  stackHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6, marginTop: 4 },
  stackTitle: { flex: 1, color: ink.text, fontSize: 17, fontWeight: '700' },
  clearPill: { height: 30, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  clearText: { color: ink.text, fontSize: 13, fontWeight: '600' },
  // Glass cards float a little above the blurred screen, as on the iPhone.
  card: { flexDirection: 'row', gap: 14, padding: 14, paddingHorizontal: 16, alignItems: 'flex-start', boxShadow: '0px 8px 20px rgba(0,0,0,0.22)' },
  cardBody: { flex: 1, minWidth: 0 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  app: { flex: 1, color: ink.muted, fontSize: 12, fontWeight: '600' },
  when: { color: ink.muted, fontSize: 12 },
  title: { flex: 1, color: ink.text, fontSize: 16, fontWeight: '700' },
  chevron: { marginLeft: 8, width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  text: { color: ink.a(0.9), fontSize: 15, marginTop: 2, lineHeight: 20 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8, paddingHorizontal: 6 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    backgroundColor: ink.a(0.18),
    maxWidth: '100%',
  },
  chipOn: { backgroundColor: ink.a(0.92) },
  chipText: { color: ink.text, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  chipTextOn: { color: ink.inverse },
  replyBox: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 8, padding: 6, paddingLeft: 14 },
  replyInput: { flex: 1, color: ink.text, fontSize: 15, maxHeight: 96, paddingVertical: 8 },
  sendButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: ink.a(0.92),
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendOff: { opacity: 0.4 },
  avatarWrap: { width: 40, height: 40 },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: ink.a(0.12) },
  avatarApp: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 18,
    height: 18,
    borderRadius: 5,
    overflow: 'hidden',
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  avatarAppImage: { width: 18, height: 18 },
  progress: { height: 4, borderRadius: 2, backgroundColor: ink.a(0.25), marginTop: 8, overflow: 'hidden' },
  progressFill: { height: 4, borderRadius: 2, backgroundColor: ink.text },
  picture: { width: '100%', height: 150, borderRadius: 14, marginTop: 8, backgroundColor: ink.a(0.08) },
  badge: { width: 40, height: 40, borderRadius: 11, overflow: 'hidden', backgroundColor: ink.a(0.12), boxShadow: '0px 3px 8px rgba(0,0,0,0.3)' },
  badgeImage: { width: 40, height: 40 },
  pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
  setup: { padding: 18, gap: 8, alignItems: 'flex-start' },
  setupTitle: { color: ink.text, fontSize: 17, fontWeight: '700' },
  setupBody: { color: ink.muted, fontSize: 14, lineHeight: 19 },
  setupButton: {
    marginTop: 6,
    backgroundColor: ink.a(0.92),
    borderRadius: 18,
    height: 36,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  setupButtonText: { color: ink.inverse, fontSize: 14, fontWeight: '700' },
  emptyBox: { alignItems: 'center', justifyContent: 'center', gap: 6 },
  empty: { color: ink.text, fontSize: 18, fontWeight: '600', textAlign: 'center', marginTop: 8 },
  emptySub: { color: ink.muted, fontSize: 14, textAlign: 'center' },
  note: { color: ink.muted, fontSize: 13, textAlign: 'center' },
}));
