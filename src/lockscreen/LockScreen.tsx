import Ionicons from '@expo/vector-icons/Ionicons';
import { AppBadge } from '../controlcenter/AppBadge';
import { Arrival, Arrives } from '../controlcenter/Arrives';
import { useLeftovers } from '../controlcenter/leftovers';
import type { PhoneState } from '../controlcenter/native';
import { gigabytes } from '../controlcenter/logic';
import { daysLeftInYear, SOUND, SOUND_SIGN, weekNumber } from './widgetValues';
import { CRYSTAL } from '../design/crystal';
import { SOFT_SCROLL } from '../design/softScroll';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { Press } from '../components/Press';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  Animated,
  AppState,
  BackHandler,
  Image,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { dragging } from '../design/dragging';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BarWords } from '../design/BarWords';
import { feel } from '../design/feel';
import { SafeArea } from '../design/SafeArea';
import { RESTS, RESTS_PART, soft } from '../design/soft';
import { stage } from '../takeOff';

import { usePowerSave } from '../hooks/powerSave';

import { useMutedApps } from '../controlcenter/muted';
import { endButton, endRinging, ringsNow } from '../controlcenter/ringing';
import { controlCenter } from '../controlcenter/native';
import { LauncherKit, type AppNotification, type CalendarEvent, type InstalledApp } from '../../modules/launcher-kit';
import { Grip, Minus } from '../components/editParts';
import { openApp } from '../components/InstalledAppIcon';
import { reduceMotion } from '../design/motionPrefs';
import { CARD_TEXT_CAP, Text, TextCap } from '../design/systemFont';
import { onStatusChanged } from '../hooks/changeEvents';
import { useLatest } from '../hooks/useLatest';
import { useMinute } from '../hooks/useMinute';
import { useNotifications } from '../hooks/useNotifications';
import { launchIntent } from '../launch';
import { noted } from '../support/errorLog';
import { CITIES } from '../widgets/parts/clock';
import { parseNote } from '../widgets/parts/notes';
import { noteKey } from '../widgets/personalData';
import { describeWeather, useNextEvent, useNowPlaying, useSteps, useWeather, weatherAge } from '../widgets/useWidgetData';
import { EmergencyCard } from './EmergencyCard';
import { eventWhen } from './eventWhen';
import {
  askForEditor,
  BUTTONS,
  clockText,
  fromWallpaper,
  loadLock,
  lockScreenShown,
  CLOCK_MAX,
  CLOCK_MIN,
  MAX_WIDGETS,
  WIDGETS,
  type LockButton,
  type LockConfig,
  type LockWidget,
  type WidgetPlace,
} from './config';
import { tellLockPicture } from '../wallpaper/phone';
import { countUnlock, useUnlocks } from '../wallpaper/turns';
import { WallpaperInk } from './ink';
import { LockBackdrop, LockFront, useHang, wallpaperOf } from './LockWallpaper';
import { GlassOver, GlassPlate, useLiquid } from './LiquidGlass';
import { clockSizeWith, clockWidthWith, LockClock, LockDate, Together, type ClockLook } from './LockClock';
import { callCovers } from '../dialer/calls';
import { front } from '../dialer/native';
import { focusPicture, useFocus } from '../focus';
import { front as messagesInFront } from '../messages/native';
import { Crossing, SwipeHint } from './SwipeHint';

/**
 * The theme's lock screen. Anyone holding the phone can see it, so by default notifications show only their app and
 * how many there are. Swiping up hands over to Android's own unlock (fingerprint, face or PIN).
 *
 * `preview`: drawn inside the Customize editor (no swipes, no unlock); tapping a part calls `onRegion`.
 * `edit`: the editor's full-screen page, where the clock is resized and widgets and buttons are added and removed.
 */
export type LockRegion = 'clock' | 'widgets' | 'notes' | 'buttons';

export type LockEdit = {
  onDate: () => void;
  onResize: (clockSize: number) => void;
  onAddWidgets: () => void;
  onRemoveWidget: (id: LockWidget) => void;
  onMoveWidgets: (place: WidgetPlace) => void;
  onRemoveButton: (side: 'left' | 'right') => void;
  onAddButton: (side: 'left' | 'right') => void;
  /** A tap on the clock: its font and colour. */
  onClock: () => void;
};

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
    feel('hold');
  } catch (e) {
    noted('LockScreen')(e);
  }
  // The home screen comes up behind Android's unlock and opens the editor when it is shown.
  launchIntent('android.intent.action.MAIN', { category: 'android.intent.category.HOME', flags: 0x10000000 }).catch(noted('LockScreen'));
  unlock();
}

const tap = () => feel('tap');

function readTorch() {
  try {
    return controlCenter?.torchLit?.() ?? !!controlCenter?.getState().torch;
  } catch {
    return false;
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
 * download's), but for an alarm that rings, and not the ones their app keeps off lock screens.
 */
function useWaiting(enabled: boolean): Waiting[] {
  const all = useNotifications(enabled);
  const muted = useMutedApps();
  const [apps, setApps] = useState<InstalledApp[]>([]);
  useEffect(() => {
    LauncherKit?.getInstalledAppsAsync?.().then(setApps, noted('LockScreen'));
  }, []);
  return useMemo(
    () =>
      all
        .filter((n) => ringsNow(n) || (!n.secret && n.clearable !== false && !muted.some((m) => m.packageName === n.packageName)))
        .map((n) => ({ ...n, appLabel: apps.find((a) => a.packageName === n.packageName)?.label ?? (n.appName || 'App') }))
        .sort((a, b) => b.postTime - a.postTime),
    [all, apps, muted],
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

function Card({ children, style, dark }: { children: ReactNode; style?: StyleProp<ViewStyle>; dark?: boolean }) {
  return <View style={[styles.card, style, dark && styles.cardDark]}>{children}</View>;
}

/** A card of the same glass as the clock, where the phone can draw it. `radius`: its corners, as in the style. */
function GlassCard({ children, style, dark, radius }: { children: ReactNode; style?: StyleProp<ViewStyle>; dark?: boolean; radius: number }) {
  if (!useLiquid()) return <Card style={style} dark={dark}>{children}</Card>;
  return (
    <View style={[styles.card, style, styles.liquid]}>
      <GlassPlate radius={radius} dark={dark} />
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
  onPlace,
}: {
  preview: boolean;
  id: LockRegion;
  selected?: LockRegion | null;
  onRegion?: (r: LockRegion) => void;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Called with how far down in its parent it is. */
  onPlace?: (y: number) => void;
}) {
  const onLayout = onPlace && ((e: LayoutChangeEvent) => onPlace(e.nativeEvent.layout.y));
  // A plain picture of the screen (the editor's cards) has no outlines.
  if (!preview || !onRegion) return <View style={style} onLayout={onLayout}>{children}</View>;
  return (
    <Pressable
      onLayout={onLayout}
      onPress={() => onRegion(id)}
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

/**
 * The little blue name on a part that can be tapped in the editor. `above`: over the part, not on its edge: the small clock is
 * hardly larger than its name, which broke in two there and hid the time.
 */
function Tag({ children, above }: { children: string; above?: boolean }) {
  const tag = (
    <View pointerEvents="none" style={[styles.tag, !above && styles.tagOn]}>
      <Text numberOfLines={1} style={styles.tagText}>{children}</Text>
    </View>
  );
  return above ? <View pointerEvents="none" style={styles.tagAbove}>{tag}</View> : tag;
}

/** The time in another city, written the phone's own way. */
function cityTime(now: Date, zone: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: zone }).format(now);
  } catch {
    return '–';
  }
}

/** What is still to do in the first note on the home screen: unticked boxes, or else its lines. */
function noteLines(): string[] {
  try {
    const layout = JSON.parse(LauncherKit?.getSetting('homeWidgets') || '[]') as { id: string; type: string }[];
    for (const w of layout) {
      if (w.type !== 'notes') continue;
      const note: unknown = JSON.parse(LauncherKit?.getSetting(noteKey(w.id)) || '""');
      if (typeof note !== 'string') continue;
      const lines = parseNote(note).filter((l) => l.text.trim() && l.check !== true);
      const boxes = lines.filter((l) => l.check === false);
      const open = (boxes.length ? boxes : lines).map((l) => l.text.trim());
      if (open.length) return open;
    }
  } catch (e) {
    noted('LockScreen')(e);
  }
  return [];
}

type SummaryRow = { icon: keyof typeof Ionicons.glyphMap; title: string; detail: string };

function rowFor(id: LockWidget, ctx: WidgetCtx): SummaryRow {
  switch (id) {
    case 'weather': {
      const w = ctx.weather;
      if (!w) return { icon: 'partly-sunny-outline', title: 'Weather', detail: ctx.weatherNote };
      const tomorrow = w.tomorrow == null ? '' : ` · Tomorrow ${w.tomorrow}°`;
      return {
        icon: 'partly-sunny-outline',
        title: `${w.temp}° ${describeWeather(w.code).label}`,
        detail: weatherAge(w.at, ctx.now.getTime()) ?? `H ${w.high}° · L ${w.low}°${tomorrow}`,
      };
    }
    case 'event': {
      const icon = 'calendar-outline';
      if (!ctx.event) return { icon, title: ctx.eventNote.title, detail: ctx.eventNote.detail };
      const when = eventWhen(ctx.event, ctx.now);
      return {
        icon,
        title: (ctx.names && ctx.event.title) || 'Next event',
        detail: when.time ? `${when.day || 'Today'} ${when.time}` : when.line,
      };
    }
    case 'note': {
      const icon = 'document-text-outline';
      const n = ctx.note.length;
      if (!n) return { icon, title: 'Nothing in your note', detail: 'Write it in the Notes widget on the home screen' };
      if (!ctx.names) return { icon, title: 'Your note', detail: `${n} ${n === 1 ? 'item' : 'items'} · unlock to read` };
      return { icon, title: ctx.note[0], detail: n === 1 ? 'Your note' : `${n - 1} more in your note` };
    }
    case 'buds':
      return ctx.buds == null
        ? { icon: 'headset-outline', title: 'Buds not connected', detail: 'Their battery shows here when they are' }
        : { icon: 'headset-outline', title: `Buds ${ctx.buds}%`, detail: 'Connected' };
    case 'battery': {
      const full = ctx.charging && ctx.battery === 100;
      return {
        icon: full ? 'battery-full-outline' : ctx.charging ? 'battery-charging-outline' : 'battery-half-outline',
        title: `Battery ${ctx.battery == null ? '–' : `${ctx.battery}%`}`,
        detail: full ? 'Fully charged' : ctx.charging ? 'Charging' : 'On battery',
      };
    }
    case 'world': {
      const city = CITIES.find((c) => c.zone === ctx.worldZone) ?? CITIES[1];
      return { icon: 'earth-outline', title: `${cityTime(ctx.now, city.zone)} ${city.name}`, detail: 'World clock' };
    }
    case 'unread':
      return { icon: 'notifications-outline', title: `${ctx.unread} unread`, detail: ctx.unread ? 'Notifications waiting' : 'Nothing waiting' };
    case 'highlow':
      return { icon: 'thermometer-outline', title: ctx.weather ? `High ${ctx.weather.high}° · Low ${ctx.weather.low}°` : 'High and low', detail: ctx.weather ? 'Today' : ctx.weatherNote };
    case 'week':
      return { icon: 'calendar-number-outline', title: `Week ${weekNumber(ctx.now)}`, detail: 'Of this year' };
    case 'year':
      return { icon: 'hourglass-outline', title: `${daysLeftInYear(ctx.now)} days left`, detail: 'In this year' };
    case 'storage':
      return {
        icon: 'server-outline',
        title: ctx.phone ? `${gigabytes(ctx.phone.storageFree)} free` : 'Free space',
        detail: ctx.phone ? `Of ${gigabytes(ctx.phone.storageTotal)}` : 'Not known',
      };
    case 'steps':
      return {
        icon: 'footsteps-outline',
        title: ctx.steps == null ? 'Steps' : `${ctx.steps.toLocaleString()} steps`,
        detail: ctx.steps == null ? 'Not counted yet' : 'Today',
      };
    case 'sound':
      return { icon: SOUND_SIGN[ctx.phone?.ringer ?? 0] ?? SOUND_SIGN[0], title: (ctx.phone && SOUND[ctx.phone.ringer]) || 'Sound', detail: 'Sound mode' };
    case 'network':
      return {
        icon: 'cellular-outline',
        title: ctx.phone?.operator || 'Network',
        detail: ctx.phone?.signal == null ? 'Signal not known' : `${ctx.phone.signal} of 4 bars`,
      };
    default:
      return {
        icon: 'today-outline',
        title: ctx.now.toLocaleDateString([], { weekday: 'long' }),
        detail: ctx.now.toLocaleDateString([], { day: 'numeric', month: 'long' }),
      };
  }
}

/** Weather in a word short enough for a tile. */
const SHORT_SKY: Record<string, string> = { 'Partly cloudy': 'Clouds', 'Snow showers': 'Snow', Thunderstorm: 'Storm' };

/** A widget's few characters and what they are, for its tile. */
function tileFor(id: LockWidget, ctx: WidgetCtx): [string, string] {
  switch (id) {
    case 'weather':
      if (!ctx.weather) return ['–', 'Weather'];
      return [`${ctx.weather.temp}°`, SHORT_SKY[describeWeather(ctx.weather.code).label] ?? describeWeather(ctx.weather.code).label];
    case 'event': {
      if (!ctx.event) return ['–', 'Event'];
      const when = eventWhen(ctx.event, ctx.now);
      return [[when.day, when.time].filter(Boolean).join(' ') || 'Today', (ctx.names && ctx.event.title) || 'Event'];
    }
    case 'note':
      return [String(ctx.note.length), (ctx.names && ctx.note[0]) || 'Note'];
    case 'buds':
      return [ctx.buds == null ? 'Off' : `${ctx.buds}%`, 'Buds'];
    case 'battery':
      return [ctx.battery == null ? '–' : `${ctx.battery}%`, ctx.charging ? (ctx.battery === 100 ? 'Full' : 'Charging') : 'Battery'];
    case 'world': {
      const city = CITIES.find((c) => c.zone === ctx.worldZone) ?? CITIES[1];
      return [cityTime(ctx.now, city.zone), city.name];
    }
    case 'unread':
      return [String(ctx.unread), 'Unread'];
    case 'highlow':
      return [ctx.weather ? `${ctx.weather.high}°/${ctx.weather.low}°` : '–', 'High · Low'];
    case 'week':
      return [String(weekNumber(ctx.now)), 'Week'];
    case 'year':
      return [String(daysLeftInYear(ctx.now)), 'Days left'];
    case 'storage':
      return [ctx.phone ? gigabytes(ctx.phone.storageFree) : '–', 'Free'];
    case 'steps':
      return [ctx.steps == null ? '–' : ctx.steps.toLocaleString(), 'Steps'];
    case 'sound':
      return [(ctx.phone && SOUND[ctx.phone.ringer]) || '–', 'Sound'];
    case 'network':
      return [ctx.phone?.signal == null ? '–' : `${ctx.phone.signal}/4`, ctx.phone?.operator || 'Signal'];
    default:
      return [String(ctx.now.getDate()), ctx.now.toLocaleDateString([], { weekday: 'short' })];
  }
}

/** The widgets in one row, a tile each. */
function WidgetRow({ ids, ctx, dark, edit }: { ids: LockWidget[]; ctx: WidgetCtx; dark: boolean; edit?: LockEdit }) {
  return (
    <View style={styles.widgetRow}>
      {ids.map((id) => {
        const row = rowFor(id, ctx);
        const [value, label] = tileFor(id, ctx);
        return (
          <View key={id} style={styles.tileSlot}>
            <View accessible accessibilityLabel={`${row.title}. ${row.detail}`}>
              <Card dark={dark} style={styles.tile}>
                <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
                  {value}
                </Text>
                <Text style={styles.tileLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                  {label}
                </Text>
              </Card>
            </View>
            {edit && <Minus label={WIDGETS.find((w) => w.id === id)?.label ?? id} onPress={() => edit.onRemoveWidget(id)} />}
          </View>
        );
      })}
      {edit && ids.length > 0 && ids.length < MAX_WIDGETS && (
        <Pressable accessibilityRole="button" accessibilityLabel="Add widgets" onPress={edit.onAddWidgets} style={[styles.tileSlot, styles.tile, styles.addTile]}>
          <Ionicons name="add" size={26} color="#fff" />
        </Pressable>
      )}
    </View>
  );
}

/** The widget row in the editor: drag it, or tap the arrows, to move it under the clock or to the foot. */
function MovableWidgets({ place, onMove, children }: { place: WidgetPlace; onMove: (place: WidgetPlace) => void; children: ReactNode }) {
  const [y] = useState(() => new Animated.Value(0));
  const pan = useMemo(() => {
    const back = () => Animated.spring(y, { ...soft(12), ...RESTS, toValue: 0 }).start();
    return dragging({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_e, g) => y.setValue(g.dy),
      onPanResponderRelease: (_e, g) => {
        if (Math.abs(g.dy) < 60) return back();
        y.setValue(0);
        onMove(g.dy < 0 ? 'top' : 'bottom');
      },
      onPanResponderTerminate: back,
    });
  }, [y, onMove]);
  return (
    <Animated.View {...pan.panHandlers} style={[styles.editBox, styles.inFrame, { transform: [{ translateY: y }] }]}>
      {children}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={place === 'top' ? 'Move widgets to the bottom' : 'Move widgets under the clock'}
        onPress={() => onMove(place === 'top' ? 'bottom' : 'top')}
        hitSlop={8}
        style={styles.moveChip}
      >
        <Ionicons name="swap-vertical" size={14} color="#fff" />
        <Text style={styles.moveText}>Drag to move</Text>
      </Pressable>
    </Animated.View>
  );
}

type WidgetCtx = {
  now: Date;
  weather: { temp: number; code: number; high: number; low: number; at: number; tomorrow?: number } | null;
  /** Why there is no weather yet, in two words. */
  weatherNote: string;
  battery: number | null;
  charging: boolean;
  buds: number | null;
  event: Pick<CalendarEvent, 'title' | 'begin' | 'allDay'> | null;
  worldZone: string;
  unread: number;
  /** Today's steps, null while unknown. */
  steps: number | null;
  /** What the event row says when there is no event to show. */
  eventNote: { title: string; detail: string };
  note: string[];
  names: boolean;
  /** Read only when one of its widgets is shown; null where the phone does not say. */
  phone: Pick<PhoneState, 'storageFree' | 'storageTotal' | 'ringer' | 'signal' | 'operator'> | null;
};

/** The phone's own numbers for the widgets that show them. */
function readPhone(): WidgetCtx['phone'] {
  try {
    return controlCenter?.getState() ?? null;
  } catch (e) {
    noted('LockScreen')(e);
    return null;
  }
}

/** Whether a player is worth a card: one playing, or a paused song with an artist. A paused one with only a title is
 * usually an ad or a game's leftover ("Get More Coins"). */
const worthACard = (p: ReturnType<typeof useNowPlaying>['playing']) => !!p && (p.playing || (!!p.title && !!p.artist));

function NowPlayingCard({ music, dark, big }: { music: ReturnType<typeof useNowPlaying>; dark: boolean; big: boolean }) {
  const p = music.playing;
  if (!p || !worthACard(p)) return null;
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
    <GlassCard dark={dark} radius={big ? 36 : 26} style={big ? styles.mediaBig : styles.media}>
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
    </GlassCard>
  );
}

/** A card the person can swipe sideways to clear it (the card slides out, then onClear is called). */
function SwipeAway({ children, onClear, enabled }: { children: ReactNode; onClear: () => void; enabled: boolean }) {
  const { width } = useWindowDimensions();
  const [x] = useState(() => new Animated.Value(0));
  const back = useCallback(() => Animated.spring(x, { ...soft(12), ...RESTS, toValue: 0 }).start(), [x]);
  // The lock screen redraws while a finger is down.
  const cleared = useLatest(onClear);
  const pan = useMemo(() => {
    return dragging({
      onMoveShouldSetPanResponder: (_e, g) => enabled && Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_e, g) => x.setValue(g.dx),
      onPanResponderRelease: (_e, g) => {
        const side = g.dx < 0 ? -1 : 1;
        const speed = side * g.vx;
        // Flicked back at the end, it stays.
        if ((side * g.dx > width * 0.3 && speed > -0.4) || (speed > 0.9 && side * g.dx > 24)) {
          feel('past');
          // On with the finger's own speed; cleared as it is out of sight, not when the last pixel has come to rest.
          Animated.spring(x, { ...soft(10), restDisplacementThreshold: width * 0.12, restSpeedThreshold: 1e6, toValue: side * width * 1.1, velocity: side * Math.max(0, speed) * 1000 }).start(() => cleared());
        } else back();
      },
      onPanResponderTerminate: back,
    });
  }, [enabled, width, x, back, cleared]);
  const opacity = x.interpolate({ inputRange: [-width * 0.6, 0, width * 0.6], outputRange: [0.2, 1, 0.2], extrapolate: 'clamp' });
  return (
    <Animated.View style={{ opacity, transform: [{ translateX: x }] }} {...pan.panHandlers}>
      {children}
    </Animated.View>
  );
}

/** The foot of the screen that Android looks after, and how far a finger goes there before Android takes it, in dp. */
const FOOT = 56;
const BEGUN = 4;

/**
 * A swipe up that begins at the very foot of the screen. Android takes such a finger away for its own way home, sometimes
 * before the page's own swipe has begun (the owner, 31 Dec: "Some times I am unable to swipe up"): it is meant for this page
 * all the same. Not one of two fingers.
 */
export class FootSwipe {
  private from: { x: number; y: number } | null = null;
  private last = { x: 0, y: 0 };
  begin(x: number, y: number, height: number, fingers = 1) {
    this.from = y > height - FOOT && fingers < 2 ? { x, y } : null;
    this.last = { x, y };
  }
  move(x: number, y: number) {
    this.last = { x, y };
  }
  end() {
    this.from = null;
  }
  /** The finger was taken away: whether it was on its way up. */
  taken(): boolean {
    const { from, last } = this;
    this.from = null;
    return !!from && from.y - last.y > BEGUN && from.y - last.y > Math.abs(last.x - from.x);
  }
}

/**
 * Whether a finger is on a card list that has more to show: a swipe up there moves the list, and must not unlock. At its end
 * it does. And the way to its next cards, for the "2 more" at the foot of the screen.
 */
export class ListTouch {
  private scrolls = false;
  private atEnd = false;
  private inside = false;
  private forward: (() => void) | null = null;
  setScrolls(value: boolean, atEnd = false) {
    this.scrolls = value;
    this.atEnd = value && atEnd;
  }
  setInside(value: boolean) {
    this.inside = value;
  }
  holds() {
    return this.inside && this.scrolls && !this.atEnd;
  }
  /** It lies at its end, where it takes no finger by itself. */
  ended() {
    return this.atEnd;
  }
  setForward(value: (() => void) | null) {
    this.forward = value;
  }
  next() {
    this.forward?.();
  }
}

/** One card of the list, and how many notifications it stands for. */
type ListCard = { key: string; count: number; card: ReactNode };

/**
 * The notification cards, all of them: moved with the finger when there are more than there is room for. `onMore` is
 * told how many notifications wait below the last card in sight.
 */
function CardList({ cards, finger, onMore }: { cards: ListCard[]; finger: ListTouch; onMore: (count: number) => void }) {
  const [view, setView] = useState(0);
  const [content, setContent] = useState(0);
  const scrolls = view > 0 && content > view + 1;
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  // Where each card is, so that one the edge would cut in half is left out until it is scrolled to.
  const [boxes, setBoxes] = useState<Record<string, { y: number; height: number }>>({});
  const [offset, setOffset] = useState(0);
  // At rest at its end the next swipe up is no longer the list's: it unlocks. One down brings the cards before back.
  const atEnd = scrolls && offset >= content - view - 2;
  const [held, setHeld] = useState(false);
  const [ends, setEnds] = useState(false);
  useEffect(() => {
    if (held) return;
    const rested = setTimeout(() => setEnds(atEnd), atEnd ? 150 : 0);
    return () => clearTimeout(rested);
  }, [atEnd, held]);
  const follow = useLatest((down: number) => scroller.current?.scrollTo({ y: Math.min(content - view, Math.max(0, content - view - down)), animated: false }));
  const rest = useLatest((down: number, fast: number) => {
    // It comes to rest with a card at the top, further back the quicker the finger was.
    const at = content - view - down - Math.max(0, fast) * 260;
    const top = cards.reduce((best, { key }) => (boxes[key] && Math.abs(boxes[key].y - at) < Math.abs(best - at) ? boxes[key].y : best), 0);
    scroller.current?.scrollTo({ y: Math.min(content - view, top), animated: true });
    setHeld(false);
  });
  const back = useMemo(
    () =>
      dragging({
        onMoveShouldSetPanResponder: (_e, g) => finger.ended() && g.dy > 8 && g.dy > Math.abs(g.dx),
        onPanResponderGrant: () => setHeld(true),
        onPanResponderMove: (_e, g) => follow(g.dy),
        onPanResponderRelease: (_e, g) => rest(g.dy, g.vy),
        onPanResponderTerminate: (_e, g) => rest(g.dy, 0),
      }),
    [finger, follow, rest],
  );
  const whole = (box?: { y: number; height: number }) =>
    !scrolls || !box || box.height > view || (box.y >= offset - 2 && box.y + box.height <= offset + view + 2);
  const below = cards.filter(({ key }) => boxes[key] && !whole(boxes[key]) && boxes[key].y >= offset - 2);
  const more = below.reduce((n, c) => n + c.count, 0);
  // The soft shadow under the last card runs on below the list: cut off there, it left a straight line across the page.
  // Only a card taller than all the room there is has to end with the list.
  const cut = scrolls && cards.some(({ key }) => boxes[key]?.height > view);
  const next = below.length ? boxes[below[0].key].y : 0;
  useEffect(() => {
    finger.setScrolls(scrolls, ends);
    return () => finger.setScrolls(false);
  }, [finger, scrolls, ends]);
  useEffect(() => {
    finger.setForward(() => scroller.current?.scrollTo({ y: next, animated: true }));
    return () => finger.setForward(null);
  }, [finger, next]);
  useEffect(() => onMore(more), [onMore, more]);
  useEffect(() => () => onMore(0), [onMore]);
  // The phone woken again shows the newest.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && scroller.current?.scrollTo({ y: 0, animated: false }));
    return () => sub.remove();
  }, []);
  return (
    <ScrollView {...SOFT_SCROLL}
      ref={scroller}
      style={[styles.cardScroll, !cut && styles.uncut]}
      // A list that all fits, or has come to its end, lets the swipe up through, to unlock.
      scrollEnabled={scrolls && !ends}
      onScrollBeginDrag={() => setHeld(true)}
      onScrollEndDrag={() => setHeld(false)}
      // "2 more" at the foot says there is more; a grey bar down the screen's edge is no part of a lock screen.
      showsVerticalScrollIndicator={false}
      // A scroll comes to rest with a card at the top.
      snapToOffsets={scrolls ? cards.flatMap((c) => (boxes[c.key] ? [boxes[c.key].y] : [])) : undefined}
      onScroll={(e) => setOffset(e.nativeEvent.contentOffset.y)}
      scrollEventThrottle={32}
      onLayout={(e) => setView(e.nativeEvent.layout.height)}
      onContentSizeChange={(_w, h) => setContent(h)}
      onTouchStart={() => finger.setInside(true)}
      onTouchEnd={() => finger.setInside(false)}
      onTouchCancel={() => finger.setInside(false)}
    >
      <View {...back.panHandlers} style={styles.cards}>
      {cards.map(({ key, card }, i) => (
        <View
          key={key}
          style={{ opacity: whole(boxes[key]) ? 1 : 0 }}
          // Not on show, so not there to be tapped or swiped away either.
          pointerEvents={whole(boxes[key]) ? 'auto' : 'none'}
          onLayout={(e) => {
            const { y, height } = e.nativeEvent.layout;
            setBoxes((was) => (was[key]?.y === y && was[key]?.height === height ? was : { ...was, [key]: { y, height } }));
          }}
        >
          <Arrives order={2 + i} up>
            {card}
          </Arrives>
        </View>
      ))}
      </View>
    </ScrollView>
  );
}

function Notes({
  items: listed,
  config,
  now,
  preview,
  finger,
  onMore,
}: {
  items: Waiting[];
  config: LockConfig;
  now: number;
  preview: boolean;
  finger: ListTouch;
  onMore: (count: number) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  // Cleared here: gone at once, while Android removes them (the list is read again when it does).
  const [cleared, setCleared] = useState<ReadonlySet<string>>(() => new Set());
  // Remembered by key and post time: the same chat posting a new message again comes back as a new card.
  const stamp = (n: Waiting) => `${n.key}|${n.postTime}`;
  const [all, swept] = useLeftovers(listed);
  const left = useMemo(() => all.filter((n) => !cleared.has(stamp(n))), [all, cleared]);
  // What rings has its own card with its own buttons, above the others: folded into its app's stack there was no
  // button to stop it with (the owner's screenshot of 31 Dec).
  const ringing = useMemo(() => left.filter(ringsNow), [left]);
  const items = useMemo(() => left.filter((n) => !ringsNow(n)), [left]);
  const clearKeys = useCallback((those: Waiting[]) => {
    // An alarm goes with its own button; one without any stays, for as long as it rings.
    const list = those.filter((n) => n.clearable !== false || endRinging(n));
    setCleared((prev) => new Set([...prev, ...list.map(stamp)]));
    swept(list);
    for (const n of list) {
      try {
        LauncherKit?.dismissNotification?.(n.key);
      } catch {
        // the listener is reconnecting; the card stays hidden until the list is read again
      }
    }
  }, [swept]);
  if (ringing.length === 0 && (config.privacy === 'none' || items.length === 0)) return null;
  const clears = !preview && !!LauncherKit?.supportsNotificationActions?.();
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
  const hidden = config.privacy !== 'show';
  // Presses one of the alarm's own buttons, without unlocking.
  const press = (n: Waiting, index: number) => {
    if (preview) return;
    tap();
    let done = false;
    try {
      done = !!controlCenter?.notificationAction?.(n.key, index, '');
    } catch (e) {
      noted('LockScreen')(e);
    }
    if (done) setCleared((prev) => new Set([...prev, stamp(n)]));
    else open(n);
  };
  const rings = ringing.map((n) => {
    const end = endButton(n);
    const others = (n.actions ?? []).filter((a) => !a.reply && a !== end).slice(0, 2);
    return (
      <Card key={n.key} dark={config.shade} style={styles.ringCard}>
        <Press onPress={() => open(n)} style={styles.ringTop} accessibilityLabel={`${n.appLabel} is ringing`}>
          <AppBadge packageName={n.packageName} sign={n.icon} size={NOTE_ICON} corner={0.5} />
          <View style={{ flex: 1 }}>
            <Text style={styles.noteTitle} numberOfLines={1}>
              {n.appLabel}
            </Text>
            <Text style={styles.noteSub} numberOfLines={1}>
              {(!hidden && n.title) || 'Ringing'}
            </Text>
          </View>
        </Press>
        <View style={styles.ringKeys}>
          {others.map((a) => (
            <Pressable key={a.index} style={styles.ringKey} onPress={() => press(n, a.index)} accessibilityRole="button" accessibilityLabel={a.title}>
              <Text style={styles.ringKeyText} numberOfLines={1}>
                {a.title}
              </Text>
            </Pressable>
          ))}
          {end && (
            <Pressable style={[styles.ringKey, styles.ringStop]} onPress={() => press(n, end.index)} accessibilityRole="button" accessibilityLabel={end.title}>
              <Text style={styles.ringKeyText} numberOfLines={1}>
                {end.title}
              </Text>
            </Pressable>
          )}
        </View>
      </Card>
    );
  });
  if (config.privacy === 'none' || items.length === 0) return <View style={styles.notes}>{rings}</View>;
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
      <View style={styles.notes}>
      {rings}
      <Pressable
        onPress={() => {
          tap();
          setExpanded(true);
        }}
        style={{ alignSelf: 'center' }}
        accessibilityRole="button"
        accessibilityLabel={`${items.length} ${items.length === 1 ? 'notification' : 'notifications'}. Tap to show`}
      >
        <Card style={styles.countPill}>
          <Ionicons name="notifications" size={15} color="#fff" />
          <Text style={styles.countText}>
            {items.length} {items.length === 1 ? 'notification' : 'notifications'}
          </Text>
        </Card>
      </Pressable>
      </View>
    );
  }

  if (config.notes === 'list') {
    return (
      <View style={styles.notes}>
        {rings}
        {header}
        <CardList
          finger={finger}
          onMore={onMore}
          cards={items.map((n) => ({
            key: n.key,
            count: 1,
            card: (
              <SwipeAway enabled={clears} onClear={() => clearKeys([n])}>
                <Press onPress={() => open(n)} style={styles.softCard} accessibilityLabel={hidden ? `${n.appLabel} notification` : `${n.appLabel}: ${n.title}`}>
                  <NoteCard
                    packageName={n.packageName}
                    sign={n.icon}
                    title={hidden ? n.appLabel : n.title || n.appLabel}
                    line={hidden ? 'Notification' : n.text || n.appLabel}
                    lines={hidden ? 1 : 2}
                    when={ago(n.postTime, now)}
                    dark={config.shade}
                  />
                </Press>
              </SwipeAway>
            ),
          }))}
        />
      </View>
    );
  }

  const cards: ListCard[] = stacks.map((s) => {
    const newest = items.find((n) => n.packageName === s.packageName);
    return {
      key: s.packageName,
      count: s.count,
      card: (
        <SwipeAway enabled={clears} onClear={() => clearKeys(items.filter((n) => n.packageName === s.packageName))}>
          <Press onPress={() => open(newest)} style={styles.softCard} accessibilityLabel={`${s.appLabel}, ${s.count} ${s.count === 1 ? 'notification' : 'notifications'}`}>
            <NoteCard
              packageName={s.packageName}
              sign={newest?.icon}
              title={`${s.appLabel} · ${s.count} ${s.count === 1 ? 'notification' : 'notifications'}`}
              line={(!hidden && (newest?.title || newest?.text)) || (s.count === 1 ? 'Unlock to see it' : 'Unlock to see them')}
              lines={1}
              when={ago(s.latest, now)}
              dark={config.shade}
            />
            {s.count > 1 && (
              // The foot of the card behind this one: a whole card, of which only the last bit shows.
              <View style={styles.peek}>
                <View style={[styles.note, styles.behind, config.shade && styles.cardDark]} />
              </View>
            )}
          </Press>
        </SwipeAway>
      ),
    };
  });
  if (config.notes === 'count') {
    cards.push({
      key: 'less',
      count: 0,
      card: (
        <Pressable onPress={() => setExpanded(false)} accessibilityRole="button" accessibilityLabel="Show fewer notifications" hitSlop={10} style={{ alignSelf: 'center' }}>
          <Text style={styles.more}>Show less</Text>
        </Pressable>
      ),
    });
  }
  return (
    <View style={styles.notes}>
      {rings}
      {header}
      <CardList finger={finger} onMore={onMore} cards={cards} />
    </View>
  );
}

/** The round app icon stands in the round end of its card, with the same space all around it (look 3, chosen by the owner). */
const NOTE_ICON = 40;

/** A notification's card: the app, what it says, and how long ago on the first line's right. */
function NoteCard({ packageName, sign, title, line, lines, when, dark }: { packageName: string; sign?: string | null; title: string; line: string; lines: number; when: string; dark: boolean }) {
  return (
    <GlassCard dark={dark} radius={32} style={styles.note}>
      <AppBadge packageName={packageName} sign={sign} size={NOTE_ICON} corner={0.5} />
      <View style={{ flex: 1 }}>
        <View style={styles.noteTop}>
          <Text style={styles.noteTitle} numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.noteWhen}>{when}</Text>
        </View>
        <Text style={styles.noteSub} numberOfLines={lines}>
          {line}
        </Text>
      </View>
    </GlassCard>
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
  const liquid = useLiquid() && !on;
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
        liquid && styles.liquid,
        pressed && { transform: [{ scale: 0.9 }] },
      ]}
    >
      {liquid && <GlassPlate radius={28} />}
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
 * How far the lock screen has come in, 0 to 1: the light comes on, the clock comes down to its place and the cards rise to
 * theirs, each time the screen is woken. It is put back in the dark, so that nothing is ever seen to vanish first.
 */
function useArrival(on: boolean) {
  const [come] = useState(() => new Animated.Value(on && !reduceMotion() ? 0 : 1));
  useEffect(() => {
    if (!on) return;
    const arrive = () => {
      if (reduceMotion()) come.setValue(1);
      else Animated.spring(come, { ...soft(9), ...RESTS_PART, toValue: 1 }).start();
    };
    if (AppState.currentState !== 'background') arrive();
    const sub = AppState.addEventListener('change', (s) => (s === 'active' ? arrive() : s === 'background' && !reduceMotion() && come.setValue(0)));
    // The home screen waits behind it, and comes forward as the phone is unlocked.
    const unlocked = stage.locked();
    return () => {
      sub.remove();
      unlocked();
    };
  }, [on, come]);
  return come;
}

function camera() {
  try {
    LauncherKit?.openCamera();
  } catch (e) {
    noted('LockScreen')(e);
  }
}

type Props = {
  config: LockConfig;
  preview?: boolean;
  selected?: LockRegion | null;
  onRegion?: (r: LockRegion) => void; edit?: LockEdit };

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
  edit,
}: Props) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const ground = `lock-ground${useId()}`;
  const minute = useMinute();
  const now = minute;
  const steps = useSteps(config.widgets.includes('steps'));
  // Read even with notifications off: an alarm that rings is shown all the same.
  const items = useWaiting(true);
  const status = useLockStatus();
  // The phone's own answer, so the button is right however the torch was last switched.
  // Asking takes the phone a moment, and it is asked for all it knows: only where the button is there to show it, and never for
  // the small pictures of this page in Settings.
  const hasTorch = !preview && (config.left === 'torch' || config.right === 'torch');
  const [torch, setTorch] = useState(() => hasTorch && readTorch());
  useEffect(() => {
    if (!hasTorch) return;
    // Android sends the app no word when the torch changes (from Control Center, say): it is looked at now and then.
    const look = () => AppState.currentState !== 'background' && !callCovers() && setTorch(readTorch());
    const id = setInterval(look, 3000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && look());
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [hasTorch]);
  const weatherState = useWeather(config.info === 'weather' || config.widgets.includes('weather')).state;
  const weather = weatherState.kind === 'ready' ? weatherState.weather : null;
  const next = useNextEvent(config.info === 'event' || config.widgets.includes('event'));
  const event = next.state.kind === 'ready' ? next.state.event : null;
  const buds = useBuds(minute);
  // Read again on the minute: the note may have been changed on the home screen.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const note = useMemo(() => noteLines(), [minute]);

  // What the phone tells of itself takes it a moment: once a minute and as the page comes, not with each picture of the page.
  const asksPhone = config.widgets.some((w) => w === 'storage' || w === 'sound' || w === 'network');
  const [phone, setPhone] = useState(() => (asksPhone ? readPhone() : null));
  useEffect(() => {
    if (!asksPhone) return;
    const look = () => AppState.currentState !== 'background' && !callCovers() && setPhone(readPhone());
    const id = setTimeout(look, 0);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && look());
    return () => {
      clearTimeout(id);
      sub.remove();
    };
  }, [asksPhone, minute]);
  const music = useNowPlaying(config.media);
  // Music or notifications waiting: the Tall clock makes room for them, as there is not space for both.
  const busy = !preview && ((config.media && worthACard(music.playing)) || (config.privacy !== 'none' && items.length > 0));
  const reduce = reduceMotion();
  useUnlocks();
  const [cameAt] = useState(() => new Date());
  const focus = useFocus();
  const focused = preview || edit ? null : focusPicture(focus);
  const background = focused ? { picture: focused, photo: '' } : wallpaperOf(config, now, preview || edit ? undefined : cameAt);
  const { picture } = background;
  // Your own photo's person or thing, when it was cut out.
  const cutout = background.photo && config.wallpaper === 'photo' && config.depth ? config.cutout : '';
  const depth = picture ? config.depth : !!cutout;
  const saver = usePowerSave();
  // Still in the editor's pictures, on Battery saver and with "Remove animations".
  const moving = !!picture && config.live && !preview && !saver && !reduce;
  // The date would be hidden under the wallpaper's front: it goes above the clock then.
  const dateAt = depth && config.date === 'below' ? 'above' : config.date;

  // Swipe up: the page follows the finger, the wallpaper zooms in, then Android's unlock takes over.
  // Swipe left: the camera.
  const [lift] = useState(() => new Animated.Value(0));
  const [gesture] = useState(() => new Crossing());
  const [finger] = useState(() => new ListTouch());
  const [atFoot] = useState(() => new FootSwipe());
  const arrival = useArrival(!preview);
  // Notifications below the last card in sight.
  const [more, setMore] = useState(0);
  const settleBack = useCallback(() => {
    gesture.reset();
    Animated.spring(lift, { ...soft(11), ...RESTS, toValue: 0 }).start();
  }, [lift, gesture]);
  // As in LockSwipe.kt, which hears of the swipes that do not get here.
  const threshold = height * 0.12;
  const pan = useMemo(
    () =>
      dragging({
        // A new finger: whether it is on the list, the list says next. Its last "gone" may never have come.
        onStartShouldSetPanResponderCapture: () => {
          finger.setInside(false);
          return false;
        },
        onMoveShouldSetPanResponder: (_e, g) =>
          !preview && ((g.dy < -8 && Math.abs(g.dy) > Math.abs(g.dx) && !finger.holds()) || (g.dx < -14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5)),
        onPanResponderMove: (_e, g) => {
          if (Math.abs(g.dx) > Math.abs(g.dy)) return;
          lift.setValue(Math.min(0, g.dy));
          if (gesture.cross(g.dy < -threshold)) feel('past');
        },
        onPanResponderRelease: (_e, g) => {
          if (Math.abs(g.dx) > Math.abs(g.dy) && g.dx < -width * 0.25) {
            tap();
            settleBack();
            camera();
            return;
          }
          if (g.dy < -threshold || (g.vy < -0.4 && g.dy < -36)) {
            Animated.spring(lift, { ...soft(14), ...RESTS, toValue: -height * 0.35, velocity: Math.min(0, g.vy) * 1000, overshootClamping: true }).start();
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

  const footTouches = {
    onTouchStart: ({ nativeEvent: e }: GestureResponderEvent) => atFoot.begin(e.pageX, e.pageY, height, e.touches.length),
    onTouchMove: ({ nativeEvent: e }: GestureResponderEvent) => atFoot.move(e.pageX, e.pageY),
    onTouchEnd: () => atFoot.end(),
    onTouchCancel: () => {
      if (atFoot.taken()) unlock();
    },
  };

  const fade = lift.interpolate({ inputRange: [-height * 0.35, 0], outputRange: [0, 1], extrapolate: 'clamp' });
  const along = (atRest: number, gone: number) => lift.interpolate({ inputRange: [-height * 0.35, 0], outputRange: [reduce ? atRest : gone, atRest], extrapolate: 'clamp' });
  const light = (dark: number, lit: number) => arrival.interpolate({ inputRange: [0, 1], outputRange: [dark, lit], extrapolate: 'clamp' });
  // The wallpaper comes to rest as the screen lights up, and towards the eye on the swipe up. Not with "Remove animations".
  const zoom = Animated.multiply(along(1, 1.16), light(1.12, 1));
  // As dark at the end as the home screen is that comes forward after it (src/takeOff.ts).
  const shade = Animated.add(along(0, 0.32), light(0.45, 0));
  const hour = now.getHours();
  const night = hour >= 20 || hour < 6;
  // Night or on the charger: a smaller, darker clock with the charge and the next alarm under it.
  const glance = config.glance && !preview && (night || !!status?.charging);
  const dim = config.dim + (config.nightDim && night ? 0.28 : 0) + (glance ? 0.1 : 0);
  const stale = weather && weatherAge(weather.at, now.getTime());
  const extra =
    config.info === 'weather' && weather && !config.widgets.includes('weather')
      ? `${describeWeather(weather.code).label} ${weather.temp}°${stale ? ` (${stale})` : ''}`
      : config.info === 'event' && event && !config.widgets.includes('event')
        ? eventWhen(event, now).line
        : '';
  const look: ClockLook = {
    style: config.style,
    font: config.font,
    color: config.color,
    spread: config.spread,
    finish: config.finish,
    clarity: config.clarity,
    weight: config.weight,
    size: glance ? Math.min(config.clockSize, config.style === 'lines' ? 190 : config.finish === 'glass' ? 150 : 110) : config.clockSize,
  };
  // A photo hangs where it hangs: a clock further down would be behind what is on it.
  const low = config.position === 'middle' || config.position === 'lower';
  const clockTop = config.position === 'middle' ? height * 0.12 : config.position === 'lower' ? height * 0.24 : 6;
  // With depth the clock ends above the wallpaper's middle, so the time stays readable.
  const clockMost = height * (busy ? 0.2 : depth ? 0.34 : 0.4);
  // Where the clock is: about there until it is laid out, then to the point.
  const parts = useRef({ page: NaN, area: NaN, box: NaN, tall: NaN });
  const [seen, setSeen] = useState<{ top: number; foot: number } | null>(null);
  const measure = (part: Partial<typeof parts.current>) => {
    const p = Object.assign(parts.current, part);
    const top = p.page + p.area + p.box;
    if (Number.isNaN(top + p.tall)) return;
    setSeen((was) => (was && Math.abs(was.top - top) < 1 && Math.abs(was.foot - top - p.tall) < 1 ? was : { top, foot: top + p.tall }));
  };
  const about = insets.top + (edit ? 60 : 8) + 17 + clockTop + (dateAt === 'above' ? 35 : 4);
  // Only a large clock may have the wallpaper's front over its foot: small words there would be lost.
  const together = config.style === 'small' || dateAt === 'day' || dateAt === 'leaf' || dateAt === 'beside';
  // In the editor each of the two has a frame round it.
  const wide = width - (edit && together ? 90 : 40);
  const whole = seen ?? { top: about, foot: about + Math.min(clockMost, look.size) };
  // In two lines only the lower one may be behind the wallpaper's front, and no more of it than of a clock in one.
  const clockAt = look.style === 'lines' ? { top: (whole.top + whole.foot) / 2, foot: whole.foot } : whole;
  const hang = useHang(picture, { width, height }, depth && config.style !== 'small' && dateAt !== 'day' ? clockAt : null, { moving, still: preview });
  // Told once it hangs still: what hides the phone's own lock screen for as long as this one is not there yet.
  const { photo } = background;
  const place = hang?.place ?? null;
  const own = !preview && !edit && width < height;
  useEffect(() => {
    if (!own) return;
    const tell = () => tellLockPicture({ picture, photo }, place, Math.min(0.7, dim));
    // One whose turn has come is told at once: made in the dark, this page may rest until the phone is woken, and the one before
    // would be seen first.
    if (config.wallpaper === 'several') tell();
    const id = setTimeout(tell, 1200);
    return () => clearTimeout(id);
    // The place is made anew with each drawing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [own, picture?.id, photo, place?.left, place?.top, place?.width, dim]);
  // The clock rises a little faster than the page on the swipe up, for depth.
  const clockLift = lift.interpolate({ inputRange: [-height, 0], outputRange: [reduce ? 0 : -height * 0.15, 0], extrapolate: 'clamp' });
  const infoLine = <LockDate now={now} look={look} place={config.style === 'small' ? 'above' : dateAt} extra={together ? '' : extra} maxWidth={config.style === 'small' ? wide * 0.55 : dateAt === 'beside' ? wide * 0.3 : wide} />;
  const clock = (
    <LockClock
      now={now}
      format={(d) => clockText(d, config)}
      look={{ ...look, size: clockSizeWith(dateAt, look) }}
      maxWidth={clockWidthWith(dateAt, look.style, wide)}
      maxHeight={clockMost}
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
    steps: steps.count,
    eventNote:
      next.state.kind === 'ready'
        ? { title: 'No events', detail: 'Nothing in the next 7 days' }
        : { title: 'Calendar', detail: next.state.kind === 'needs-permission' ? 'Allow it on the home screen' : 'Loading…' },
    note,
    names: config.names,
    phone,
  };
  // In the editor the date is a part of its own to tap, and is there to tap even while hidden.
  const dateLine = edit ? (
    <Pressable accessibilityRole="button" accessibilityLabel="Edit date" onPress={edit.onDate} style={[styles.dateEdit, together && config.date !== 'hidden' && styles.beside]}>
      <Tag above={config.style === 'small'}>Date</Tag>
      {config.date === 'hidden' ? <Text style={styles.countText}>DATE HIDDEN</Text> : infoLine}
    </Pressable>
  ) : (
    infoLine
  );
  const widgetRow = <WidgetRow ids={config.widgets} ctx={ctx} dark={config.shade} edit={edit} />;
  const widgets = edit ? (
    config.widgets.length === 0 ? (
      <Pressable accessibilityRole="button" accessibilityLabel="Add widgets" onPress={edit.onAddWidgets} style={[styles.editBox, styles.addBox]}>
        <Ionicons name="add-circle-outline" size={22} color="#fff" />
        <Text style={styles.countText}>ADD WIDGETS</Text>
      </Pressable>
    ) : (
      <View style={styles.widgetsEdit}>
        <Tag>Widgets</Tag>
        <MovableWidgets place={config.widgetsAt} onMove={edit.onMoveWidgets}>
          {widgetRow}
        </MovableWidgets>
      </View>
    )
  ) : (
    <Region preview={preview} id="widgets" selected={selected} onRegion={onRegion} style={styles.widgetArea}>
      {config.widgets.length > 0 ? (
        widgetRow
      ) : preview && onRegion ? (
        <Text style={[styles.more, { paddingVertical: 10 }]}>Tap to add widgets</Text>
      ) : null}
    </Region>
  );
  // The most the size can usefully be: beyond it the digits are as tall as this screen lets them.
  const tallest = Math.min(CLOCK_MAX, Math.ceil(height * 0.4));

  // Full: the charger is still in, but nothing charges any more.
  const glanceLine = !status?.charging ? '' : status.battery === 100 ? 'Fully charged' : `⚡ Charging${status.battery != null ? ` · ${status.battery}%` : ''}`;

  // Another app opens behind Android's lock: ask to unlock, so that it can be seen.
  const open = (app: Promise<unknown>) => {
    app.catch(noted('LockScreen'));
    unlock();
  };
  const press = (kind: LockButton) => {
    switch (kind) {
      case 'torch':
        try {
          if (controlCenter) {
            const next = !readTorch();
            if (controlCenter.set('torch', next ? 1 : 0) === 'ok') setTorch(next);
          } else {
            setTorch(!!LauncherKit?.toggleTorch());
          }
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
  const corner = (side: 'left' | 'right') => (
    <View>
      {edit && config[side] === 'none' ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Add ${side} button`} onPress={() => edit.onAddButton(side)} style={[styles.corner, styles.cornerAdd]}>
          <Ionicons name="add" size={24} color="#fff" />
        </Pressable>
      ) : (
        <CornerButton kind={config[side]} on={isOn(config[side])} onPress={() => press(config[side])} preview={preview} />
      )}
      {edit && config[side] !== 'none' && <Minus label={`${side} button`} onPress={() => edit.onRemoveButton(side)} />}
    </View>
  );
  // Without the two buttons their room is the notifications', but for the words at the foot. "2 more" stands at the
  // right, over that button or in its place: its room is kept from the fourth card on, whether it shows or not, so that the list never jumps under the finger.
  const long = !preview && config.privacy !== 'none' && items.length > 3;
  const buttons = edit || config.left !== 'none' || config.right !== 'none';
  const moreAt = config.right === 'none' ? 14 : BUTTONS_HEIGHT - 4;
  const foot = long && config.right !== 'none' ? moreAt + MORE_HEIGHT : buttons ? BUTTONS_HEIGHT : HINT_HEIGHT;

  return (
    <Arrival value={preview ? null : arrival}>
    <WallpaperInk {...background} reads={fromWallpaper(config.color)}>
    <GlassOver id={ground}>
    <View style={StyleSheet.absoluteFill} {...(preview ? {} : pan.panHandlers)} {...(preview ? {} : footTouches)}>
      {/* All that lies behind the glass, by this name; held together, or the phone would not find it. */}
      <View nativeID={ground} collapsable={false} pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: zoom }] }]}>
          <LockBackdrop {...background} hang={hang} soft={!preview} />
        </Animated.View>
        <LinearGradient colors={['rgba(0,0,0,0.25)', 'rgba(0,0,0,0)']} style={styles.shadeTop} pointerEvents="none" />
        {!depth && <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.35)']} style={styles.shadeFoot} pointerEvents="none" />}
        {dim > 0 && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(0,0,0,${Math.min(0.7, dim)})` }]} />}
      </View>

      <Animated.View
        style={[
          styles.page,
          { paddingTop: insets.top + (edit ? 60 : 8), paddingBottom: Math.max(insets.bottom, 12) + foot + (edit ? EDIT_BAR_HEIGHT : 0), opacity: fade, transform: [{ translateY: lift }, { scale: along(1, 0.94) }] },
        ]}
      >
        <Pressable
          onLayout={(e) => measure({ page: e.nativeEvent.layout.y })}
          onLongPress={preview ? undefined : customize}
          delayLongPress={600}
          // In the editor's picture it does nothing: to a screen reader it was a button with no name.
          accessible={!preview}
          accessibilityHint="Touch and hold to customize the lock screen"
        >
          {!edit && (
            <Arrives order={0}>
              <Padlock onPress={preview ? undefined : unlock} />
            </Arrives>
          )}
          <Region preview={preview} id="clock" selected={selected} onRegion={onRegion} style={[styles.clockArea, { marginTop: clockTop }]} onPlace={(area) => measure({ area })}>
            <Arrives order={1}>
            <Animated.View style={{ transform: [{ translateY: clockLift }] }}>
              {/* Clear of the figures, which start at the very top of their own box. */}
              {!together && (dateAt === 'above' || dateAt === 'chip') && <View style={styles.dateAbove}>{dateLine}</View>}
              <View onLayout={(e) => measure({ box: e.nativeEvent.layout.y, tall: e.nativeEvent.layout.height })}>
                <Together
                  now={now}
                  look={look}
                  place={dateAt}
                  extra={extra}
                  maxWidth={wide}
                  date={(config.date !== 'hidden' || !!edit) && dateLine}
                  clock={
                    edit ? (
                      <Pressable accessibilityRole="button" accessibilityLabel="Font and colour" onPress={edit.onClock} style={[styles.clockEdit, together && styles.beside]}>
                        <Tag above={config.style === 'small'}>Clock</Tag>
                        {clock}
                      </Pressable>
                    ) : (
                      clock
                    )
                  }
                />
              </View>
              {!together && (dateAt === 'below' || (!!edit && config.date === 'hidden')) && <View style={styles.dateBelow}>{dateLine}</View>}
            </Animated.View>
            </Arrives>
          </Region>
          {edit && config.style !== 'small' && <Grip label="Clock height" value={Math.min(config.clockSize, tallest)} min={CLOCK_MIN} max={tallest} per={1} onChange={edit.onResize} />}
        </Pressable>
        {depth && (
          // The wallpaper's front, over the clock's foot: held still while the page swipes up, as part of the wallpaper.
          // It is dimmed in its own shape: a dark sheet here would lie over the clock and the date too.
          <Animated.View pointerEvents="none" style={[styles.front, { width, height, transform: [{ scale: along(1, 1 / 0.94) }, { translateY: Animated.multiply(lift, -1) }, { scale: zoom }] }]}>
            {cutout ? low || <Image source={{ uri: cutout }} fadeDuration={0} style={styles.wallpaper} resizeMode="cover" /> : !!hang && <LockFront picture={picture} hang={hang} dim={Math.min(0.7, dim)} soft={!preview} />}
            <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.35)']} style={styles.shadeFoot} />
          </Animated.View>
        )}
        {glance && !!glanceLine && (
          <Arrives order={2}>
            <Text style={styles.glance}>{glanceLine}</Text>
          </Arrives>
        )}
        {config.widgetsAt === 'top' && <Arrives order={2}>{widgets}</Arrives>}
        <View style={[styles.rest, styles.below]}>
          {/* The editor's page keeps to what can be changed on it. */}
          {!edit && config.media && (
            <Arrives order={1} up>
              <NowPlayingCard music={music} dark={config.shade} big={config.bigMedia} />
            </Arrives>
          )}
          {!edit && (
            <Region preview={preview} id="notes" selected={selected} onRegion={onRegion} style={styles.shrink}>
              {preview && (config.privacy === 'none' || items.length === 0) ? (
                onRegion && (
                  <Text style={[styles.more, { paddingVertical: 10 }]}>
                    {config.privacy === 'none' ? 'Notifications: off' : 'Notifications show here'}
                  </Text>
                )
              ) : (
                <Notes items={items} config={config} now={now.getTime()} preview={preview} finger={finger} onMore={setMore} />
              )}
            </Region>
          )}
          <View style={styles.rest} />
          {config.widgetsAt === 'bottom' && (
            <Arrives order={3} up>
              {widgets}
            </Arrives>
          )}
        </View>
      </Animated.View>

      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 12) }]} pointerEvents="box-none">
        <Region preview={preview} id="buttons" selected={selected} onRegion={onRegion} style={styles.corners}>
          <View style={styles.cornersRow} pointerEvents="box-none">
            <Arrives order={4} side={-1} up>
              {corner('left')}
            </Arrives>
            <Arrives order={4} side={1} up>
              {corner('right')}
            </Arrives>
          </View>
        </Region>
      </View>
      {!preview && more > 0 && (
        <Animated.View pointerEvents="box-none" style={[styles.moreAt, { bottom: Math.max(insets.bottom, 12) + moreAt, opacity: fade }]}>
          <Press onPress={() => finger.next()} accessibilityLabel={`${more} more ${more === 1 ? 'notification' : 'notifications'}. Show them`} style={[styles.clearChip, styles.moreChip]}>
            <Text style={styles.clearChipText}>{more} more</Text>
            <Ionicons name="chevron-down" size={16} color="#fff" style={styles.moreText} />
          </Press>
        </Animated.View>
      )}
      {!preview && (
        // As wide as the screen and over the two round buttons: it must not take their touches.
        <View pointerEvents="none" style={[styles.atFoot, { bottom: Math.max(insets.bottom, 12) + 10 }]}>
          <Arrives order={4} up>
            <SwipeHint lift={lift} crossing={gesture} still={reduce || saver} />
          </Arrives>
        </View>
      )}
      {!preview && <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.dark, { opacity: shade }]} />}
      {!preview && <EmergencyCard top={insets.top + 2} onDialPad={unlock} />}
    </View>
    </GlassOver>
    </WallpaperInk>
    </Arrival>
  );
}

/** The screen Android shows when the phone is woken (native LockScreenActivity, component "lockscreen"). */
export default function LockScreenRoot() {
  const [config, setConfig] = useState(() => {
    // Made anew each time the phone is locked, in the dark: with "Every unlock" the next wallpaper is there from the start.
    countUnlock();
    return loadLock();
  });
  useEffect(lockScreenShown, []);
  // A screen left behind by Home comes back as it was: read the settings again, in case they were changed.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setConfig(loadLock()));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const keeps = !front() && !messagesInFront();
      if (keeps) console.log('Back: kept by the lock screen');
      return keeps;
    });
    return () => sub.remove();
  }, []);
  return (
    <SafeArea>
      <BarWords of="over" />
      <View style={styles.fill}>
        <LockScreen config={config} />
      </View>
    </SafeArea>
  );
}

/** The corner buttons with the space round them, which the page stays clear of. */
const BUTTONS_HEIGHT = 80;
/** The same without the buttons: room for "Swipe up to unlock". */
const HINT_HEIGHT = 62;
/** "2 more" over the right button, with a hair of space above it: a card more has room so. */
const MORE_HEIGHT = 24;
/** The editor’s four buttons, over the round ones: the widgets at the foot stay clear of them. */
const EDIT_BAR_HEIGHT = 84;

/** The lit edge of a glass button. */
// So that white words stay readable on a bright wallpaper.
const LIFT = { textShadowColor: 'rgba(0,0,0,0.45)', textShadowRadius: 4 };

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000000' },
  page: { flex: 1, paddingHorizontal: 14 },
  rest: { flex: 1 },
  // Clear of the widgets: "Clear all" touched the one above it.
  below: { paddingTop: 10 },
  clockArea: { marginTop: 6, paddingVertical: 2 },
  front: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
  shadeTop: { position: 'absolute', left: 0, right: 0, top: 0, height: '40%' },
  shadeFoot: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '45%' },
  dateAbove: { marginBottom: 14 },
  dateBelow: { marginTop: 14 },
  widgetArea: { marginTop: 10 },
  widgetRow: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  tileSlot: { flex: 1, maxWidth: 76 },
  tile: { height: 62, borderRadius: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  tileValue: { color: '#fff', fontSize: 17, fontWeight: '700', ...LIFT },
  tileLabel: { color: 'rgba(230,235,250,0.92)', fontSize: 13, marginTop: 1, ...LIFT },
  addTile: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.7)' },
  editBox: {
    marginTop: 14,
    padding: 10,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.65)',
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  // The name sits on the box's edge, clear of the clock's round grip above it.
  widgetsEdit: { marginTop: 14 },
  inFrame: { marginTop: 0 },
  addBox: { height: 82, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  dateEdit: { alignSelf: 'center', minWidth: 200, alignItems: 'center', marginVertical: 6, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 18, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.65)' },
  // Clock and date side by side, each in a frame no larger than itself.
  beside: { alignSelf: 'center', minWidth: 0, marginVertical: 0, paddingVertical: 10, paddingHorizontal: 10 },
  tag: { backgroundColor: '#0A84FF', borderRadius: 9, paddingHorizontal: 8, paddingVertical: 2 },
  tagOn: { position: 'absolute', top: -10, right: 10, zIndex: 1 },
  tagAbove: { position: 'absolute', top: -24, left: -40, right: -40, zIndex: 1, alignItems: 'center' },
  tagText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  clockEdit: { alignSelf: 'stretch', alignItems: 'center', borderRadius: 20, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.65)', backgroundColor: 'rgba(255,255,255,0.07)', paddingVertical: 8 },
  cornerAdd: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.7)', backgroundColor: 'transparent' },
  moveChip: { flexDirection: 'row', alignSelf: 'center', alignItems: 'center', gap: 5, paddingTop: 8 },
  moveText: { color: '#fff', fontSize: 13 },
  wallpaper: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' },
  card: { borderRadius: 32, ...CRYSTAL },
  // Its glass is drawn by the phone (LiquidGlass.kt).
  liquid: { backgroundColor: 'transparent', experimental_backgroundImage: undefined, boxShadow: undefined },
  // The "Darker cards" switch: smoked glass, the same edge.
  cardDark: { backgroundColor: 'rgba(12,12,20,0.45)' },
  region: { borderWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.55)', borderRadius: 18 },
  regionOn: { borderColor: '#0A84FF', backgroundColor: 'rgba(10,132,255,0.10)' },
  media: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, height: 76, marginBottom: 10, borderRadius: 26 },
  art: { width: 50, height: 50, borderRadius: 10 },
  artBig: { width: 60, height: 60, borderRadius: 14 },
  mediaBig: { padding: 14, gap: 10, marginBottom: 10, borderRadius: 36 },
  mediaAbout: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mediaControls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  artEmpty: { backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  liveTitle: { color: '#fff', fontSize: 15, fontWeight: '600', ...LIFT },
  liveSub: { color: 'rgba(200,210,235,0.9)', fontSize: 13, marginTop: 1, ...LIFT },
  liveValue: { color: '#fff', fontSize: 20, fontWeight: '700' },
  notes: { gap: 8, flexShrink: 1 },
  shrink: { flexShrink: 1 },
  // Out to the screen's edges, so that a card swiped away is not cut off short of them.
  cardScroll: { flexGrow: 0, marginHorizontal: -14 },
  uncut: { overflow: 'visible' },
  cards: { gap: 8, paddingHorizontal: 14 },
  softCard: { alignItems: 'stretch' },
  noteHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 6, marginBottom: 2 },
  noteHeadText: { color: '#fff', fontSize: 15, fontWeight: '600', ...LIFT },
  clearChip: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36, paddingHorizontal: 16, borderRadius: 18, ...CRYSTAL },
  clearChipText: { color: '#fff', fontSize: 14, fontWeight: '600', ...LIFT },
  atFoot: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  hintText: { color: 'rgba(255,255,255,0.92)', fontSize: 14, fontWeight: '600', textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 4 },
  glance: { color: 'rgba(255,255,255,0.9)', fontSize: 13, textAlign: 'center', marginTop: 8, marginBottom: 12 },
  // A little shade in the glass: the words must read where a bright line of the wallpaper runs behind them.
  note: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingLeft: 8, paddingRight: 16, paddingVertical: 7, backgroundColor: 'rgba(38,20,30,0.3)' },
  ringCard: { gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 24, backgroundColor: 'rgba(38,20,30,0.3)' },
  ringTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  ringKeys: { flexDirection: 'row', gap: 8 },
  ringKey: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderRadius: 22, ...CRYSTAL },
  ringStop: { backgroundColor: '#E5383B' },
  ringKeyText: { color: '#fff', fontSize: 15, fontWeight: '600', ...LIFT },
  noteTop: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  noteTitle: { flex: 1, color: '#fff', fontSize: 15, fontWeight: '600', ...LIFT },
  noteSub: { color: 'rgba(240,244,252,0.96)', fontSize: 13.5, marginTop: 1, ...LIFT },
  noteWhen: { color: 'rgba(240,244,252,0.92)', fontSize: 13, ...LIFT },
  // As narrow as where the front card's foot is straight, so that no gap shows at its round corners.
  peek: { height: 8, marginHorizontal: 24, overflow: 'hidden' },
  // Without a shadow of its own: cut off by the peek, that was a dark box with square corners.
  behind: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 57, borderRadius: 32, experimental_backgroundImage: CRYSTAL.experimental_backgroundImage },
  more: { color: 'rgba(255,255,255,0.75)', fontSize: 13, textAlign: 'center' },
  countPill: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 20 },
  countText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  // In line with the cards' edge, as "Clear all".
  moreAt: { position: 'absolute', right: 14 },
  moreChip: { minHeight: 32 },
  moreText: { color: '#fff', ...LIFT },
  dark: { backgroundColor: '#000000' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  corners: { alignSelf: 'stretch', marginHorizontal: 26, marginBottom: 10 },
  cornersRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 2 },
  corner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    ...CRYSTAL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cornerOn: { backgroundColor: '#FFFFFF', experimental_backgroundImage: undefined },
});
