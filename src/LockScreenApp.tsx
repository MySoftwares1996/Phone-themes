import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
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
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit, type AppNotification } from '../modules/launcher-kit';
import { useAppIcon } from './components/InstalledAppIcon';
import { haptic as tap } from './haptics';
import { every, onNotificationsChanged } from './hooks/changeEvents';
import { usePowerSave } from './hooks/powerSave';
import { launchIntent } from './launch';
import { capsuleText, progressOf, useLiveAlerts } from './liveAlerts/liveAlerts';
import { LauncherSettingsProvider, useLauncherSettings } from './settings/LauncherSettings';
import { resolveWallpapers } from './theme/wallpapers';
import { cachedWeather, describeWeather, useBattery, useNextEvent } from './widgets/useWidgetData';

/**
 * The theme's lock screen (native LockScreenActivity, component "lockscreen"), shown over Android's own lock when the
 * phone is woken. Anyone holding the phone can see it, so notifications show only their app and how many there are,
 * never what they say. Swiping up hands over to Android's own unlock (fingerprint, face or PIN): the phone is exactly
 * as safe as with Android's lock screen.
 */


function unlock() {
  try {
    // Older builds have no lock screen of their own, so this page never shows there.
    LauncherKit?.unlockLockScreen?.();
  } catch {
    // keep the page; the next swipe tries again
  }
}

/** The time, updated on the minute (not every second) while the screen is on. */
function useMinute() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      const d = new Date();
      setNow(d);
      timer = setTimeout(schedule, 60_000 - (d.getSeconds() * 1000 + d.getMilliseconds()) + 50);
    };
    schedule();
    const sub = AppState.addEventListener('change', (s) => (s === 'active' ? schedule() : clearTimeout(timer)));
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, []);
  return now;
}

type Stack = { packageName: string; appLabel: string; count: number; latest: number };

/** Notifications grouped by app, newest app first: only names and counts leave this hook. */
function useStacks(): Stack[] {
  const [stacks, setStacks] = useState<Stack[]>([]);
  useEffect(() => {
    if (!LauncherKit) return;
    let version = -1;
    const read = () => {
      try {
        if (AppState.currentState !== 'active' || !LauncherKit?.hasNotificationAccess()) return;
        const v = LauncherKit.getNotificationsVersion();
        if (v === version) return;
        version = v;
        const light = LauncherKit.getNotificationsLight?.();
        const list: AppNotification[] = Array.isArray(light) ? light : LauncherKit.getNotifications();
        const byApp = new Map<string, Stack>();
        for (const n of list) {
          // Ongoing ones (downloads, music, calls) aren't messages; Live Alerts shows the live ones above.
          if (n.ongoing || n.category === 'transport' || n.category === 'call') continue;
          const s = byApp.get(n.packageName);
          if (s) {
            s.count += 1;
            s.latest = Math.max(s.latest, n.postTime);
          } else {
            byApp.set(n.packageName, { packageName: n.packageName, appLabel: n.appLabel, count: 1, latest: n.postTime });
          }
        }
        setStacks(Array.from(byApp.values()).sort((a, b) => b.latest - a.latest));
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
  }, []);
  return stacks;
}

function ago(at: number, now: number): string {
  const mins = Math.floor((now - at) / 60000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
}

function AppBadge({ packageName, size }: { packageName: string; size: number }) {
  const uri = useAppIcon(packageName, 'original', '#FFFFFF', 0.24);
  return uri ? (
    <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size * 0.24 }} />
  ) : (
    <View style={{ width: size, height: size, borderRadius: size * 0.24, backgroundColor: 'rgba(255,255,255,0.2)' }} />
  );
}

/** A frosted card: real blur is costly here (the page is drawn each time the phone wakes), so a soft tint does it. */
function Card({ children, style, dark }: { children: React.ReactNode; style?: object; dark?: boolean }) {
  return <View style={[styles.card, dark && styles.cardDark, style]}>{children}</View>;
}

function Widgets({ now }: { now: Date }) {
  const battery = useBattery(true);
  const next = useNextEvent(true);
  const weather = useMemo(() => cachedWeather(), []);
  const level = battery?.batteryLevel ?? null;
  const event = next.state.kind === 'ready' ? next.state.event : null;
  // Only the time of the next event: its title may be private.
  const eventLine = event
    ? `Next ${new Date(event.begin).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
    : 'No events';
  return (
    <View style={styles.widgets}>
      <Card style={styles.widget}>
        {weather ? (
          <>
            <Text style={styles.widgetBig}>{weather.temp}°</Text>
            <Text style={styles.widgetSmall} numberOfLines={1}>{describeWeather(weather.code).label}</Text>
          </>
        ) : (
          <>
            <Ionicons name="partly-sunny" size={22} color="#fff" />
            <Text style={styles.widgetSmall}>Weather</Text>
          </>
        )}
      </Card>
      <Card style={styles.widget}>
        <View style={styles.ring}>
          <View
            style={[
              styles.ringFill,
              { height: `${level ?? 0}%`, backgroundColor: battery?.charging ? '#30D158' : (level ?? 100) <= 20 ? '#FF453A' : '#30D158' },
            ]}
          />
          <Ionicons name={battery?.charging ? 'flash' : 'phone-portrait-outline'} size={14} color="#fff" />
        </View>
        <Text style={styles.widgetSmall}>{level == null ? 'Battery' : `Phone ${level}%`}</Text>
      </Card>
      <Card style={styles.widget}>
        <Text style={styles.widgetBig}>{now.getDate()}</Text>
        <Text style={styles.widgetSmall} numberOfLines={1}>{eventLine}</Text>
      </Card>
    </View>
  );
}

function LiveCard({ n, now }: { n: AppNotification; now: number }) {
  const progress = progressOf(n);
  const text = capsuleText(n, now);
  // A clock or percentage is fine to show; the app's own title or text is not.
  const value = text === n.title || text === n.appLabel ? '' : text;
  return (
    <Card dark style={styles.live}>
      <AppBadge packageName={n.packageName} size={40} />
      <View style={{ flex: 1 }}>
        <Text style={styles.liveTitle} numberOfLines={1}>{n.appLabel}</Text>
        <Text style={styles.liveSub} numberOfLines={1}>{progress != null ? 'In progress' : 'Live'}</Text>
        {progress != null && (
          <View style={styles.bar}>
            <View style={[styles.barFill, { width: `${Math.round(progress * 100)}%` }]} />
          </View>
        )}
      </View>
      {!!value && <Text style={styles.liveValue}>{value}</Text>}
    </Card>
  );
}

function Notes({ stacks, now }: { stacks: Stack[]; now: number }) {
  if (stacks.length === 0) return null;
  const shown = stacks.slice(0, 3);
  const more = stacks.length - shown.length;
  return (
    <View style={styles.notes}>
      {shown.map((s) => (
        <Pressable
          key={s.packageName}
          onPress={() => {
            tap();
            unlock();
          }}
          accessibilityLabel={`${s.appLabel}, ${s.count} notifications. Unlock to see them`}
        >
          <Card style={styles.note}>
            <AppBadge packageName={s.packageName} size={36} />
            <View style={{ flex: 1 }}>
              <Text style={styles.noteTitle} numberOfLines={1}>
                {s.appLabel} · {s.count} {s.count === 1 ? 'notification' : 'notifications'}
              </Text>
              <Text style={styles.noteSub}>Unlock to see them</Text>
            </View>
            <Text style={styles.noteWhen}>{ago(s.latest, now)}</Text>
          </Card>
          {s.count > 1 && <View style={styles.peek} />}
        </Pressable>
      ))}
      {more > 0 && <Text style={styles.more}>+{more} more {more === 1 ? 'app' : 'apps'}</Text>}
    </View>
  );
}

function CornerButton({ icon, on, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; on?: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        tap('medium');
        onPress();
      }}
      accessibilityLabel={label}
      style={({ pressed }) => [styles.corner, on && styles.cornerOn, pressed && { transform: [{ scale: 0.9 }] }]}
    >
      <Ionicons name={icon} size={22} color={on ? '#000' : '#fff'} />
    </Pressable>
  );
}

function LockScreen() {
  const { settings } = useLauncherSettings();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const wallpaper = resolveWallpapers(settings).lock;
  const photo = resolveWallpapers(settings).lockPhoto;
  const now = useMinute();
  const stacks = useStacks();
  const { alerts } = useLiveAlerts(true);
  const saving = usePowerSave();
  const [torch, setTorch] = useState(() => {
    try {
      return !!LauncherKit?.getControlStatus?.()?.torch;
    } catch {
      return false;
    }
  });

  // The page follows the finger up, then hands over to Android's unlock.
  const [lift] = useState(() => new Animated.Value(0));
  const settleBack = useCallback(() => {
    Animated.spring(lift, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start();
  }, [lift]);
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => g.dy < -8 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderMove: (_e, g) => lift.setValue(Math.min(0, g.dy)),
        onPanResponderRelease: (_e, g) => {
          if (g.dy < -height * 0.18 || g.vy < -0.6) {
            tap('select');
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
    [height, lift, settleBack],
  );

  // Woken again with the page still up: start from rest.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && lift.setValue(0));
    return () => sub.remove();
  }, [lift]);

  const fade = lift.interpolate({ inputRange: [-height * 0.35, 0], outputRange: [0, 1], extrapolate: 'clamp' });
  const date = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  const time = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/i, '');

  return (
    <View style={StyleSheet.absoluteFill} {...pan.panHandlers}>
      <StatusBar style="light" />
      {photo ? (
        <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : (
        <LinearGradient colors={wallpaper} style={StyleSheet.absoluteFill} />
      )}
      {/* A light shade keeps white text readable on bright wallpapers. */}
      <LinearGradient colors={['rgba(0,0,0,0.25)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.35)']} style={StyleSheet.absoluteFill} />
      <Animated.View style={[styles.page, { paddingTop: insets.top + 8, opacity: fade, transform: [{ translateY: lift }] }]}>
        <Ionicons name="lock-closed" size={16} color="rgba(255,255,255,0.9)" style={{ alignSelf: 'center' }} />
        <Text style={styles.date}>{date}</Text>
        <Text style={styles.time} accessibilityRole="header">{time}</Text>
        <Widgets now={now} />
        <View style={{ flex: 1 }} />
        {alerts[0] && <LiveCard n={alerts[0]} now={now.getTime()} />}
        <Notes stacks={stacks} now={now.getTime()} />
      </Animated.View>
      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 12) }]} pointerEvents="box-none">
        <View style={styles.corners} pointerEvents="box-none">
          <CornerButton
            icon="flashlight"
            on={torch}
            label={torch ? 'Turn torch off' : 'Turn torch on'}
            onPress={() => {
              const next = !torch;
              try {
                if (LauncherKit?.setTorch(next) !== false) setTorch(next);
              } catch {
                // no torch
              }
            }}
          />
          <CornerButton
            icon="camera"
            label="Camera"
            // The camera's locked mode: photos can be taken without unlocking, the gallery stays locked.
            onPress={() => void launchIntent('android.media.action.STILL_IMAGE_CAMERA_SECURE').catch(() => {})}
          />
        </View>
        <Text style={[styles.hint, saving && { opacity: 0.55 }]}>Swipe up to unlock</Text>
        <View style={styles.homeBar} />
      </View>
    </View>
  );
}

export default function LockScreenApp() {
  return (
    <SafeAreaProvider>
      <LauncherSettingsProvider>
        <LockScreen />
      </LauncherSettingsProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: 14, paddingBottom: 150 },
  date: { color: 'rgba(255,255,255,0.95)', fontSize: 19, fontWeight: '600', textAlign: 'center', marginTop: 10 },
  time: {
    color: 'rgba(255,255,255,0.96)',
    fontSize: 104,
    fontWeight: '700',
    letterSpacing: -3,
    textAlign: 'center',
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.18)',
    textShadowRadius: 18,
  },
  widgets: { flexDirection: 'row', gap: 10, paddingHorizontal: 12, marginTop: 4 },
  widget: { flex: 1, height: 64, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  widgetBig: { color: '#fff', fontSize: 20, fontWeight: '700' },
  widgetSmall: { color: 'rgba(235,240,255,0.92)', fontSize: 12, marginTop: 1 },
  ring: {
    width: 30,
    height: 30,
    borderRadius: 15,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  ringFill: { position: 'absolute', left: 0, right: 0, bottom: 0, opacity: 0.85 },
  card: {
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  cardDark: { backgroundColor: 'rgba(12,12,20,0.6)', borderColor: 'rgba(255,255,255,0.12)', borderRadius: 26 },
  live: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, height: 72, marginBottom: 10 },
  liveTitle: { color: '#fff', fontSize: 14, fontWeight: '600' },
  liveSub: { color: 'rgba(200,210,235,0.9)', fontSize: 12, marginTop: 1 },
  liveValue: { color: '#fff', fontSize: 20, fontWeight: '700' },
  bar: { height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.2)', marginTop: 6, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: '#30D158' },
  notes: { gap: 8 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 13, paddingVertical: 11 },
  noteTitle: { color: '#fff', fontSize: 14, fontWeight: '600' },
  noteSub: { color: 'rgba(220,228,245,0.92)', fontSize: 12.5, marginTop: 1 },
  noteWhen: { color: 'rgba(205,214,235,0.9)', fontSize: 11, alignSelf: 'flex-start' },
  peek: { height: 9, marginHorizontal: 12, borderBottomLeftRadius: 16, borderBottomRightRadius: 16, backgroundColor: 'rgba(255,255,255,0.1)' },
  more: { color: 'rgba(255,255,255,0.75)', fontSize: 12, textAlign: 'center' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  corners: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 40, marginBottom: 10 },
  corner: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(255,255,255,0.17)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cornerOn: { backgroundColor: '#fff' },
  hint: { color: 'rgba(255,255,255,0.72)', fontSize: 12, marginBottom: 10 },
  homeBar: { width: 130, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.85)' },
});
