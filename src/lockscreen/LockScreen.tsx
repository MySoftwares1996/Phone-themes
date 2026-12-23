import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Animated,
  AppState,
  Image,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { mdDark as md, useLightScheme } from '../pixel/md';
import { LauncherKit, type AppNotification } from '../../modules/launcher-kit';
import { ChargeOnPlugIn } from '../components/ChargeAnimation';
import { IncomingCallCard, useRingingCall } from './IncomingCall';
import { openApp, useAppIcon } from '../components/InstalledAppIcon';
import { haptic as tap } from '../haptics';
import { every, onNotificationsChanged, onStatusChanged } from '../hooks/changeEvents';
import { useMinute } from '../hooks/useMinute';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { launchIntent } from '../launch';
import { useMutedApps } from '../notifyMute';
import { resolveWallpapers } from '../theme/wallpapers';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { describeWeather, useNextEvent, useNowPlaying, useWeather } from '../widgets/useWidgetData';
import { CITIES, cityTime } from '../widgets/widgets';
import { BUTTONS, clockText, COLORS, type LockButton, type LockConfig, type LockWidget, type WidgetTiles } from './config';
import { LockClock, mix, type ClockLook } from './LockClock';
import { noted } from '../support/errorLog';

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
    LauncherKit?.setSetting('openLockEditor', String(Date.now()));
  } catch {
    // older build
  }
  tap('long');
  // The home screen comes up behind Android's unlock and opens the editor when it is shown.
  launchIntent('android.intent.action.MAIN', { category: 'android.intent.category.HOME', flags: 0x10000000 }).catch(noted('LockScreen'));
  unlock();
}

/** Battery, charging, torch and Do Not Disturb, read when the phone says they changed. */
function useLockStatus() {
  const read = () => {
    try {
      const s = LauncherKit?.getControlStatus?.();
      return s ? { battery: s.batteryLevel, charging: s.charging, torch: s.torch, dnd: s.doNotDisturb } : null;
    } catch {
      return null;
    }
  };
  const [status, setStatus] = useState(read);
  useEffect(() => {
    const refresh = () => AppState.currentState === 'active' && setStatus(read());
    const id = setInterval(refresh, every(10000, 30000));
    const off = onStatusChanged(refresh);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setStatus(read()));
    return () => {
      clearInterval(id);
      off();
      sub.remove();
    };
  }, []);
  return [status, () => setStatus(read())] as const;
}

/** A reading from a function only newer builds have (next alarm, earbud battery), refreshed each minute. */
function useOptional<T>(fn: () => T | null | undefined, now: Date): T | null {
  return useMemo(() => {
    try {
      return fn() ?? null;
    } catch {
      return null;
    }
    // Read again on the minute.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);
}

/** Waiting notifications (not ongoing ones, not muted apps), newest first. */
function useWaiting(enabled: boolean, now: Date): AppNotification[] {
  const [items, setItems] = useState<AppNotification[]>([]);
  const muted = useMutedApps();
  useEffect(() => {
    if (!LauncherKit || !enabled) return;
    let version = -1;
    const read = () => {
      try {
        if (AppState.currentState !== 'active' || !LauncherKit?.hasNotificationAccess()) return;
        const v = LauncherKit.getNotificationsVersion();
        if (v === version) return;
        version = v;
        const light = LauncherKit.getNotificationsLight?.();
        const list: AppNotification[] = Array.isArray(light) ? light : LauncherKit.getNotifications();
        setItems(
          list
            .filter((n) => !n.ongoing && n.category !== 'transport' && n.category !== 'call')
            .sort((a, b) => b.postTime - a.postTime),
        );
      } catch {
        // the listener is reconnecting; read again next time
      }
    };
    read();
    const id = setInterval(read, every(4000, 15000));
    const off = onNotificationsChanged(read);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        version = -1;
        read();
      }
    });
    return () => {
      clearInterval(id);
      off();
      sub.remove();
    };
  }, [enabled]);
  // Muted apps stay off until their time is up (checked each minute; a mute or unmute shows at once).
  return useMemo(() => items.filter((n) => !((muted[n.packageName] ?? 0) > now.getTime())), [items, muted, now]);
}

type Stack = { packageName: string; appLabel: string; count: number; latest: number };

function stacksOf(items: AppNotification[]): Stack[] {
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

const timeOf = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

function AppBadge({ packageName, size }: { packageName: string; size: number }) {
  const uri = useAppIcon(packageName, 'colorful', '#FFFFFF', 0.24);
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
      <View pointerEvents="none">{children}</View>
    </Pressable>
  );
}

function WidgetTile({ id, ctx }: { id: LockWidget; ctx: WidgetCtx }) {
  let big: string;
  let small: string;
  let icon: keyof typeof Ionicons.glyphMap | null = null;
  switch (id) {
    case 'weather':
      if (ctx.weather) {
        big = `${ctx.weather.temp}°`;
        small = describeWeather(ctx.weather.code).label;
      } else {
        icon = 'partly-sunny';
        big = '';
        small = ctx.weatherNote;
      }
      break;
    case 'battery':
      big = ctx.battery == null ? '–' : `${ctx.battery}%`;
      small = ctx.charging ? 'Charging' : 'Phone';
      break;
    case 'buds':
      big = ctx.buds == null ? '–' : `${ctx.buds}%`;
      small = 'Earbuds';
      break;
    case 'event':
      big = ctx.event ? timeOf(ctx.event).replace(/\s?[AP]M$/i, '') : String(ctx.now.getDate());
      small = ctx.event ? 'Next event' : 'No events';
      break;
    case 'alarm':
      big = ctx.alarm ? timeOf(ctx.alarm).replace(/\s?[AP]M$/i, '') : '–';
      small = ctx.alarm ? 'Alarm' : 'No alarm';
      break;
    case 'world': {
      const city = CITIES.find((c) => c.zone === ctx.worldZone) ?? CITIES[1];
      big = cityTime(ctx.now, city.zone).time.replace(/\s?[AP]M$/i, '');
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
  const Shell = ctx.tiles === 'solid' ? Card : TileBox;
  return (
    <Shell style={[styles.widget, tileStyle(ctx.tiles, ctx.tint)]}>
      {icon ? <Ionicons name={icon} size={20} color="#fff" /> : <Text style={styles.widgetBig}>{big}</Text>}
      <Text style={styles.widgetSmall} numberOfLines={1}>
        {small}
      </Text>
      {id === 'battery' && ctx.battery != null && (
        <View style={styles.widgetBar}>
          <View
            style={{
              width: `${ctx.battery}%`,
              height: '100%',
              backgroundColor: ctx.charging || ctx.battery > 20 ? '#30D158' : '#FF453A',
            }}
          />
        </View>
      )}
    </Shell>
  );
}

/** A tile that is not the phone's own card: frosted glass, tinted by the clock colour, or no card at all. */
function TileBox({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={style}>{children}</View>;
}

function tileStyle(tiles: WidgetTiles, tint: string): ViewStyle {
  switch (tiles) {
    case 'glass':
      return { borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.3)' };
    case 'tint':
      return { borderRadius: 22, backgroundColor: tint };
    case 'plain':
      return { backgroundColor: 'transparent' };
    default:
      return {};
  }
}

/** The Terminal look's facts: one short lowercase line each, only for what is known. */
export function terminalLines(ctx: Pick<WidgetCtx, 'weather' | 'battery' | 'charging' | 'event' | 'unread'>, date: string, weatherLabel: string | null): string[] {
  const lines = [`date ${date.toLowerCase().replace(/,/g, '')}`];
  if (ctx.weather) lines.push(`weather ${weatherLabel ?? ''} ${ctx.weather.temp}°`.replace(/\s+/g, ' ').trim());
  if (ctx.battery != null) lines.push(`battery ${ctx.battery}%${ctx.charging ? ' (charging)' : ''}`);
  if (ctx.event) lines.push(`next ${timeOf(ctx.event).toLowerCase()}`);
  lines.push(`unread ${ctx.unread}`);
  return lines;
}

type WidgetCtx = {
  tiles: WidgetTiles;
  /** The clock colour as a soft fill, for tinted tiles. */
  tint: string;
  now: Date;
  weather: { temp: number; code: number } | null;
  /** Why there is no weather yet, in two words. */
  weatherNote: string;
  battery: number | null;
  charging: boolean;
  buds: number | null;
  event: number | null;
  alarm: number | null;
  worldZone: string;
  unread: number;
};

function NowPlayingCard({ dark }: { dark: boolean }) {
  const music = useNowPlaying(true);
  const p = music.playing;
  if (!p) return null;
  return (
    <Card dark style={[styles.media, !dark && { backgroundColor: 'rgba(12,12,20,0.5)' }]}>
      {p.art ? (
        <Image source={{ uri: p.art }} style={styles.art} />
      ) : (
        <View style={[styles.art, styles.artEmpty]}>
          <Ionicons name="musical-notes" size={22} color="#fff" />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={styles.liveTitle} numberOfLines={1}>{p.title || 'Playing'}</Text>
        {!!p.artist && <Text style={styles.liveSub} numberOfLines={1}>{p.artist}</Text>}
      </View>
      {(['previous', p.playing ? 'pause' : 'play', 'next'] as const).map((a) => (
        <Pressable
          key={a}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={a}
          onPress={() => {
            tap('light');
            music.control(a);
          }}
          style={{ paddingHorizontal: 6 }}
        >
          <Ionicons
            name={a === 'previous' ? 'play-skip-back' : a === 'next' ? 'play-skip-forward' : a === 'pause' ? 'pause' : 'play'}
            size={a === 'pause' || a === 'play' ? 26 : 20}
            color="#fff"
          />
        </Pressable>
      ))}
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
            tap('medium');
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

function Notes({
  items: all,
  config,
  now,
  preview,
}: {
  items: AppNotification[];
  config: LockConfig;
  now: number;
  preview: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  // Cleared here: gone at once, while Android removes them (the list is read again when it does).
  const [cleared, setCleared] = useState<ReadonlySet<string>>(() => new Set());
  // Remembered by key and post time: the same chat posting a new message again comes back as a new card.
  const stamp = (n: AppNotification) => `${n.key}|${n.postTime}`;
  const items = useMemo(() => all.filter((n) => !cleared.has(stamp(n))), [all, cleared]);
  const clearKeys = useCallback((list: AppNotification[]) => {
    setCleared((prev) => new Set([...prev, ...list.map(stamp)]));
    for (const n of list) {
      try {
        LauncherKit?.dismissNotification(n.key);
      } catch {
        // the listener is reconnecting; the card stays hidden until the list is read again
      }
    }
  }, []);
  if (config.privacy === 'none' || items.length === 0) return null;
  const dark = config.shade;
  const open = () => {
    if (preview) return;
    tap();
    unlock();
  };
  const hidden = config.privacy === 'hide';
  const stacks = stacksOf(items);
  const header = !preview && (
    <View style={styles.noteHead}>
      <Text style={styles.noteHeadText}>
        Notifications · {items.length}
      </Text>
      <Pressable
        onPress={() => {
          tap('medium');
          clearKeys(items);
        }}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel="Clear all notifications"
      >
        <Card dark={dark} style={styles.clearChip}>
          <Text style={styles.clearChipText}>Clear all</Text>
          <Ionicons name="close" size={14} color="#fff" />
        </Card>
      </Pressable>
    </View>
  );

  if (config.notes === 'count' && !expanded) {
    return (
      <Pressable
        onPress={() => {
          tap('select');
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
    const shown = items.slice(0, 4);
    const more = items.length - shown.length;
    return (
      <View style={styles.notes}>
        {header}
        {shown.map((n) => (
          <SwipeAway key={n.key} enabled={!preview} onClear={() => clearKeys([n])}>
            <Pressable onPress={open} accessibilityLabel={hidden ? `${n.appLabel} notification` : `${n.appLabel}: ${n.title}`}>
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
        {more > 0 && <Text style={styles.more}>+{more} more</Text>}
      </View>
    );
  }

  // The newest two apps in full, the rest folded behind "+N more".
  const shown = stacks.slice(0, 2);
  const more = stacks.length - shown.length;
  return (
    <View style={styles.notes}>
      {header}
      {shown.map((s) => {
        const newest = items.find((n) => n.packageName === s.packageName);
        return (
          <SwipeAway
            key={s.packageName}
            enabled={!preview}
            onClear={() => clearKeys(items.filter((n) => n.packageName === s.packageName))}
          >
            <Pressable onPress={open} accessibilityLabel={`${s.appLabel}, ${s.count} notifications`}>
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
      {more > 0 && <Text style={styles.more}>+{more} more {more === 1 ? 'app' : 'apps'}</Text>}
      {config.notes === 'count' && (
        <Pressable onPress={() => setExpanded(false)} accessibilityRole="button" accessibilityLabel="Show fewer notifications" hitSlop={10} style={{ alignSelf: 'center' }}>
          <Text style={styles.more}>Show less</Text>
        </Pressable>
      )}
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
        tap('medium');
        onPress();
      }}
      accessibilityLabel={def.label}
      style={({ pressed }) => [
        styles.corner,
        // Tonal circles, the primary colour while on (torch lit).
        { width: 56, height: 56, borderRadius: 28, borderWidth: 0, backgroundColor: on ? md.primary : md.surfaceContainerHigh },
        pressed && { transform: [{ scale: 0.9 }] },
      ]}
    >
      <Ionicons
        name={def.icon as keyof typeof Ionicons.glyphMap}
        size={22}
        color={on ? md.onPrimary : md.onSurface}
      />
    </Pressable>
  );
}

/**
 * Whether the phone is still locked, as Android sees it: a recognised face or fingerprint (or a trusted place or
 * device) opens it while this screen is still up. Read often for the first seconds after waking, then rarely.
 * Builds without the check report "unknown" and the padlock just stays closed.
 */
function useLockState(enabled: boolean): 'unknown' | 'locked' | 'open' {
  const read = (): 'unknown' | 'locked' | 'open' => {
    try {
      const s = LauncherKit?.getLockState?.();
      if (!s) return 'unknown';
      return s.secure && s.locked ? 'locked' : 'open';
    } catch {
      return 'unknown';
    }
  };
  const [state, setState] = useState(read);
  useEffect(() => {
    if (!enabled || !LauncherKit?.getLockState) return;
    let since = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Every 0.6 s for 15 s after waking (when a face is looked for), then every 3 s; nothing while away.
    const loop = () => {
      if (AppState.currentState === 'active') setState(read());
      timer = setTimeout(loop, Date.now() - since < 15000 ? 600 : 3000);
    };
    timer = setTimeout(loop, 600);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        since = Date.now();
        setState(read());
      }
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [enabled]);
  return state;
}

/** The padlock: springs open with a tap felt in the hand once Android recognises the owner. Tap it to unlock. */
function Padlock({ open, onPress }: { open: boolean; onPress: () => void }) {
  const [pop] = useState(() => new Animated.Value(1));
  const [was, setWas] = useState(open);
  if (was !== open) {
    setWas(open);
    if (open) {
      tap('select');
      pop.setValue(0.6);
      Animated.spring(pop, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 14 }).start();
    }
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={open ? 'Unlocked. Swipe up to open' : 'Locked. Tap to unlock with your face, fingerprint or PIN'}
      hitSlop={14}
      onPress={onPress}
      style={{ alignSelf: 'center' }}
    >
      <Animated.View style={{ transform: [{ scale: pop }] }}>
        <Ionicons name={open ? 'lock-open' : 'lock-closed'} size={open ? 17 : 15} color={open ? '#FFFFFF' : 'rgba(255,255,255,0.9)'} />
      </Animated.View>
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

export function LockScreen({
  config,
  preview = false,
  selected,
  onRegion,
}: {
  config: LockConfig;
  preview?: boolean;
  selected?: LockRegion | null;
  onRegion?: (r: LockRegion) => void;
}) {
  const { settings } = useLauncherSettings();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const resolved = resolveWallpapers(settings);
  const minute = useMinute();
  const now = minute;
  const items = useWaiting(config.privacy !== 'none' || config.widgets.includes('unread'), minute);
  const [status, refreshStatus] = useLockStatus();
  const weatherState = useWeather(config.info === 'weather' || config.widgets.includes('weather')).state;
  const weather = weatherState.kind === 'ready' ? weatherState.weather : null;
  const next = useNextEvent(config.info === 'event' || config.widgets.includes('event'));
  const event = next.state.kind === 'ready' && next.state.event ? next.state.event.begin : null;
  const alarm = useOptional(() => LauncherKit?.getNextAlarm?.(), minute);
  const buds = useOptional(() => LauncherKit?.getBudsBattery?.(), minute);

  const reduce = useReduceMotion();
  const hintShown = useUnlockHint(!preview);
  const lockState = useLockState(!preview);
  // A ringing call is shown on top, so it is never hidden behind the theme's lock screen.
  const ringing = useRingingCall(!preview);

  // Swipe up: the page follows the finger, the wallpaper zooms in, then Android's unlock takes over.
  // Swipe left: the camera.
  const [lift] = useState(() => new Animated.Value(0));
  const [gesture] = useState(() => new Crossing());
  const settleBack = useCallback(() => {
    gesture.reset();
    Animated.spring(lift, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start();
  }, [lift, gesture]);
  const threshold = height * 0.18;
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) =>
          !preview && ((g.dy < -8 && Math.abs(g.dy) > Math.abs(g.dx)) || (g.dx < -14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5)),
        onPanResponderMove: (_e, g) => {
          if (Math.abs(g.dx) > Math.abs(g.dy)) return;
          lift.setValue(Math.min(0, g.dy));
          if (gesture.cross(g.dy < -threshold)) tap('select');
        },
        onPanResponderRelease: (_e, g) => {
          if (Math.abs(g.dx) > Math.abs(g.dy) && g.dx < -width * 0.25) {
            tap('medium');
            settleBack();
            launchIntent('android.media.action.STILL_IMAGE_CAMERA_SECURE').catch(noted('LockScreen'));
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
    [height, width, lift, settleBack, threshold, preview, gesture],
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
  const extra =
    config.info === 'weather' && weather
      ? `  ·  ${describeWeather(weather.code).label} ${weather.temp}°`
      : config.info === 'alarm' && alarm
        ? `  ·  ⏰ ${timeOf(alarm)}`
        : config.info === 'event' && event
          ? `  ·  Next ${timeOf(event)}`
          : '';
  const look: ClockLook = {
    style: config.style,
    font: config.font,
    color: config.color,
    weight: config.weight,
    align: config.align,
    size: glance ? Math.min(config.clockSize, 110) : config.clockSize,
  };
  const textAlign = config.align;
  const clockTop = config.position === 'middle' ? height * 0.12 : config.position === 'lower' ? height * 0.24 : 6;
  // The clock rises a little faster than the page on the swipe up, for depth.
  const clockLift = lift.interpolate({ inputRange: [-height, 0], outputRange: [reduce ? 0 : -height * 0.15, 0], extrapolate: 'clamp' });
  const editorial = config.style === 'editorial';
  const poster = config.style === 'poster';
  const terminal = config.style === 'terminal';
  const quiet = config.style === 'dim';
  const ink = mix(COLORS.find((c) => c.id === config.color)?.colors ?? ['#FFFFFF'], 0.5);
  const infoLine = (
    <Text style={[styles.info, { textAlign }]} numberOfLines={1}>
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
      seconds={config.seconds}
    />
  );

  const clockColors = COLORS.find((c) => c.id === config.color)?.colors ?? ['#FFFFFF'];
  const ctx: WidgetCtx = {
    tiles: config.tiles,
    tint: mix(clockColors, 0.5, 0.3),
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
    buds: typeof buds === 'number' && buds >= 0 ? buds : null,
    event,
    alarm: typeof alarm === 'number' && alarm > 0 ? alarm : null,
    worldZone: config.worldZone,
    unread: items.length,
  };

  const glanceLine = [
    status?.charging ? `⚡ Charging${status.battery != null ? ` · ${status.battery}%` : ''}` : null,
    ctx.alarm ? `Next alarm ${timeOf(ctx.alarm)}` : null,
  ]
    .filter(Boolean)
    .join('  ·  ');

  const widgetsRegion = (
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
  const alignItems = config.align === 'left' ? 'flex-start' : config.align === 'right' ? 'flex-end' : 'center';

  const press = (kind: LockButton) => {
    switch (kind) {
      case 'torch':
        try {
          LauncherKit?.setTorch(!status?.torch);
        } catch {
          // no torch
        }
        setTimeout(refreshStatus, 150);
        break;
      case 'camera':
        launchIntent('android.media.action.STILL_IMAGE_CAMERA_SECURE').catch(noted('LockScreen'));
        break;
      case 'timer':
        launchIntent('android.intent.action.SHOW_TIMERS').catch(noted('LockScreen'));
        break;
      case 'calculator':
        launchIntent('android.intent.action.MAIN', { category: 'android.intent.category.APP_CALCULATOR', flags: 0x10000000 }).catch(noted('LockScreen'));
        break;
      case 'dnd':
        try {
          LauncherKit?.setDoNotDisturb(!status?.dnd);
        } catch {
          // no access
        }
        setTimeout(refreshStatus, 150);
        break;
      case 'lens':
        // Google Lens when this phone has it; otherwise the camera, which reads QR codes on most phones.
        (LauncherKit?.getInstalledAppsAsync() ?? Promise.resolve([]))
          .then((list) =>
            list.some((a) => a.packageName === 'com.google.ar.lens')
              ? openApp('com.google.ar.lens')
              : launchIntent('android.media.action.STILL_IMAGE_CAMERA_SECURE'),
          )
          .catch(noted('LockScreen'));
        break;
      case 'recorder':
        launchIntent('android.provider.MediaStore.RECORD_SOUND').catch(noted('LockScreen'));
        break;
    }
  };
  const isOn = (kind: LockButton) => (kind === 'torch' ? !!status?.torch : kind === 'dnd' ? !!status?.dnd : false);

  return (
    <View style={StyleSheet.absoluteFill} {...(preview ? {} : pan.panHandlers)}>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: zoom }] }]}>
        {resolved.lockPhoto ? (
          <Image source={{ uri: resolved.lockPhoto }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : (
          <LinearGradient colors={resolved.lock} style={StyleSheet.absoluteFill} />
        )}
      </Animated.View>
      <LinearGradient colors={['rgba(0,0,0,0.25)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.35)']} style={StyleSheet.absoluteFill} />
      {quiet && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }]} />}
      {dim > 0 && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(0,0,0,${Math.min(0.7, dim)})` }]} />}

      <Animated.View style={[styles.page, { paddingTop: insets.top + 8, opacity: fade, transform: [{ translateY: lift }] }]}>
        <Pressable
          onLongPress={preview ? undefined : customize}
          delayLongPress={600}
          accessibilityHint="Touch and hold to customize the lock screen"
          style={poster ? { flex: 1 } : undefined}
        >
          <Padlock open={lockState === 'open'} onPress={preview ? () => {} : unlock} />
          {poster && widgetsRegion}
          {poster && <View style={{ flex: 1 }} />}
          <Region preview={preview} id="clock" selected={selected} onRegion={onRegion} style={[styles.clockArea, { marginTop: poster ? 0 : clockTop }]}>
            <Animated.View style={{ transform: [{ translateY: clockLift }] }}>
              {editorial ? (
                <View style={{ paddingHorizontal: 12, alignItems }}>
                  <Text style={[styles.editorialDay, { textAlign }]}>
                    {config.date === 'hidden' ? '' : now.toLocaleDateString(undefined, { weekday: 'long' }).toUpperCase()}
                  </Text>
                  {clock}
                  {config.date !== 'hidden' && (
                    <>
                      <View style={styles.editorialRule} />
                      <Text style={[styles.editorialFacts, { textAlign }]} numberOfLines={2}>
                        {now.toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}
                        {extra}
                      </Text>
                    </>
                  )}
                </View>
              ) : terminal ? (
                <View style={{ paddingHorizontal: 12 }}>
                  <Text style={[styles.termLine, { color: ink }]}>$ now</Text>
                  {clock}
                  <View style={{ marginTop: 14, gap: 3 }}>
                    {terminalLines(ctx, date, weather ? describeWeather(weather.code).label.toLowerCase() : null).map((line) => (
                      <Text key={line} style={[styles.termLine, { color: ink }]} numberOfLines={1}>
                        {line}
                      </Text>
                    ))}
                  </View>
                </View>
              ) : (
                <>
                  {config.date === 'above' && !quiet && infoLine}
                  {clock}
                  {config.date === 'below' && !quiet && infoLine}
                  {quiet && (
                    <Text style={[styles.info, styles.quietInfo, { textAlign }]} numberOfLines={1}>
                      {date}
                      {ctx.battery != null ? `  ·  ${ctx.battery}%` : ''}
                    </Text>
                  )}
                </>
              )}
            </Animated.View>
          </Region>
        </Pressable>
        {!poster && (config.widgets.length > 0 || preview) && widgetsRegion}
        {glance && !!glanceLine && <Text style={styles.glance}>{glanceLine}</Text>}
        <View style={{ flex: 1 }} />
        {config.media && !quiet && <NowPlayingCard dark={config.shade} />}
        <Region preview={preview} id="notes" selected={selected} onRegion={onRegion}>
          {quiet ? (
            config.privacy === 'none' || items.length === 0 ? (
              preview ? <Text style={[styles.more, { paddingVertical: 10 }]}>No notifications waiting</Text> : null
            ) : (
              <View style={styles.quietNotes} accessible accessibilityLabel={`${items.length} notifications`}>
                <View style={styles.quietDots}>
                  {Array.from({ length: Math.min(3, items.length) }, (_, i) => (
                    <View key={i} style={styles.quietDot} />
                  ))}
                </View>
                <Text style={styles.quietCount}>
                  {items.length} {items.length === 1 ? 'notification' : 'notifications'}
                </Text>
              </View>
            )
          ) : preview && (config.privacy === 'none' || items.length === 0) ? (
            <Text style={[styles.more, { paddingVertical: 10 }]}>
              {config.privacy === 'none' ? 'Notifications: off' : 'Notifications show here'}
            </Text>
          ) : (
            <Notes items={items} config={config} now={now.getTime()} preview={preview} />
          )}
        </Region>
      </Animated.View>

      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 12) }]} pointerEvents="box-none">
        <Region preview={preview} id="buttons" selected={selected} onRegion={onRegion} style={styles.corners}>
          <View style={styles.cornersRow} pointerEvents="box-none">
            <CornerButton kind={config.left} on={isOn(config.left)} onPress={() => press(config.left)} preview={preview} />
            <CornerButton kind={config.right} on={isOn(config.right)} onPress={() => press(config.right)} preview={preview} />
          </View>
        </Region>
      </View>
      {hintShown && !ringing && (
        <View pointerEvents="none" style={[styles.hint, { bottom: Math.max(insets.bottom, 12) + 20 }]}>
          <Ionicons name="chevron-up" size={16} color="rgba(255,255,255,0.92)" />
          <Text style={styles.hintText}>Swipe up to unlock</Text>
        </View>
      )}
      <ChargeOnPlugIn enabled={config.chargeRing && !preview && !ringing} />
      {ringing && <IncomingCallCard ringing={ringing} />}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: 14, paddingBottom: 150 },
  clockArea: { marginTop: 6, paddingVertical: 2 },
  info: { color: 'rgba(255,255,255,0.95)', fontSize: 17, fontWeight: '600', textAlign: 'center', paddingHorizontal: 12 },
  editorialDay: { color: 'rgba(255,255,255,0.9)', fontSize: 13, fontWeight: '600', letterSpacing: 4, marginBottom: 2 },
  editorialRule: { alignSelf: 'stretch', height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.7)', marginVertical: 10 },
  editorialFacts: { color: 'rgba(255,255,255,0.95)', fontFamily: 'serif', fontSize: 15, alignSelf: 'stretch' },
  termLine: { fontFamily: 'monospace', fontSize: 14, opacity: 0.95 },
  quietInfo: { color: 'rgba(255,255,255,0.55)', fontSize: 14, fontWeight: '400', marginTop: 4 },
  quietNotes: { alignItems: 'center', gap: 6, paddingVertical: 10 },
  quietDots: { flexDirection: 'row', gap: 6 },
  quietDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.5)' },
  quietCount: { color: 'rgba(255,255,255,0.45)', fontSize: 12 },
  widgetsArea: { marginTop: 4, paddingVertical: 2 },
  widgets: { flexDirection: 'row', gap: 8, paddingHorizontal: 10, justifyContent: 'center', minHeight: 40, alignItems: 'center' },
  widget: { flex: 1, maxWidth: 110, height: 64, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  widgetBig: { color: '#fff', fontSize: 18, fontWeight: '700' },
  widgetSmall: { color: 'rgba(235,240,255,0.92)', fontSize: 11.5, marginTop: 1 },
  widgetBar: { width: '62%', height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.22)', overflow: 'hidden', marginTop: 4 },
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
  artEmpty: { backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  liveTitle: { color: '#fff', fontSize: 14, fontWeight: '600' },
  liveSub: { color: 'rgba(200,210,235,0.9)', fontSize: 12, marginTop: 1 },
  liveValue: { color: '#fff', fontSize: 20, fontWeight: '700' },
  notes: { gap: 8 },
  noteHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6, marginBottom: 2 },
  noteHeadText: { color: '#fff', fontSize: 12.5, fontWeight: '700' },
  clearChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 11, paddingVertical: 5, borderRadius: 14 },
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
    backgroundColor: 'rgba(255,255,255,0.17)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbWrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.35)' },
  orb: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  orbText: { color: '#fff', fontSize: 30, fontWeight: '700' },
});
