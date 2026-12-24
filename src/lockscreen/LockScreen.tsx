import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  Animated,
  AppState,
  BackHandler,
  Image,
  PanResponder,
  ScrollView,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit, type AppNotification, type CalendarEvent, type InstalledApp } from '../../modules/launcher-kit';
import { openApp, useAppIcon } from '../components/InstalledAppIcon';
import { reduceMotion } from '../design/motionPrefs';
import { CARD_TEXT_CAP, Text, TextCap } from '../design/systemFont';
import { onStatusChanged } from '../hooks/changeEvents';
import { useMinute } from '../hooks/useMinute';
import { useNotifications } from '../hooks/useNotifications';
import { launchIntent } from '../launch';
import { mdDark as md, useLightScheme } from '../pixel/md';
import { readThemeId, THEMES } from '../settings/themes';
import { noted } from '../support/errorLog';
import { CITIES } from '../widgets/parts/clock';
import { describeWeather, useNextEvent, useNowPlaying, useWeather, weatherAge } from '../widgets/useWidgetData';
import { EmergencyCard } from './EmergencyCard';
import { eventWhen } from './eventWhen';
import {
  askForEditor,
  BUTTONS,
  clockText,
  loadLock,
  lockScreenShown,
  WALLPAPERS,
  type LockButton,
  type LockConfig,
  type LockWidget,
} from './config';
import { LockClock, type ClockLook } from './LockClock';

/**
 * The theme's lock screen. Anyone holding the phone can see it, so by default notifications show only their app and
 * how many there are. Swiping up hands over to Android's own unlock (fingerprint, face or PIN).
 *
 * `preview`: drawn inside the Customize editor (no swipes, no unlock); tapping a part calls `onRegion`.
 */
export type LockRegion = 'clock' | 'widgets' | 'notes' | 'buttons';

function unlock() {
  try {
    LauncherKit?.unlockLockScreen?.();
  } catch (e) {
    noted('LockScreen')(e); // keep the page; the next swipe tries again
  }
}

/** Opens the Customize editor on the home screen once the phone is unlocked. */
function customize() {
  try {
    askForEditor();
    LauncherKit?.haptic();
  } catch (e) {
    noted('LockScreen')(e);
  }
  // The home screen comes up behind Android's unlock and opens the editor when it is shown.
  launchIntent('android.intent.action.MAIN', { category: 'android.intent.category.HOME', flags: 0x10000000 }).catch(noted('LockScreen'));
  unlock();
}

/** A tap felt in the hand. */
function tap() {
  try {
    LauncherKit?.haptic();
  } catch {
    // no window to tap from
  }
}

/** Battery and charging, read when the phone says they changed. */
function useLockStatus() {
  const read = () => {
    try {
      const s = LauncherKit?.getPhoneStatus?.();
      return s ? { battery: s.batteryLevel, charging: s.charging } : null;
    } catch {
      return null;
    }
  };
  const [status, setStatus] = useState(read);
  useEffect(() => {
    const refresh = () => AppState.currentState === 'active' && setStatus(read());
    const id = setInterval(refresh, 30000);
    const off = onStatusChanged(refresh);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setStatus(read()));
    return () => {
      clearInterval(id);
      off();
      sub.remove();
    };
  }, []);
  return status;
}

/** The earbuds' battery (0 to 100), read each minute; null when nothing reports one. */
function useBuds(now: Date): number | null {
  return useMemo(() => {
    try {
      const level = LauncherKit?.getBudsBattery?.();
      return typeof level === 'number' && level >= 0 ? level : null;
    } catch {
      return null;
    }
    // Read again on the minute.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);
}

type Waiting = AppNotification & { appLabel: string };

/**
 * Waiting notifications, newest first: not the ones that can't be swiped away (a music player's, a running
 * download's), and not the ones their app keeps off lock screens.
 */
function useWaiting(enabled: boolean): Waiting[] {
  const all = useNotifications(enabled);
  const [apps, setApps] = useState<InstalledApp[]>([]);
  useEffect(() => {
    LauncherKit?.getInstalledAppsAsync?.().then(setApps, noted('LockScreen'));
  }, []);
  return useMemo(
    () =>
      all
        .filter((n) => !n.secret && n.clearable !== false)
        .map((n) => ({ ...n, appLabel: apps.find((a) => a.packageName === n.packageName)?.label ?? (n.appName || 'App') }))
        .sort((a, b) => b.postTime - a.postTime),
    [all, apps],
  );
}

type Stack = { packageName: string; appLabel: string; count: number; latest: number };

function stacksOf(items: Waiting[]): Stack[] {
  const byApp = new Map<string, Stack>();
  for (const n of items) {
    const s = byApp.get(n.packageName);
    if (s) {
      s.count += 1;
      s.latest = Math.max(s.latest, n.postTime);
    } else byApp.set(n.packageName, { packageName: n.packageName, appLabel: n.appLabel, count: 1, latest: n.postTime });
  }
  return Array.from(byApp.values()).sort((a, b) => b.latest - a.latest);
}

function ago(at: number, now: number): string {
  const mins = Math.floor((now - at) / 60000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
}

function AppBadge({ packageName, size }: { packageName: string; size: number }) {
  const uri = useAppIcon(packageName, 0.24);
  return uri ? (
    <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size * 0.24 }} />
  ) : (
    <View style={{ width: size, height: size, borderRadius: size * 0.24, backgroundColor: 'rgba(255,255,255,0.2)' }} />
  );
}

function Card({ children, style, dark }: { children: ReactNode; style?: StyleProp<ViewStyle>; dark?: boolean }) {
  useLightScheme(); // redraw when the light or dark scheme changes
  return (
    <View
      style={[styles.card, dark && styles.cardDark, { backgroundColor: md.surfaceContainer, borderWidth: 0, borderRadius: 24 }, style]}
    >
      {children}
    </View>
  );
}

/** In the editor: a dashed outline around a part, tap to edit it. */
function Region({
  preview,
  id,
  selected,
  onRegion,
  children,
  style,
}: {
  preview: boolean;
  id: LockRegion;
  selected?: LockRegion | null;
  onRegion?: (r: LockRegion) => void;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  if (!preview) return <View style={style}>{children}</View>;
  return (
    <Pressable
      onPress={() => onRegion?.(id)}
      accessibilityRole="button"
      accessibilityLabel={`Edit ${id}`}
      style={[style, styles.region, selected === id && styles.regionOn]}
    >
      <View pointerEvents="none" style={styles.shrink}>
        {children}
      </View>
    </Pressable>
  );
}

/** The time in another city, written the phone's own way. */
function cityTime(now: Date, zone: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: zone }).format(now);
  } catch {
    return '–';
  }
}

function WidgetTile({ id, ctx }: { id: LockWidget; ctx: WidgetCtx }) {
  let big: string;
  let small: string;
  let icon: keyof typeof Ionicons.glyphMap | null = null;
  // How full the ring round it is, 0 to 100; null for a plain circle.
  let level: number | null = null;
  let low = false;
  // What a screen reader says, where the two short words alone would not do.
  let spoken: string | null = null;
  switch (id) {
    case 'weather':
      if (ctx.weather) {
        big = `${ctx.weather.temp}°`;
        small = weatherAge(ctx.weather.at, ctx.now.getTime()) ?? describeWeather(ctx.weather.code).label;
      } else {
        icon = 'partly-sunny';
        big = '';
        small = ctx.weatherNote;
      }
      break;
    case 'battery':
      big = ctx.battery == null ? '–' : `${ctx.battery}%`;
      small = ctx.charging ? 'Charging' : 'Phone';
      level = ctx.battery;
      low = !ctx.charging && ctx.battery != null && ctx.battery <= 20;
      break;
    case 'buds':
      big = ctx.buds == null ? '–' : `${ctx.buds}%`;
      small = 'Earbuds';
      level = ctx.buds;
      break;
    case 'event': {
      const when = ctx.event && eventWhen(ctx.event, ctx.now);
      const time = when?.time.replace(/\s?[AP]M$/i, '') ?? '';
      // Another day: the weekday large and the time under it, so it cannot pass for today's.
      big = when?.day ? when.weekday : time || String(ctx.now.getDate());
      small = !when ? 'No events' : when.day ? time || 'All day' : time ? 'Next' : 'All day';
      spoken = when ? `Next event: ${when.line}` : 'No events';
      break;
    }
    case 'world': {
      const city = CITIES.find((c) => c.zone === ctx.worldZone) ?? CITIES[1];
      big = cityTime(ctx.now, city.zone).replace(/\s?[AP]M$/i, '');
      small = city.name;
      break;
    }
    case 'unread':
      big = String(ctx.unread);
      small = 'Unread';
      break;
    default:
      big = String(ctx.now.getDate());
      small = ctx.now.toLocaleDateString([], { weekday: 'short' });
  }
  // Weather is plain text on the wallpaper; everything else sits in a round glass button, ringed when it has a level.
  if (id === 'weather') {
    return (
      <View style={styles.weather} accessible>
        {icon ? <Ionicons name={icon} size={22} color="#fff" /> : <Text style={styles.weatherBig}>{big}</Text>}
        <Text style={styles.weatherSmall} numberOfLines={2}>
          {small}
        </Text>
        {ctx.weather && (
          <Text style={styles.weatherRange} numberOfLines={1}>
            H:{ctx.weather.high}° L:{ctx.weather.low}°
          </Text>
        )}
      </View>
    );
  }
  return (
    <View style={styles.widget} accessible accessibilityLabel={spoken ?? `${small} ${big}`}>
      {level != null && <Ring level={level} color={low ? '#FF453A' : '#FFFFFF'} />}
      <Text style={styles.widgetBig} numberOfLines={1}>
        {big}
      </Text>
      <Text style={styles.widgetSmall} numberOfLines={1}>
        {id === 'buds' ? 'Buds' : id === 'event' && !ctx.event ? 'Free' : small}
      </Text>
    </View>
  );
}

/** A progress ring from two half circles, each turned inside a half-width window. */
function Ring({ level, color }: { level: number; color: string }) {
  const turn = Math.min(100, Math.max(0, level)) * 3.6;
  const half = (left: boolean, degrees: number) => (
    <View style={[styles.ringHalf, left ? { left: -3.5 } : { right: -3.5 }]}>
      <View
        style={[
          styles.ringArc,
          left ? { left: 0, borderBottomColor: color, borderLeftColor: color } : { right: 0, borderTopColor: color, borderRightColor: color },
          { transform: [{ rotate: `${45 + degrees - 180}deg` }] },
        ]}
      />
    </View>
  );
  return (
    <View pointerEvents="none" style={styles.ring}>
      {half(false, Math.min(180, turn))}
      {half(true, Math.max(0, turn - 180))}
    </View>
  );
}

type WidgetCtx = {
  now: Date;
  weather: { temp: number; code: number; high: number; low: number; at: number } | null;
  /** Why there is no weather yet, in two words. */
  weatherNote: string;
  battery: number | null;
  charging: boolean;
  buds: number | null;
  event: Pick<CalendarEvent, 'begin' | 'allDay'> | null;
  worldZone: string;
  unread: number;
};

function NowPlayingCard({ music, dark, big }: { music: ReturnType<typeof useNowPlaying>; dark: boolean; big: boolean }) {
  const p = music.playing;
  // A player with no song named and nothing playing is not worth a card.
  if (!p || !(p.playing || p.title)) return null;
  const art = big ? styles.artBig : styles.art;
  const about = (
    <>
      {p.art ? (
        <Image source={{ uri: p.art }} style={art} />
      ) : (
        <View style={[art, styles.artEmpty]}>
          <Ionicons name="musical-notes" size={22} color="#fff" />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={styles.liveTitle} numberOfLines={1}>{p.title || 'Playing'}</Text>
        {!!p.artist && <Text style={styles.liveSub} numberOfLines={1}>{p.artist}</Text>}
      </View>
    </>
  );
  const controls = (['previous', p.playing ? 'pause' : 'play', 'next'] as const).map((a) => (
        <Pressable
          key={a}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={a}
          onPress={() => {
            tap();
            music.control(a);
          }}
          style={{ paddingHorizontal: big ? 18 : 6 }}
        >
          <Ionicons
            name={a === 'previous' ? 'play-skip-back' : a === 'next' ? 'play-skip-forward' : a === 'pause' ? 'pause' : 'play'}
            size={(a === 'pause' || a === 'play' ? 26 : 20) * (big ? 1.4 : 1)}
            color="#fff"
          />
        </Pressable>
  ));
  return (
    <Card dark style={[big ? styles.mediaBig : styles.media, !dark && { backgroundColor: 'rgba(12,12,20,0.5)' }]}>
      {big ? (
        <>
          <View style={styles.mediaAbout}>{about}</View>
          <View style={styles.mediaControls}>{controls}</View>
        </>
      ) : (
        <>
          {about}
          {controls}
        </>
      )}
    </Card>
  );
}

/** A card the person can swipe sideways to clear it (the card slides out, then onClear is called). */
function SwipeAway({ children, onClear, enabled }: { children: ReactNode; onClear: () => void; enabled: boolean }) {
  const { width } = useWindowDimensions();
  const [x] = useState(() => new Animated.Value(0));
  const back = useCallback(() => Animated.spring(x, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start(), [x]);
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => enabled && Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_e, g) => x.setValue(g.dx),
        onPanResponderRelease: (_e, g) => {
          if (Math.abs(g.dx) > width * 0.3 || Math.abs(g.vx) > 0.9) {
            tap();
            Animated.timing(x, { toValue: (g.dx < 0 ? -1 : 1) * width, duration: 150, useNativeDriver: true }).start(() => onClear());
          } else back();
        },
        onPanResponderTerminate: back,
      }),
    [enabled, width, x, back, onClear],
  );
  const opacity = x.interpolate({ inputRange: [-width * 0.6, 0, width * 0.6], outputRange: [0.2, 1, 0.2], extrapolate: 'clamp' });
  return (
    <Animated.View style={{ opacity, transform: [{ translateX: x }] }} {...pan.panHandlers}>
      {children}
    </Animated.View>
  );
}

/** Whether a finger is on a card list that has more than fits: a swipe up there moves the list, and must not unlock. */
export class ListTouch {
  private scrolls = false;
  private inside = false;
  setScrolls(value: boolean) {
    this.scrolls = value;
  }
  setInside(value: boolean) {
    this.inside = value;
  }
  holds() {
    return this.inside && this.scrolls;
  }
}

/** The notification cards, all of them: moved with the finger when there are more than there is room for. */
function CardList({ children, finger }: { children: ReactNode; finger: ListTouch }) {
  const [view, setView] = useState(0);
  const [content, setContent] = useState(0);
  const scrolls = view > 0 && content > view + 1;
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    finger.setScrolls(scrolls);
    return () => finger.setScrolls(false);
  }, [finger, scrolls]);
  // The phone woken again shows the newest.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && scroller.current?.scrollTo({ y: 0, animated: false }));
    return () => sub.remove();
  }, []);
  return (
    <ScrollView
      ref={scroller}
      style={styles.cardScroll}
      contentContainerStyle={styles.cards}
      // A list that all fits lets the swipe up through, to unlock as before.
      scrollEnabled={scrolls}
      // The bar stays in sight, to say there is more.
      persistentScrollbar
      onLayout={(e) => setView(e.nativeEvent.layout.height)}
      onContentSizeChange={(_w, h) => setContent(h)}
      onTouchStart={() => finger.setInside(true)}
      onTouchEnd={() => finger.setInside(false)}
      onTouchCancel={() => finger.setInside(false)}
    >
      {children}
    </ScrollView>
  );
}

function Notes({
  items: all,
  config,
  now,
  preview,
  finger,
}: {
  items: Waiting[];
  config: LockConfig;
  now: number;
  preview: boolean;
  finger: ListTouch;
}) {
  const [expanded, setExpanded] = useState(false);
  // Cleared here: gone at once, while Android removes them (the list is read again when it does).
  const [cleared, setCleared] = useState<ReadonlySet<string>>(() => new Set());
  // Remembered by key and post time: the same chat posting a new message again comes back as a new card.
  const stamp = (n: Waiting) => `${n.key}|${n.postTime}`;
  const items = useMemo(() => all.filter((n) => !cleared.has(stamp(n))), [all, cleared]);
  const clearKeys = useCallback((list: Waiting[]) => {
    setCleared((prev) => new Set([...prev, ...list.map(stamp)]));
    for (const n of list) {
      try {
        LauncherKit?.dismissNotification?.(n.key);
      } catch {
        // the listener is reconnecting; the card stays hidden until the list is read again
      }
    }
  }, []);
  if (config.privacy === 'none' || items.length === 0) return null;
  const clears = !preview && !!LauncherKit?.supportsNotificationActions?.();
  const dark = config.shade;
  // Unlocks, then opens that notification. Android's side asks for the unlock itself.
  const open = (n?: Waiting) => {
    if (preview) return;
    tap();
    let opened = false;
    try {
      opened = !!(n && LauncherKit?.openNotification?.(n.key));
    } catch (e) {
      noted('LockScreen')(e);
    }
    if (!opened) unlock();
  };
  const hidden = config.privacy === 'hide';
  const stacks = stacksOf(items);
  const header = clears && (
    <View style={styles.noteHead}>
      <Text style={styles.noteHeadText}>
        Notifications · {items.length}
      </Text>
      <Pressable
        onPress={() => {
          tap();
          clearKeys(items);
        }}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel="Clear all notifications"
      >
        <View style={styles.clearChip}>
          <Text style={styles.clearChipText}>Clear all</Text>
          <Ionicons name="close" size={14} color="#fff" />
        </View>
      </Pressable>
    </View>
  );

  if (config.notes === 'count' && !expanded) {
    return (
      <Pressable
        onPress={() => {
          tap();
          setExpanded(true);
        }}
        style={{ alignSelf: 'center' }}
        accessibilityRole="button"
        accessibilityLabel={`${items.length} notifications. Tap to show`}
      >
        <Card dark={dark} style={styles.countPill}>
          <Ionicons name="notifications" size={15} color="#fff" />
          <Text style={styles.countText}>
            {items.length} {items.length === 1 ? 'notification' : 'notifications'}
          </Text>
        </Card>
      </Pressable>
    );
  }

  if (config.notes === 'list') {
    return (
      <View style={styles.notes}>
        {header}
        <CardList finger={finger}>
          {items.map((n) => (
            <SwipeAway key={n.key} enabled={clears} onClear={() => clearKeys([n])}>
              <Pressable onPress={() => open(n)} accessibilityLabel={hidden ? `${n.appLabel} notification` : `${n.appLabel}: ${n.title}`}>
                <Card dark={dark} style={styles.note}>
                  <AppBadge packageName={n.packageName} size={34} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.noteTitle} numberOfLines={1}>
                      {hidden ? n.appLabel : n.title || n.appLabel}
                    </Text>
                    <Text style={styles.noteSub} numberOfLines={hidden ? 1 : 2}>
                      {hidden ? 'Notification' : n.text || n.appLabel}
                    </Text>
                  </View>
                  <Text style={styles.noteWhen}>{ago(n.postTime, now)}</Text>
                </Card>
              </Pressable>
            </SwipeAway>
          ))}
        </CardList>
      </View>
    );
  }

  return (
    <View style={styles.notes}>
      {header}
      <CardList finger={finger}>
        {stacks.map((s) => {
          const newest = items.find((n) => n.packageName === s.packageName);
          return (
            <SwipeAway
              key={s.packageName}
              enabled={clears}
              onClear={() => clearKeys(items.filter((n) => n.packageName === s.packageName))}
            >
              <Pressable onPress={() => open(newest)} accessibilityLabel={`${s.appLabel}, ${s.count} notifications`}>
                <Card dark={dark} style={styles.note}>
                  <AppBadge packageName={s.packageName} size={36} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.noteTitle} numberOfLines={1}>
                      {s.appLabel} · {s.count} {s.count === 1 ? 'notification' : 'notifications'}
                    </Text>
                    <Text style={styles.noteSub} numberOfLines={1}>
                      {hidden ? 'Unlock to see them' : newest?.title || newest?.text || 'Unlock to see them'}
                    </Text>
                  </View>
                  <Text style={styles.noteWhen}>{ago(s.latest, now)}</Text>
                </Card>
                {s.count > 1 && <View style={[styles.peek, dark && { backgroundColor: 'rgba(12,12,20,0.4)' }]} />}
              </Pressable>
            </SwipeAway>
          );
        })}
        {config.notes === 'count' && (
          <Pressable onPress={() => setExpanded(false)} accessibilityRole="button" accessibilityLabel="Show fewer notifications" hitSlop={10} style={{ alignSelf: 'center' }}>
            <Text style={styles.more}>Show less</Text>
          </Pressable>
        )}
      </CardList>
    </View>
  );
}

function CornerButton({
  kind,
  on,
  onPress,
  preview,
}: {
  kind: LockButton;
  on?: boolean;
  onPress: () => void;
  preview: boolean;
}) {
  if (kind === 'none') return <View style={{ width: 56 }} />;
  const def = BUTTONS.find((b) => b.id === kind)!;
  return (
    <Pressable
      disabled={preview}
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityLabel={def.label}
      style={({ pressed }) => [
        styles.corner,
        on && styles.cornerOn,
        pressed && { transform: [{ scale: 0.9 }] },
      ]}
    >
      <Ionicons name={def.icon as keyof typeof Ionicons.glyphMap} size={22} color={on ? '#000000' : '#FFFFFF'} />
    </Pressable>
  );
}

/** The padlock. Tap it to unlock. */
function Padlock({ onPress }: { onPress?: () => void }) {
  const lock = <Ionicons name="lock-closed" size={15} color="rgba(255,255,255,0.9)" />;
  // In the editor's preview it is only a picture: there is nothing to unlock.
  if (!onPress) return <View style={{ alignSelf: 'center' }}>{lock}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Locked. Tap to unlock with your face, fingerprint or PIN"
      hitSlop={14}
      onPress={onPress}
      style={{ alignSelf: 'center' }}
    >
      {lock}
    </Pressable>
  );
}

/**
 * The "Swipe up to unlock" hint, for the first few times the lock screen is shown (a count kept in the settings),
 * then never again.
 */
const HINT_TIMES = 8;
function useUnlockHint(enabled: boolean): boolean {
  const [count, setCount] = useState(() => {
    try {
      return Number(LauncherKit?.getSetting('lockHintCount') ?? 0) || 0;
    } catch {
      return HINT_TIMES;
    }
  });
  useEffect(() => {
    if (!enabled) return;
    const bump = () => {
      try {
        const n = (Number(LauncherKit?.getSetting('lockHintCount') ?? 0) || 0) + 1;
        LauncherKit?.setSetting('lockHintCount', String(n));
        setCount(n);
      } catch {
        // older build: no hint
      }
    };
    bump();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && bump());
    return () => sub.remove();
  }, [enabled]);
  return enabled && count <= HINT_TIMES;
}

/** Whether the finger has just gone past the unlock point (one haptic tap each time it does). */
class Crossing {
  private over = false;
  cross(over: boolean): boolean {
    const now = over && !this.over;
    this.over = over;
    return now;
  }
  reset() {
    this.over = false;
  }
}

function camera() {
  try {
    LauncherKit?.openCamera();
  } catch (e) {
    noted('LockScreen')(e);
  }
}

/** The background: the chosen picture, a chosen set of colours, or the home screen's own. */
export function wallpaperOf(config: LockConfig) {
  let home = THEMES.original.home;
  try {
    home = THEMES[readThemeId(JSON.parse(LauncherKit?.getSetting('launcherSettings') || '{}').theme)].home;
  } catch (e) {
    noted('LockScreen')(e);
  }
  const chosen = WALLPAPERS.find((w) => w.id === config.wallpaper);
  return {
    image: chosen?.image,
    colors: chosen?.colors ?? home,
    photo: config.wallpaper === 'photo' ? config.photo : '',
  };
}

type Props = {
  config: LockConfig;
  preview?: boolean;
  selected?: LockRegion | null;
  onRegion?: (r: LockRegion) => void;
};

/** The lock screen, and its picture in the editor. The phone's large-text setting may grow the words only so far:
 * the page has no room to scroll. */
export function LockScreen(props: Props) {
  return (
    <TextCap.Provider value={CARD_TEXT_CAP}>
      <LockPage {...props} />
    </TextCap.Provider>
  );
}

function LockPage({
  config,
  preview = false,
  selected,
  onRegion,
}: Props) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const minute = useMinute();
  const now = minute;
  const items = useWaiting(config.privacy !== 'none' || config.widgets.includes('unread'));
  const status = useLockStatus();
  const [torch, setTorch] = useState(false);
  const weatherState = useWeather(config.info === 'weather' || config.widgets.includes('weather')).state;
  const weather = weatherState.kind === 'ready' ? weatherState.weather : null;
  const next = useNextEvent(config.info === 'event' || config.widgets.includes('event'));
  const event = next.state.kind === 'ready' ? next.state.event : null;
  const buds = useBuds(minute);

  const music = useNowPlaying(config.media);
  // Music or notifications waiting: the Tall clock makes room for them, as there is not space for both.
  const busy = !preview && ((config.media && !!(music.playing?.playing || music.playing?.title)) || (config.privacy !== 'none' && items.length > 0));
  const reduce = reduceMotion();
  const hintShown = useUnlockHint(!preview);
  const background = wallpaperOf(config);

  // Swipe up: the page follows the finger, the wallpaper zooms in, then Android's unlock takes over.
  // Swipe left: the camera.
  const [lift] = useState(() => new Animated.Value(0));
  const [gesture] = useState(() => new Crossing());
  const [finger] = useState(() => new ListTouch());
  const settleBack = useCallback(() => {
    gesture.reset();
    Animated.spring(lift, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start();
  }, [lift, gesture]);
  const threshold = height * 0.18;
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) =>
          !preview && ((g.dy < -8 && Math.abs(g.dy) > Math.abs(g.dx) && !finger.holds()) || (g.dx < -14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5)),
        onPanResponderMove: (_e, g) => {
          if (Math.abs(g.dx) > Math.abs(g.dy)) return;
          lift.setValue(Math.min(0, g.dy));
          if (gesture.cross(g.dy < -threshold)) tap();
        },
        onPanResponderRelease: (_e, g) => {
          if (Math.abs(g.dx) > Math.abs(g.dy) && g.dx < -width * 0.25) {
            tap();
            settleBack();
            camera();
            return;
          }
          if (g.dy < -threshold || g.vy < -0.6) {
            Animated.timing(lift, { toValue: -height * 0.35, duration: 160, useNativeDriver: true }).start();
            unlock();
            // Back down if the fingerprint, face or PIN prompt was cancelled (the page stays then).
            setTimeout(settleBack, 900);
          } else {
            settleBack();
          }
        },
        onPanResponderTerminate: settleBack,
      }),
    [height, width, lift, settleBack, threshold, preview, gesture, finger],
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && lift.setValue(0));
    return () => sub.remove();
  }, [lift]);

  const fade = lift.interpolate({ inputRange: [-height * 0.35, 0], outputRange: [0, 1], extrapolate: 'clamp' });
  // "Remove animations" in Android's settings: no zoom of the wallpaper while swiping up.
  const zoom = lift.interpolate({ inputRange: [-height * 0.35, 0], outputRange: [reduce ? 1 : 1.12, 1], extrapolate: 'clamp' });
  const hour = now.getHours();
  const night = hour >= 20 || hour < 6;
  // Night or on the charger: a smaller, darker clock with the charge and the next alarm under it.
  const glance = config.glance && !preview && (night || !!status?.charging);
  const dim = config.dim + (config.nightDim && night ? 0.28 : 0) + (glance ? 0.1 : 0);
  const date = now.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  const stale = weather && weatherAge(weather.at, now.getTime());
  const extra =
    config.info === 'weather' && weather
      ? `  ·  ${describeWeather(weather.code).label} ${weather.temp}°${stale ? ` (${stale})` : ''}`
      : config.info === 'event' && event
        ? `  ·  ${eventWhen(event, now).line}`
        : '';
  const look: ClockLook = {
    style: config.style,
    font: config.font,
    color: config.color,
    finish: config.finish,
    clarity: config.clarity,
    weight: config.weight,
    size: glance ? Math.min(config.clockSize, 110) : config.clockSize,
  };
  const clockTop = config.position === 'middle' ? height * 0.12 : config.position === 'lower' ? height * 0.24 : 6;
  // The clock rises a little faster than the page on the swipe up, for depth.
  const clockLift = lift.interpolate({ inputRange: [-height, 0], outputRange: [reduce ? 0 : -height * 0.15, 0], extrapolate: 'clamp' });
  const infoLine = (
    <Text style={styles.info} numberOfLines={1}>
      {date}
      {extra}
    </Text>
  );
  const clock = (
    <LockClock
      now={now}
      format={(d) => clockText(d, config)}
      look={look}
      maxWidth={width - 40}
      maxHeight={height * (busy ? 0.2 : 0.4)}
    />
  );
  const ctx: WidgetCtx = {
    now,
    weather,
    // The lock screen can't ask for location: say where to set it up instead of a bare "Weather".
    weatherNote:
      {
        'needs-permission': 'Allow on home',
        loading: 'Loading…',
        'no-location': 'No location',
        error: 'Offline',
        unavailable: 'Weather',
        ready: 'Weather',
      }[weatherState.kind] ?? 'Weather',
    battery: status?.battery ?? null,
    charging: !!status?.charging,
    buds,
    event,
    worldZone: config.worldZone,
    unread: items.length,
  };

  const widgetRow = (
    <Region preview={preview} id="widgets" selected={selected} onRegion={onRegion} style={styles.widgetsArea}>
      <View style={styles.widgets}>
        {config.widgets.length === 0 && preview ? (
          <Text style={styles.more}>Tap to add widgets</Text>
        ) : (
          config.widgets.map((w) => <WidgetTile key={w} id={w} ctx={ctx} />)
        )}
      </View>
    </Region>
  );

  const glanceLine = status?.charging ? `⚡ Charging${status.battery != null ? ` · ${status.battery}%` : ''}` : '';

  // Another app opens behind Android's lock: ask to unlock, so that it can be seen.
  const open = (app: Promise<unknown>) => {
    app.catch(noted('LockScreen'));
    unlock();
  };
  const press = (kind: LockButton) => {
    switch (kind) {
      case 'torch':
        try {
          setTorch(!!LauncherKit?.toggleTorch());
        } catch {
          // no torch
        }
        break;
      case 'camera':
        camera();
        break;
      case 'timer':
        open(launchIntent('android.intent.action.SHOW_TIMERS'));
        break;
      case 'calculator':
        open(launchIntent('android.intent.action.MAIN', { category: 'android.intent.category.APP_CALCULATOR', flags: 0x10000000 }));
        break;
      case 'lens':
        // Google Lens when this phone has it; otherwise the camera, which reads QR codes on most phones.
        (LauncherKit?.getInstalledAppsAsync() ?? Promise.resolve([]))
          .then((list) => {
            if (!list.some((a) => a.packageName === 'com.google.ar.lens')) return camera();
            openApp('com.google.ar.lens', { anyway: true });
            unlock();
          })
          .catch(noted('LockScreen'));
        break;
      case 'recorder':
        open(launchIntent('android.provider.MediaStore.RECORD_SOUND'));
        break;
    }
  };
  const isOn = (kind: LockButton) => kind === 'torch' && torch;

  return (
    <View style={StyleSheet.absoluteFill} {...(preview ? {} : pan.panHandlers)}>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: zoom }] }]}>
        {background.photo || background.image ? (
          <Image source={background.photo ? { uri: background.photo } : background.image} style={styles.wallpaper} resizeMode="cover" />
        ) : (
          <LinearGradient colors={background.colors} style={StyleSheet.absoluteFill} />
        )}
      </Animated.View>
      <LinearGradient colors={['rgba(0,0,0,0.25)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.35)']} style={StyleSheet.absoluteFill} />
      {dim > 0 && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(0,0,0,${Math.min(0.7, dim)})` }]} />}

      <Animated.View
        style={[
          styles.page,
          { paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 12) + BUTTONS_HEIGHT, opacity: fade, transform: [{ translateY: lift }] },
        ]}
      >
        <Pressable
          onLongPress={preview ? undefined : customize}
          delayLongPress={600}
          accessibilityHint="Touch and hold to customize the lock screen"
        >
          <Padlock onPress={preview ? undefined : unlock} />
          <Region preview={preview} id="clock" selected={selected} onRegion={onRegion} style={[styles.clockArea, { marginTop: clockTop }]}>
            <Animated.View style={{ transform: [{ translateY: clockLift }] }}>
              {config.style === 'compact' ? (
                <View style={styles.compact} accessible accessibilityRole="header">
                  <Text style={styles.compactTime}>{clockText(now, config)}</Text>
                  {config.date !== 'hidden' && infoLine}
                </View>
              ) : (
                <>
                  {config.date === 'above' && infoLine}
                  {clock}
                  {config.date === 'below' && infoLine}
                </>
              )}
            </Animated.View>
          </Region>
        </Pressable>
        {glance && !!glanceLine && <Text style={styles.glance}>{glanceLine}</Text>}
        {widgetRow}
        <View style={styles.rest}>
          {config.media && <NowPlayingCard music={music} dark={config.shade} big={config.bigMedia} />}
            <Region preview={preview} id="notes" selected={selected} onRegion={onRegion} style={styles.shrink}>
              {preview && (config.privacy === 'none' || items.length === 0) ? (
                <Text style={[styles.more, { paddingVertical: 10 }]}>
                  {config.privacy === 'none' ? 'Notifications: off' : 'Notifications show here'}
                </Text>
              ) : (
                <Notes items={items} config={config} now={now.getTime()} preview={preview} finger={finger} />
              )}
            </Region>
        </View>
      </Animated.View>

      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 12) }]} pointerEvents="box-none">
        <Region preview={preview} id="buttons" selected={selected} onRegion={onRegion} style={styles.corners}>
          <View style={styles.cornersRow} pointerEvents="box-none">
            <CornerButton kind={config.left} on={isOn(config.left)} onPress={() => press(config.left)} preview={preview} />
            <CornerButton kind={config.right} on={isOn(config.right)} onPress={() => press(config.right)} preview={preview} />
          </View>
        </Region>
      </View>
      {hintShown && (
        <View pointerEvents="none" style={[styles.hint, { bottom: Math.max(insets.bottom, 12) + 20 }]}>
          <Ionicons name="chevron-up" size={16} color="rgba(255,255,255,0.92)" />
          <Text style={styles.hintText}>Swipe up to unlock</Text>
        </View>
      )}
      {!preview && <EmergencyCard top={insets.top + 2} onDialPad={unlock} />}
    </View>
  );
}

/** The screen Android shows when the phone is woken (native LockScreenActivity, component "lockscreen"). */
export default function LockScreenRoot() {
  const [config, setConfig] = useState(loadLock);
  useEffect(lockScreenShown, []);
  // A screen left behind by Home comes back as it was: read the settings again, in case they were changed.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setConfig(loadLock()));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <View style={styles.fill}>
        <LockScreen config={config} />
      </View>
    </SafeAreaProvider>
  );
}

/** If the design cannot be drawn, never stand in the way: a plain screen that opens the phone. */
export const lockFallback = () => (
  <Pressable accessibilityRole="button" onPress={unlock} style={[styles.fill, styles.broken]}>
    <Text style={styles.hintText}>Tap to open</Text>
  </Pressable>
);

/** The corner buttons with the space round them, which the page stays clear of. */
const BUTTONS_HEIGHT = 80;

/** The lit edge of a glass button. */
const GLASS = 'inset 0px 1px 0px rgba(255,255,255,0.45), inset 0px 0px 0px 1px rgba(255,255,255,0.14)';

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000000' },
  broken: { alignItems: 'center', justifyContent: 'center' },
  page: { flex: 1, paddingHorizontal: 14 },
  rest: { flex: 1 },
  clockArea: { marginTop: 6, paddingVertical: 2 },
  info: { color: 'rgba(255,255,255,0.95)', fontSize: 17, fontWeight: '600', textAlign: 'center', paddingHorizontal: 12 },
  widgetsArea: { marginTop: 8, marginBottom: 12, paddingVertical: 2 },
  widgets: { flexDirection: 'row', gap: 8, paddingHorizontal: 10, justifyContent: 'center', minHeight: 40, alignItems: 'center' },
  widget: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  widgetBig: { color: '#fff', fontSize: 14, fontWeight: '700' },
  widgetSmall: { color: 'rgba(255,255,255,0.88)', fontSize: 9.5 },
  weather: { flex: 1, alignItems: 'flex-start', paddingLeft: 6 },
  weatherBig: { color: '#fff', fontSize: 24, fontWeight: '600' },
  weatherSmall: { color: 'rgba(255,255,255,0.92)', fontSize: 12.5 },
  weatherRange: { color: 'rgba(255,255,255,0.78)', fontSize: 11.5 },
  ring: { position: 'absolute', left: 3, top: 3, width: 54, height: 54, borderRadius: 27, borderWidth: 3.5, borderColor: 'rgba(255,255,255,0.28)' },
  ringHalf: { position: 'absolute', top: -3.5, width: 27, height: 54, overflow: 'hidden' },
  ringArc: { position: 'absolute', top: 0, width: 54, height: 54, borderRadius: 27, borderWidth: 3.5, borderColor: 'transparent' },
  wallpaper: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' },
  card: {
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  cardDark: { backgroundColor: 'rgba(12,12,20,0.62)', borderColor: 'rgba(255,255,255,0.12)' },
  region: { borderWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.55)', borderRadius: 18 },
  regionOn: { borderColor: '#0A84FF', backgroundColor: 'rgba(10,132,255,0.10)' },
  media: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, height: 76, marginBottom: 10, borderRadius: 26 },
  art: { width: 50, height: 50, borderRadius: 10 },
  artBig: { width: 60, height: 60, borderRadius: 14 },
  mediaBig: { padding: 14, gap: 10, marginBottom: 10, borderRadius: 30 },
  mediaAbout: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mediaControls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  compact: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    marginHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.14)',
    boxShadow: 'inset 0px 0px 0px 1px rgba(255,255,255,0.22)',
  },
  compactTime: { color: '#fff', fontSize: 17, fontWeight: '800' },
  artEmpty: { backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  liveTitle: { color: '#fff', fontSize: 14, fontWeight: '600' },
  liveSub: { color: 'rgba(200,210,235,0.9)', fontSize: 12, marginTop: 1 },
  liveValue: { color: '#fff', fontSize: 20, fontWeight: '700' },
  notes: { gap: 8, flexShrink: 1 },
  shrink: { flexShrink: 1 },
  // Out to the screen's edges, so that a card swiped away is not cut off short of them.
  cardScroll: { flexGrow: 0, marginHorizontal: -14 },
  cards: { gap: 8, paddingHorizontal: 14 },
  noteHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6, marginBottom: 2 },
  noteHeadText: { color: '#fff', fontSize: 12.5, fontWeight: '700' },
  clearChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 13, paddingVertical: 7, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.18)', boxShadow: GLASS },
  clearChipText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  hint: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  hintText: { color: 'rgba(255,255,255,0.92)', fontSize: 12, fontWeight: '600', textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 4 },
  glance: { color: 'rgba(255,255,255,0.9)', fontSize: 13, textAlign: 'center', marginTop: 8 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 13, paddingVertical: 11 },
  noteTitle: { color: '#fff', fontSize: 14, fontWeight: '600' },
  noteSub: { color: 'rgba(220,228,245,0.92)', fontSize: 12.5, marginTop: 1 },
  noteWhen: { color: 'rgba(205,214,235,0.9)', fontSize: 11, alignSelf: 'flex-start' },
  peek: { height: 9, marginHorizontal: 12, borderBottomLeftRadius: 16, borderBottomRightRadius: 16, backgroundColor: 'rgba(255,255,255,0.1)' },
  more: { color: 'rgba(255,255,255,0.75)', fontSize: 12, textAlign: 'center' },
  countPill: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 20 },
  countText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  corners: { alignSelf: 'stretch', marginHorizontal: 26, marginBottom: 10 },
  cornersRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 2 },
  corner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.18)',
    boxShadow: GLASS,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cornerOn: { backgroundColor: '#FFFFFF' },
});
