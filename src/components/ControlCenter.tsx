import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  Animated,
  Image,
  LayoutAnimation,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptic } from '../haptics';
import { usePowerSave } from '../hooks/powerSave';

import {
  LauncherKit,
  type AudioOutput,
  type ControlStatus,
  type RingerMode,
  type SystemPanel,
  type TileKind,
} from '../../modules/launcher-kit';
import { launchIntent, openClockApp } from '../launch';
import { recordTileTap } from '../support/tileLog';
import { INSTANT_KINDS, readInstantSwitches, setSwitchInstantly } from '../hooks/instantSwitches';
import { every, onStatusChanged } from '../hooks/changeEvents';
import { openApp } from './InstalledAppIcon';
import { useTopEdge } from '../hooks/useEdgeTrigger';
import { usePanelSwitch } from '../hooks/usePanelSwitch';
import { backdropOpacity, type SheetController } from '../hooks/useHomeSheets';
import { useNowPlaying } from '../widgets/useWidgetData';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { md, usePixel } from '../pixel/md';
import { BatteryIcon } from './BatteryIcon';
import { PanelStatusBar } from './PanelStatusBar';
import { Frost } from './Frost';
import { Slider } from './Slider';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** A shortcut the user can show: built only when it is on screen. */
type TileDef = { id: string; icon: IconName; label: string; render: (wide: boolean) => ReactNode };

/**
 * The shortcuts shown until the user changes them: the switches people reach for, all on one page. Shortcuts
 * that only open an app (already on the home screen) can be added back with Edit.
 */
const DEFAULT_TILES = ['torch', 'calc', 'cam', 'rec', 'rotate', 'alarm', 'timer', 'loc', 'bat', 'auto', 'hot', 'dark', 'nfc'];
const SIZES_KEY = 'controlTileSizes';
const FOCUS_KEY = 'focusMode';

type Focus = 'off' | 'dnd' | 'sleep' | 'work';
const FOCUS: { id: Focus; label: string; icon: IconName; note: string }[] = [
  { id: 'off', label: 'Off', icon: 'moon-outline', note: 'Everything as usual' },
  { id: 'dnd', label: 'Do Not Disturb', icon: 'moon', note: 'Calls and alerts stay quiet' },
  { id: 'sleep', label: 'Sleep', icon: 'bed', note: 'Quiet, screen dimmed, dark theme' },
  { id: 'work', label: 'Work', icon: 'briefcase', note: 'Vibrate only, alerts still come in' },
];
const TIMER_PRESETS = [1, 5, 10, 15];
/** Room under each shortcut for its name. */
const LABEL_H = 17;
/** How long a switch shows the new state while the phone catches up. */
const OPTIMISTIC_MS = 4000;
const TILES_KEY = 'controlTiles';

/** Every other system shortcut the user can add: a label, an icon, and the Android screen it opens. */
const SYSTEM_SHORTCUTS: { id: string; icon: IconName; label: string; action: string; color: string }[] = [
  { id: 'x-network', icon: 'cellular', label: 'Network', action: 'android.settings.WIRELESS_SETTINGS', color: '#0A84FF' },
  { id: 'x-mobile', icon: 'cellular-outline', label: 'Mobile network', action: 'android.settings.NETWORK_OPERATOR_SETTINGS', color: '#30D158' },
  { id: 'x-roaming', icon: 'earth', label: 'Roaming', action: 'android.settings.DATA_ROAMING_SETTINGS', color: '#40C8E0' },
  { id: 'x-wifi-list', icon: 'wifi-outline', label: 'Wi‑Fi networks', action: 'android.settings.WIFI_SETTINGS', color: '#0A84FF' },
  { id: 'x-night', icon: 'partly-sunny', label: 'Night light', action: 'android.settings.NIGHT_DISPLAY_SETTINGS', color: '#FF9F0A' },
  { id: 'x-saver', icon: 'leaf', label: 'Battery saver', action: 'android.settings.BATTERY_SAVER_SETTINGS', color: '#30D158' },
  { id: 'x-optimise', icon: 'speedometer', label: 'Battery usage', action: 'android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS', color: '#30D158' },
  { id: 'x-dnd', icon: 'notifications-off', label: 'Do not disturb', action: 'android.settings.ZEN_MODE_SETTINGS', color: '#7D7AFF' },
  { id: 'x-notif', icon: 'notifications', label: 'Notifications', action: 'android.settings.ALL_APPS_NOTIFICATION_SETTINGS', color: '#FF453A' },
  { id: 'x-apps', icon: 'apps', label: 'Apps', action: 'android.settings.APPLICATION_SETTINGS', color: '#0A84FF' },
  { id: 'x-allapps', icon: 'grid', label: 'All apps', action: 'android.settings.MANAGE_ALL_APPLICATIONS_SETTINGS', color: '#BF5AF2' },
  { id: 'x-default', icon: 'checkmark-done', label: 'Default apps', action: 'android.settings.MANAGE_DEFAULT_APPS_SETTINGS', color: '#30D158' },
  { id: 'x-home', icon: 'home', label: 'Home app', action: 'android.settings.HOME_SETTINGS', color: '#FF9F0A' },
  { id: 'x-storage', icon: 'server', label: 'Storage', action: 'android.settings.INTERNAL_STORAGE_SETTINGS', color: '#64D2FF' },
  { id: 'x-security', icon: 'lock-closed', label: 'Security', action: 'android.settings.SECURITY_SETTINGS', color: '#30D158' },
  { id: 'x-privacy', icon: 'eye-off', label: 'Privacy', action: 'android.settings.PRIVACY_SETTINGS', color: '#5E5CE6' },
  { id: 'x-finger', icon: 'finger-print', label: 'Fingerprint', action: 'android.settings.FINGERPRINT_ENROLL', color: '#FF375F' },
  { id: 'x-access', icon: 'accessibility', label: 'Accessibility', action: 'android.settings.ACCESSIBILITY_SETTINGS', color: '#0A84FF' },
  { id: 'x-caption', icon: 'chatbox-ellipses', label: 'Captions', action: 'android.settings.CAPTIONING_SETTINGS', color: '#64D2FF' },
  { id: 'x-date', icon: 'time', label: 'Date & time', action: 'android.settings.DATE_SETTINGS', color: '#FF9F0A' },
  { id: 'x-lang', icon: 'language', label: 'Language', action: 'android.settings.LOCALE_SETTINGS', color: '#BF5AF2' },
  { id: 'x-keyboard', icon: 'keypad', label: 'Keyboard', action: 'android.settings.INPUT_METHOD_SETTINGS', color: '#8E9AAF' },
  { id: 'x-voice', icon: 'mic', label: 'Voice input', action: 'android.settings.VOICE_INPUT_SETTINGS', color: '#FF453A' },
  { id: 'x-sync', icon: 'sync', label: 'Accounts & sync', action: 'android.settings.SYNC_SETTINGS', color: '#0A84FF' },
  { id: 'x-print', icon: 'print', label: 'Printing', action: 'android.settings.ACTION_PRINT_SETTINGS', color: '#8E9AAF' },
  { id: 'x-dream', icon: 'cloudy-night', label: 'Screen saver', action: 'android.settings.DREAM_SETTINGS', color: '#7D7AFF' },
  { id: 'x-usage', icon: 'bar-chart', label: 'Usage access', action: 'android.settings.USAGE_ACCESS_SETTINGS', color: '#40C8E0' },
  { id: 'x-about', icon: 'information-circle', label: 'About phone', action: 'android.settings.DEVICE_INFO_SETTINGS', color: '#98989F' },
  { id: 'x-dev', icon: 'code-slash', label: 'Developer options', action: 'android.settings.APPLICATION_DEVELOPMENT_SETTINGS', color: '#30D158' },
  { id: 'x-wallpaper', icon: 'image', label: 'Wallpaper', action: 'android.intent.action.SET_WALLPAPER', color: '#FF6482' },
  { id: 'x-video', icon: 'film', label: 'Video camera', action: 'android.media.action.VIDEO_CAMERA', color: '#FF453A' },
  { id: 'x-assist', icon: 'sparkles', label: 'Voice assistant', action: 'android.intent.action.VOICE_COMMAND', color: '#BF5AF2' },
  { id: 'x-dial', icon: 'keypad-outline', label: 'Keypad', action: 'android.intent.action.DIAL', color: '#30D158' },
];

function loadSizes(): Record<string, 'wide'> {
  try {
    const raw = LauncherKit?.getSetting(SIZES_KEY);
    return raw ? (JSON.parse(raw) as Record<string, 'wide'>) : {};
  } catch {
    return {};
  }
}

function loadFocus(): Focus {
  const v = LauncherKit?.getSetting(FOCUS_KEY);
  return v === 'dnd' || v === 'sleep' || v === 'work' ? v : 'off';
}

/** Starts a timer in the phone's Clock app; opens its timers page where it can't be started directly. */
async function startTimer(minutes: number) {
  try {
    await launchIntent('android.intent.action.SET_TIMER', {
      extra: {
        'android.intent.extra.alarm.LENGTH': minutes * 60,
        'android.intent.extra.alarm.SKIP_UI': true,
        'android.intent.extra.alarm.MESSAGE': `${minutes} min`,
      },
      flags: 0x10000000,
    });
    return true;
  } catch {
    await launchIntent('android.intent.action.SHOW_TIMERS').catch(() => {});
    return false;
  }
}

function loadTiles(): string[] {
  try {
    const raw = LauncherKit?.getSetting(TILES_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : null;
    if (Array.isArray(list) && list.every((x) => typeof x === 'string')) {
      // The Timer shortcut is new: added once after Alarms for people who already arranged their tiles.
      if (!list.includes('timer') && LauncherKit?.getSetting('ccTimerAdded') !== '1') {
        LauncherKit?.setSetting('ccTimerAdded', '1');
        const at = list.indexOf('alarm');
        list.splice(at >= 0 ? at + 1 : list.length, 0, 'timer');
        LauncherKit?.setSetting(TILES_KEY, JSON.stringify(list));
      }
      // Auto-rotate moved from beside Focus into the shortcuts (once; it can be removed like any other).
      if (!list.includes('rotate') && LauncherKit?.getSetting('ccRotateAdded') !== '1') {
        LauncherKit?.setSetting('ccRotateAdded', '1');
        const at = list.indexOf('rec');
        list.splice(at >= 0 ? at + 1 : 0, 0, 'rotate');
        LauncherKit?.setSetting(TILES_KEY, JSON.stringify(list));
      }
      return list as string[];
    }
  } catch {
    // fall through to the defaults
  }
  return DEFAULT_TILES;
}

/** Colors of the dark frosted control centre. */
const CC = {
  blue: '#1B6CFF',
  green: '#34C759',
  red: '#E5322D',
  white: '#F5F8FD',
  text: '#FFFFFF',
  textMuted: 'rgba(255,255,255,0.62)',
  textDim: 'rgba(255,255,255,0.34)',
  iconDim: 'rgba(255,255,255,0.45)',
  sliderTrack: 'rgba(255,255,255,0.11)',
  sliderFill: '#F5F8FD',
  darkIcon: '#222831',
};

const OUTPUT_ICONS: Record<AudioOutput['kind'], IconName> = {
  phone: 'phone-portrait-outline',
  bluetooth: 'bluetooth',
  wired: 'headset-outline',
  speaker: 'tv-outline',
};

const RINGER_ORDER: RingerMode[] = ['normal', 'vibrate', 'silent'];
const RINGER_ICON: Record<RingerMode, IconName> = {
  normal: 'notifications',
  vibrate: 'phone-portrait',
  silent: 'notifications-off',
};

export function readStatus(): ControlStatus | null {
  try {
    return LauncherKit?.getControlStatus() ?? null;
  } catch {
    return null;
  }
}

/** Shallow equality of two status reads, so an unchanged read doesn't redraw the panel. */
function sameStatus(a: ControlStatus | null, b: ControlStatus | null) {
  if (a === b) return true;
  if (!a || !b) return false;
  const ka = Object.keys(a) as (keyof ControlStatus)[];
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
}

/** Taps the phone's own quick-settings tile and notes the outcome and its time for the problem report. */
export async function timedTap(toggle: NonNullable<NonNullable<typeof LauncherKit>['toggleSystemTileAsync']>, kind: TileKind) {
  const started = Date.now();
  const ok = await toggle.call(LauncherKit, kind).catch(() => false);
  recordTileTap(kind, ok, Date.now() - started);
  return ok;
}

/** The new position of a switch from its optimistic patch ({ wifi: true } → true). */
function firstFlag(patch?: Partial<ControlStatus>): boolean | undefined {
  const v = patch ? Object.values(patch)[0] : undefined;
  return typeof v === 'boolean' ? v : undefined;
}

/** Flips a switch through Shizuku and notes a success and its time for the problem report. */
async function timedInstant(kind: TileKind, on: boolean) {
  const started = Date.now();
  const ok = await setSwitchInstantly(kind, on);
  if (ok) recordTileTap(`${kind} (instant)`, true, Date.now() - started);
  return ok;
}

/** Opens an app by its Android category (calculator, gallery, ...). */
export function openByCategory(category: string, onClose: () => void) {
  onClose();
  launchIntent('android.intent.action.MAIN', {
    category,
    flags: 0x10000000,
  }).catch(() => {});
}

/**
 * The phone's own screen recorder app, when there is one. (Android gives apps no way to start a recording
 * themselves.)
 */
export async function openScreenRecorder(onClose: () => void) {
  onClose();
  try {
    const apps = (await LauncherKit?.getInstalledAppsAsync()) ?? [];
    const rec = apps.find((a) => /screen\s*-?record|recorder/i.test(a.label) && !/voice|call|sound|audio/i.test(a.label));
    if (rec) {
      openApp(rec.packageName);
      return;
    }
  } catch {
    // fall through to the quick settings
  }
  // Android's own panel stays closed while this launcher is in use: nothing else to open.
}

/** Each shortcut's own colour: the glow behind its icon, and the icon itself when it is on. */
const ACCENT: Partial<Record<string, string>> = {
  flashlight: '#FFC21A', calculator: '#FF9F0A', camera: '#8E9AAF', alarm: '#FF9F0A', location: '#0A84FF',
  'battery-half': '#30D158', 'battery-charging': '#30D158', 'sunny-outline': '#FFB020', 'volume-high': '#0A84FF',
  contrast: '#BF5AF2', images: '#FF6482', globe: '#0A84FF', map: '#30D158', chatbubble: '#30D158',
  mail: '#0A84FF', calendar: '#FF453A', 'musical-notes': '#FF375F', link: '#30D158', card: '#64D2FF',
  'moon-outline': '#7D7AFF', tv: '#0A84FF', 'stats-chart': '#40C8E0', 'shield-checkmark': '#0A84FF',
  videocam: '#FF453A', call: '#30D158', people: '#FF9F0A', settings: '#98989F', sync: '#0A84FF', moon: '#7D7AFF',
};

/** A colour mixed toward white (`by` 0..1). */
function lighten(hex: string, by: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * by));
  return `rgb(${c.join(',')})`;
}

/** A colour mixed toward black (`by` 0..1). */
function darken(hex: string, by: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * (1 - by)));
  return `rgb(${c.join(',')})`;
}

/** "#RRGGBB" + alpha → rgba(). */
function tint(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/**
 * A square icon tile: smoky glass with a soft coloured glow behind the icon when off, a lit white tile with
 * a coloured icon and glow when on. It sinks under the finger and springs back.
 */
function Tile({
  icon,
  label,
  size,
  on,
  dim,
  onColor,
  onPress,
  onLongPress,
  caption,
}: {
  icon: IconName;
  label: string;
  size: number;
  on?: boolean;
  dim?: boolean;
  onColor?: string;
  onPress: () => void;
  /** Touch and hold: the switch's full settings (Wi-Fi networks, Bluetooth devices). */
  onLongPress?: () => void;
  /** The short name shown under the tile (the shortcut grid); none for the big switches. */
  caption?: string;
}) {
  const pixel = usePixel();
  const accent = onColor ?? ACCENT[icon] ?? CC.blue;
  const [scale] = useState(() => new Animated.Value(1));
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 38, bounciness: v === 1 ? 9 : 0 }).start();
  const radius = pixel ? size * 0.3 : size * 0.34;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!on, disabled: dim }}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={() => to(0.9)}
      onPressOut={() => to(1)}
    >
      <Animated.View
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          transform: [{ scale }],
          boxShadow: pixel ? undefined : on ? `0px 4px 14px ${tint(accent, 0.45)}` : '0px 6px 14px rgba(0,0,0,0.30)',
        }}
      >
        <Frost radius={radius} tone={on ? 'white' : dim ? 'dim' : 'smoke'} style={[{ width: size, height: size }, styles.center]}>
          <Ionicons
            name={icon}
            size={size * 0.44}
            color={on ? (pixel ? md.onPrimary : accent) : dim ? CC.iconDim : pixel ? md.onSurface : CC.text}
            style={on || dim || pixel ? undefined : styles.iconShadow}
          />
        </Frost>
      </Animated.View>
      {caption ? (
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.caption, dim && styles.dimText]}>
          {caption}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** A shortcut made wide in Edit: the icon and its name side by side, two cells across. */
function WideTile({
  icon,
  label,
  width,
  height,
  on,
  dim,
  onColor,
  onPress,
  onLongPress,
}: {
  icon: IconName;
  label: string;
  width: number;
  height: number;
  on?: boolean;
  dim?: boolean;
  onColor?: string;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const pixel = usePixel();
  const accent = onColor ?? ACCENT[icon] ?? CC.blue;
  const radius = pixel ? height / 2 : height * 0.34;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!on, disabled: dim }}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => pressed && { transform: [{ scale: 0.95 }] }}
    >
      <Frost
        radius={radius}
        tone={on ? 'white' : dim ? 'dim' : 'smoke'}
        style={[{ width, height, flexDirection: 'row', alignItems: 'center', paddingHorizontal: height * 0.24, gap: height * 0.18 }]}
      >
        <Ionicons name={icon} size={height * 0.42} color={on ? (pixel ? md.onPrimary : accent) : dim ? CC.iconDim : pixel ? md.onSurface : CC.text} />
        <Text
          numberOfLines={1}
          style={[styles.wideLabel, { fontSize: Math.max(12, height * 0.2) }, pixel && { color: md.onSurface }, on && { color: pixel ? md.onPrimary : '#1C1C1E' }]}
        >
          {label}
        </Text>
      </Frost>
    </Pressable>
  );
}

/** The wobble of a tile while shortcuts are being edited, each a little out of step. */
function Jiggle({ seed, children }: { seed: number; children: ReactNode }) {
  const [a] = useState(() => new Animated.Value(((seed * 37) % 100) / 100));
  useEffect(() => {
    const swing = 105 + (seed % 4) * 14;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(a, { toValue: 1, duration: swing, useNativeDriver: true }),
        Animated.timing(a, { toValue: 0, duration: swing, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [a, seed]);
  const rotate = a.interpolate({ inputRange: [0, 1], outputRange: ['-1.7deg', '1.7deg'] });
  return <Animated.View style={{ transform: [{ rotate }] }}>{children}</Animated.View>;
}

/** The red remove badge: pops in with a spring. */
function Badge({ label, onPress }: { label: string; onPress: () => void }) {
  const [scale] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 20, bounciness: 14 }).start();
  }, [scale]);
  return (
    <Animated.View style={[styles.minus, { transform: [{ scale }] }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={10} onPress={onPress} style={styles.center}>
        <Ionicons name="remove" size={18} color="#FFFFFF" />
      </Pressable>
    </Animated.View>
  );
}

/** A round button inside the connectivity block: filled with its colour when on. */
function RoundButton({
  icon,
  label,
  size,
  on,
  color,
  onPress,
  onLongPress,
}: {
  icon: IconName;
  label: string;
  size: number;
  on: boolean;
  color: string;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const pixel = usePixel();
  if (pixel) {
    return (
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityState={{ checked: on }}
        onPress={onPress}
        onLongPress={onLongPress}
        style={({ pressed }) => [
          styles.center,
          { width: size, height: size, borderRadius: size / 2, backgroundColor: on ? md.primary : md.surfaceContainerHighest },
          pressed && styles.pressed,
        ]}
      >
        <Ionicons name={icon} size={size * 0.44} color={on ? md.onPrimary : md.onSurface} />
      </Pressable>
    );
  }
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [
        styles.center,
        { width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: on ? color : 'rgba(255,255,255,0.14)' },
        on ? { boxShadow: `0px 4px 14px ${tint(color, 0.55)}` } : { boxShadow: 'inset 0px 1px 0px rgba(255,255,255,0.3)' },
        pressed && styles.pressed,
      ]}
    >
      {/* A lit switch is a glossy bead of its colour: lighter at the top, a soft highlight, a darker rim below. */}
      <LinearGradient
        pointerEvents="none"
        colors={on ? [lighten(color, 0.28), color, darken(color, 0.12)] : ['rgba(255,255,255,0.16)', 'rgba(255,255,255,0.04)']}
        style={StyleSheet.absoluteFill}
      />
      {on && (
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(255,255,255,0.45)', 'rgba(255,255,255,0)']}
          style={[styles.gloss, { top: size * 0.05, left: size * 0.17, right: size * 0.17, height: size * 0.42, borderRadius: size * 0.3 }]}
        />
      )}
      <Ionicons name={icon} size={size * 0.46} color={CC.text} style={styles.iconShadow} />
    </Pressable>
  );
}

/**
 * The phone's switches as the panels show and change them: the live state (read before the first frame, kept up to
 * date while open) and the ways to flip a switch right here (Shizuku, the real quick-settings tile, then Android's
 * own panel). Shared by the iPhone-style control centre and Pixel's shade and quick settings.
 */
export function useQuickControls(open: boolean, onClose: () => void) {
  const [status, setStatus] = useState<ControlStatus | null>(readStatus);
  const topEdge = useTopEdge(open);
  /**
   * Switches flipped by a tap show their new state at once; the phone's own reading takes over when it agrees,
   * or after a few seconds if it never does (the change didn't happen).
   */
  // Kept outside rendering (like the sheet controllers): a tap writes it, each reading of the phone prunes it.
  const [pending] = useState(() => new Map<keyof ControlStatus, { value: unknown; until: number }>());
  const withPending = useCallback((next: ControlStatus | null) => {
    if (!next || pending.size === 0) return next;
    const now = Date.now();
    const shown: Record<string, unknown> = { ...next };
    for (const [k, p] of pending) {
      if (next[k] === p.value || now > p.until) pending.delete(k);
      else shown[k] = p.value;
    }
    return shown as ControlStatus;
  }, [pending]);
  const refresh = useCallback(() => {
    const next = withPending(readStatus());
    // Only redraw when something really changed.
    setStatus((prev) => (sameStatus(prev, next) ? prev : next));
  }, [withPending]);
  const optimistic = useCallback((patch: Partial<ControlStatus>) => {
    const until = Date.now() + OPTIMISTIC_MS;
    for (const [k, v] of Object.entries(patch)) pending.set(k as keyof ControlStatus, { value: v, until });
    setStatus((s) => (s ? { ...s, ...patch } : s));
  }, [pending]);
  const forget = useCallback((key: keyof ControlStatus) => pending.delete(key), [pending]);

  // Fresh state before the first frame of the opening slide is drawn, not one frame later.
  useLayoutEffect(() => {
    // A deliberate second render before the first frame is painted: that frame then shows the current state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (open) refresh();
  }, [open, refresh]);

  // Keep the state live while open (it can also change from the system shade).
  useEffect(() => {
    if (!open) return;
    // Newer builds say when a switch changes; then the timer only catches brightness and the like.
    const id = setInterval(refresh, every(1500, 3000));
    const off = onStatusChanged(refresh);
    return () => {
      clearInterval(id);
      off();
    };
  }, [open, refresh]);

  /** Change a setting; `patch` is the new state to show at once. */
  const act = (fn: () => unknown, patch?: Partial<ControlStatus>) => {
    if (patch) {
      haptic('light');
      optimistic(patch);
    }
    fn();
    setTimeout(refresh, 150);
  };
  const panel = (kind: SystemPanel) => act(() => LauncherKit?.openSystemPanel(kind));
  /** A one-line tip at the top of the panel, gone after a few seconds. */
  const [tip, setTip] = useState<string | null>(null);
  useEffect(() => {
    if (!tip) return;
    const id = setTimeout(() => setTip(null), 4500);
    return () => clearTimeout(id);
  }, [tip]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!open) setTip(null);
  }, [open]);
  /** When a switch had to open Android's panel, say how to make it flip right here instead. */
  const tipFor = (kind: TileKind) => {
    const state = readInstantSwitches();
    if (state && state !== 'ready' && INSTANT_KINDS.includes(kind)) {
      setTip(state === 'stopped' || state === 'denied' ? 'Start Shizuku to switch this right here' : 'Settings › Control & Notifications › Instant switches: flip this right here');
    }
  };

  /**
   * Turn a switch on or off right here. In order: Shizuku (instant, when set up), the real quick-settings tile
   * tapped by the top-swipe service, and only then Android's own panel for it.
   */
  const flipSwitch = async (kind: TileKind, next: boolean | undefined, patch?: Partial<ControlStatus>) => {
    haptic('light');
    if (patch) optimistic(patch);
    if (next !== undefined) {
      if (await timedInstant(kind, next)) {
        refresh();
        return true;
      }
    }
    const toggle = LauncherKit?.toggleSystemTileAsync;
    const ok = topEdge && toggle && LauncherKit ? await timedTap(toggle, kind) : false;
    if (!ok && patch) Object.keys(patch).forEach((k) => forget(k as keyof ControlStatus));
    refresh();
    return ok;
  };
  const flip = async (kind: TileKind, fallback: SystemPanel, patch?: Partial<ControlStatus>, next?: boolean) => {
    if (await flipSwitch(kind, next ?? firstFlag(patch), patch)) return;
    tipFor(kind);
    panel(fallback);
  };

  /**
   * The same for switches that have no panel of their own in the app: when it can't be flipped here, open the
   * phone's own settings page for it (and Settings itself if that is missing).
   */
  const flipOrOpen = async (kind: TileKind | null, action: string, patch?: Partial<ControlStatus>, next?: boolean) => {
    if (kind && (await flipSwitch(kind, next ?? firstFlag(patch), patch))) return;
    if (kind) tipFor(kind);
    onClose();
    launchIntent(action).catch(() => launchIntent('android.settings.SETTINGS').catch(() => {}));
  };

  /** Touch and hold a switch: its full settings page (Wi-Fi networks, Bluetooth devices). */
  const settingsPage = (action: string) => () => {
    haptic('medium');
    onClose();
    launchIntent(action).catch(() => launchIntent('android.settings.SETTINGS').catch(() => {}));
  };

  return { status, refresh, optimistic, forget, act, panel, tip, setTip, tipFor, flipSwitch, flip, flipOrOpen, settingsPage, topEdge };
}

/**
 * Dark frosted control centre, pulled down from the top of the home screen.
 * The home screen blurs and darkens behind it; the controls settle in row by
 * row. Live controls where Android lets apps change the setting directly
 * (flashlight, sound mode, Do Not Disturb, rotation lock, brightness, volume);
 * Wi-Fi, Bluetooth, mobile data, airplane mode and location show their state
 * and open Android's own panel.
 */
export function ControlCenter({
  controller,
  open,
  onClose,
  onSwitch,
  blurTarget,
}: {
  controller: SheetController;
  open: boolean;
  onClose: () => void;
  /** Swipe right: go to the notification centre. */
  onSwitch?: () => void;
  /**
   * The home screen view to blur behind the control centre (Android). Absent
   * when opened over another app: the window itself blurs what's behind it.
   */
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // Read before the first frame, so the panel slides in already drawn.
  const { status, refresh, act, panel, tip, flip, flipOrOpen, settingsPage, topEdge } = useQuickControls(open, onClose);
  const { settings: launcherSettings } = useLauncherSettings();
  const pixel = launcherSettings.design === 'pixel';
  // Our status row is on top (never Android's): on the home screen this panel draws it while open; over other apps
  // the screen that holds the panel draws it the whole time.
  const ownStatusBar = launcherSettings.panelStatusBar && (open || !blurTarget);
  const saving = usePowerSave();
  const [page, setPage] = useState(0);
  /** Touch and hold on the brightness bar: auto brightness and a wide brightness slider. */
  const [brightnessOpen, setBrightnessOpen] = useState(false);
  const [volumeOpen, setVolumeOpen] = useState(false);
  /** Where sound can play (newer builds only): read while the sound options are open. */
  const [outputs, setOutputs] = useState<AudioOutput[] | null>(null);
  const [gridH, setGridH] = useState(0);
  // The user's own set of shortcut tiles: Edit shows a remove badge on each and a + to add more.
  const [order, setOrder] = useState<string[]>(loadTiles);
  const [editing, setEditing] = useState(false);
  const [sizes, setSizes] = useState<Record<string, 'wide'>>(loadSizes);
  const toggleWide = (id: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.create(220, 'easeInEaseOut', 'opacity'));
    setSizes((prev) => {
      const next = { ...prev };
      if (next[id]) delete next[id];
      else next[id] = 'wide';
      LauncherKit?.setSetting(SIZES_KEY, JSON.stringify(next));
      return next;
    });
  };
  const [focus, setFocusState] = useState<Focus>(loadFocus);
  const [focusOpen, setFocusOpen] = useState(false);
  const focusDef = FOCUS.find((f) => f.id === focus) ?? FOCUS[0];
  const focusOn = focus !== 'off' || !!status?.doNotDisturb;
  const [timerOpen, setTimerOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [addQuery, setAddQuery] = useState('');
  const saveOrder = (next: string[]) => {
    // The tiles slide into their new places instead of jumping.
    LayoutAnimation.configureNext(LayoutAnimation.create(220, 'easeInEaseOut', 'opacity'));
    setOrder(next);
    LauncherKit?.setSetting(TILES_KEY, JSON.stringify(next));
  };
  /** Stops a slider drag from reopening the permission page on every move. */
  const blocked = useRef(false);
  const music = useNowPlaying(open);
  const panelSwitch = usePanelSwitch('right', onSwitch);




  // The connected sound outputs, kept up to date while the sound options are open (earbuds connect and go).
  useEffect(() => {
    const read = LauncherKit?.getAudioOutputs;
    if (!volumeOpen || !read || !LauncherKit) return;
    const load = () => {
      try {
        setOutputs(read.call(LauncherKit));
      } catch {
        setOutputs(null);
      }
    };
    const first = setTimeout(load, 0);
    const id = setInterval(load, 2000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [volumeOpen]);

  /** Android's own "play sound on" switcher; the volume panel on builds or phones without it. */
  const chooseOutput = () => {
    setVolumeOpen(false);
    if (LauncherKit?.showOutputSwitcher) act(() => LauncherKit?.showOutputSwitcher?.());
    else panel('sound');
  };

  // Start on the first page of toggles each time.
  useEffect(() => {
    if (!open) {
      const closeBrightness = setTimeout(() => {
        setBrightnessOpen(false);
        setVolumeOpen(false);
        setAddOpen(false);
        setEditing(false);
      }, 300);
      const t0 = setTimeout(() => setPage(0), 300);
      return () => {
        clearTimeout(closeBrightness);
        clearTimeout(t0);
      };
    }
  }, [open]);

  /** Auto brightness: switched here when this build can (shown at once when allowed), else Display settings. */
  const toggleAutoBrightness = () => {
    if (!status) return;
    if (!LauncherKit?.setAutoBrightness) return panel('display');
    const next = !status.autoBrightness;
    act(() => LauncherKit?.setAutoBrightness?.(next), status.canWriteSettings ? { autoBrightness: next } : undefined);
  };

  /**
   * Screen recording: Android lets only the phone's own recorder start one, from its quick-settings tile. Tap
   * that tile (as for Wi-Fi) and get out of the way so the recording shows the screen, not this panel; a tap
   * while recording stops it. Without the top-swipe service, or on builds that can't, open the recorder app.
   */
  const screenRecord = async () => {
    const toggle = LauncherKit?.toggleSystemTileAsync;
    if (topEdge && toggle && LauncherKit) {
      const ok = await timedTap(toggle, 'screenrecord');
      if (ok) return onClose();
    }
    openScreenRecorder(onClose);
  };

  /** Focus modes: one tap sets Do Not Disturb, the ringer, brightness and dark theme together; Off puts them back. */
  const applyFocus = (next: Focus) => {
    setFocusOpen(false);
    if (!status || !LauncherKit) return;
    haptic('medium');
    const kit = LauncherKit;
    const prevBright = kit.getSetting('focusBrightness');
    if (next === 'sleep' && status.canWriteSettings) {
      if (!prevBright) kit.setSetting('focusBrightness', String(status.brightness));
      kit.setBrightness(0.08);
    } else if (prevBright) {
      if (status.canWriteSettings) kit.setBrightness(Number(prevBright) || 0.5);
      kit.setSetting('focusBrightness', '');
    }
    act(() => kit.setDoNotDisturb(next === 'dnd' || next === 'sleep'), status.hasDndAccess ? { doNotDisturb: next === 'dnd' || next === 'sleep' } : undefined);
    if (next === 'work') act(() => kit.setRingerMode('vibrate'), status.hasDndAccess ? { ringerMode: 'vibrate' } : undefined);
    if (next === 'off' && status.ringerMode === 'vibrate' && focus === 'work') act(() => kit.setRingerMode('normal'), status.hasDndAccess ? { ringerMode: 'normal' } : undefined);
    // Dark theme only where the switch can be flipped without leaving the control centre.
    const wantDark = next === 'sleep';
    const toggle = kit.toggleSystemTileAsync;
    const flipDark = status.darkTheme !== undefined && (wantDark ? !status.darkTheme : focus === 'sleep' && status.darkTheme);
    if (flipDark && readInstantSwitches() === 'ready') {
      void timedInstant('darktheme', wantDark).then(() => refresh());
    } else if (flipDark && topEdge && toggle) {
      void timedTap(toggle, 'darktheme').then(() => refresh());
    }
    kit.setSetting(FOCUS_KEY, next);
    setFocusState(next);
  };

  const onBrightness = useCallback((v: number) => {
    if (blocked.current || !LauncherKit) return;
    if (!LauncherKit.setBrightness(v)) blocked.current = true; // permission page opened
  }, []);
  const onVolume = useCallback((v: number) => {
    LauncherKit?.setMediaVolume(v);
  }, []);
  const onSliderEnd = useCallback(() => {
    blocked.current = false;
    refresh();
  }, [refresh]);

  // iOS-style grid: four equal square cells; wider tiles span cells plus the gaps between them.
  const s = Math.min(width / 562, (height - insets.top - insets.bottom) / 1130);
  const u = width / 412;
  const pad = Math.round(22 * u);
  const gridWidth = width - pad * 2;
  const gap = Math.round(12 * u);
  const cell = (gridWidth - gap * 3) / 4;
  const span = (n: number) => cell * n + gap * (n - 1);
  // Older builds of the app can't read the data switch, so it only counts as on when known.
  const mobileDataOn = !status?.airplane && status?.mobileData === true;
  const buttonSize = cell * 0.8;
  // Use the whole screen: the blocks keep their size and the icon tiles gain rows (2 to 5) to fill what is left.
  const blockH = span(2);
  const fixedH = Math.round(52 * s) + Math.round(28 * s) + gap * 2 + 36 + (status && !status.canWriteSettings ? 44 : 0);
  // The room the grid really has once it has been laid out; the estimate is only for the first frame.
  const measuredRoom =
    gridH > 0
      ? gridH - (Math.round(52 * s) + Math.round(28 * s) + blockH * 2 + gap * 2 + 22 + (status && !status.canWriteSettings ? 60 : 0))
      : null;
  const tilesRoom = measuredRoom ?? height - insets.top - insets.bottom - Math.round(30 * s) - 20 - fixedH - blockH * 2;
  // Each shortcut is a tile with its name under it. Rows are added while they fit with the tiles at 72% of a
  // cell; then the tiles are sized so the rows use the whole room (at most 82% of a cell, so names fit beside
  // each other). Each tile sits centred in its column.
  const tileRows = Math.max(2, Math.min(6, Math.floor((tilesRoom + gap) / (cell * 0.72 + LABEL_H + gap))));
  const tcell = Math.min(cell * 0.82, (tilesRoom - gap * (tileRows - 1)) / tileRows - LABEL_H);
  const trow = tcell + LABEL_H;
  const tileRowGap = gap + Math.min(cell * 0.3, Math.max(0, (tilesRoom - (trow * tileRows + gap * (tileRows - 1))) / (tileRows - 1)));
  const tilesH = trow * tileRows + tileRowGap * (tileRows - 1);
  const rowH = blockH;

  // Pull progress: 0 closed → 1 open. The backdrop fades in place; rows settle in one after another.
  const progress = controller.translateY.interpolate({
    inputRange: [-height, 0],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const row = (i: number) => {
    const from = 0.12 + i * 0.07;
    const to = Math.min(1, from + 0.55);
    return {
      opacity: progress.interpolate({ inputRange: [from, to], outputRange: [0, 1], extrapolate: 'clamp' }),
      transform: [
        { translateY: progress.interpolate({ inputRange: [from, to], outputRange: [-30 * s - i * 6, 0], extrapolate: 'clamp' }) },
        { scale: progress.interpolate({ inputRange: [from, to], outputRange: [0.93, 1], extrapolate: 'clamp' }) },
      ],
    };
  };

  const ringerMode = status?.ringerMode ?? 'normal';
  const battery = status?.batteryLevel;

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) =>
    setPage(Math.round(e.nativeEvent.contentOffset.x / gridWidth));

  // Every shortcut the user can show; the order they chose decides which appear, and where.
  const t = (
    id: string,
    icon: IconName,
    label: string,
    caption: string,
    onPress: () => void,
    more?: { on?: boolean; dim?: boolean; onColor?: string; onLongPress?: () => void },
  ): TileDef => ({
    id,
    icon,
    label,
    render: (wide) =>
      wide ? (
        <WideTile icon={icon} label={caption} width={span(2) - (cell - tcell)} height={tcell} onPress={onPress} {...more} />
      ) : (
        <Tile icon={icon} label={label} caption={caption} size={tcell} onPress={onPress} {...more} />
      ),
  });
  const app = (category: string) => () => openByCategory(`android.intent.category.${category}`, onClose);
  const batteryIcon: IconName = status?.charging ? 'battery-charging' : 'battery-half';
  const catalog: TileDef[] = status
    ? [
          t('torch', 'flashlight', 'Torch', 'Torch', () => status.hasTorch && act(() => LauncherKit?.setTorch(!status.torch), { torch: !status.torch }), { on: status.torch, dim: !status.hasTorch, onColor: '#FF9F0A' }),
          t('calc', 'calculator', 'Calculator', 'Calculator', app('APP_CALCULATOR')),
          t('cam', 'camera', 'Camera', 'Camera', () => { onClose(); launchIntent('android.media.action.STILL_IMAGE_CAMERA').catch(() => {}); }),
          t('alarm', 'alarm', 'Alarms', 'Alarms', () => { onClose(); openClockApp(); }),
          t('timer', 'timer', 'Timer', 'Timer', () => setTimerOpen(true), { onColor: '#FF9F0A' }),
          t('rec', 'videocam', 'Screen recorder', 'Screen rec', screenRecord),
          t('rotate', 'sync', 'Auto-rotate', 'Rotation', () => act(() => LauncherKit?.setAutoRotate(!status.autoRotate), status.canWriteSettings ? { autoRotate: !status.autoRotate } : undefined), { on: status.autoRotate }),
          t('loc', 'location', 'Location', 'Location', () => flip('location', 'location', { location: !status.location }), { on: status.location, onLongPress: settingsPage('android.settings.LOCATION_SOURCE_SETTINGS') }),
          status.powerSave === undefined
            ? t('bat', batteryIcon, 'Battery', 'Battery', () => panel('battery'), { on: status.charging, onColor: CC.green })
            : t('bat', batteryIcon, 'Power saver', 'Power saver', () => flip('powersave', 'battery', { powerSave: !status.powerSave }), { on: status.powerSave, onColor: CC.green, onLongPress: settingsPage('android.settings.BATTERY_SAVER_SETTINGS') }),
          t('auto', 'sunny', 'Auto brightness', 'Auto bright', toggleAutoBrightness, { on: status.autoBrightness, onColor: '#FF9F0A' }),
          t('snd', 'volume-high', 'Sound', 'Sound', () => panel('sound')),
          t('disp', 'contrast', 'Display', 'Display', () => panel('display')),
          t('gal', 'images', 'Gallery', 'Gallery', app('APP_GALLERY')),
          t('web', 'globe', 'Browser', 'Browser', app('APP_BROWSER')),
          t('map', 'map', 'Maps', 'Maps', app('APP_MAPS')),
          t('msg', 'chatbubble', 'Messages', 'Messages', app('APP_MESSAGING')),
          t('mail', 'mail', 'Email', 'Email', app('APP_EMAIL')),
          t('cal', 'calendar', 'Calendar', 'Calendar', app('APP_CALENDAR')),
          t('mus', 'musical-notes', 'Music', 'Music', app('APP_MUSIC')),
          t('hot', 'link', 'Hotspot', 'Hotspot', () => flipOrOpen('hotspot', 'android.settings.TETHER_SETTINGS')),
          t('nfc', 'card', 'NFC', 'NFC', () => flipOrOpen('nfc', 'android.settings.NFC_SETTINGS', status.nfc === undefined ? undefined : { nfc: !status.nfc }), { on: status.nfc, onLongPress: settingsPage('android.settings.NFC_SETTINGS') }),
          t('dark', 'contrast', 'Dark theme', 'Dark theme', () => flipOrOpen('darktheme', 'android.settings.DISPLAY_SETTINGS', status.darkTheme === undefined ? undefined : { darkTheme: !status.darkTheme }), { on: status.darkTheme, onColor: '#5E5CE6', onLongPress: settingsPage('android.settings.DARK_THEME_SETTINGS') }),
          t('cast', 'tv', 'Cast', 'Cast', () => flipOrOpen(null, 'android.settings.CAST_SETTINGS')),
          t('data', 'stats-chart', 'Data usage', 'Data usage', () => flipOrOpen(null, 'android.settings.DATA_USAGE_SETTINGS')),
          t('vpn', 'shield-checkmark', 'VPN', 'VPN', () => flipOrOpen(null, 'android.settings.VPN_SETTINGS')),
          t('phone', 'call', 'Phone', 'Phone', () => { onClose(); LauncherKit?.openDialer(); }),
          t('contacts', 'people', 'Contacts', 'Contacts', app('APP_CONTACTS')),
          t('settings', 'settings', 'Settings', 'Settings', () => panel('settings')),
          t('x-wifi', 'wifi', 'Wi‑Fi', 'Wi‑Fi', () => flipOrOpen('wifi', 'android.settings.WIFI_SETTINGS', { wifi: !status.wifi }), { on: status.wifi, onLongPress: settingsPage('android.settings.WIFI_SETTINGS') }),
          t('x-bt', 'bluetooth', 'Bluetooth', 'Bluetooth', () => flipOrOpen('bluetooth', 'android.settings.BLUETOOTH_SETTINGS', { bluetooth: !status.bluetooth }), { on: !!status.bluetooth, onLongPress: settingsPage('android.settings.BLUETOOTH_SETTINGS') }),
          t('x-air', 'airplane', 'Airplane mode', 'Airplane', () => flipOrOpen('airplane', 'android.settings.AIRPLANE_MODE_SETTINGS', { airplane: !status.airplane }), { on: status.airplane, onColor: '#FF9F0A', onLongPress: settingsPage('android.settings.AIRPLANE_MODE_SETTINGS') }),
          ...SYSTEM_SHORTCUTS.map((x) => t(x.id, x.icon, x.label, x.label, () => flipOrOpen(null, x.action), { onColor: x.color })),
      ]
    : [];
  const visible = order.map((id) => catalog.find((d) => d.id === id)).filter((d): d is TileDef => !!d);
  const hidden = catalog.filter((d) => !order.includes(d.id));
  const allTiles: { node: ReactNode; wide: boolean }[] = visible.map((d, n) => {
    const wide = sizes[d.id] === 'wide';
    const box = { width: wide ? span(2) : cell, height: trow, alignItems: 'center' as const };
    return {
      wide,
      node: editing ? (
        <View key={d.id} style={box}>
          <Jiggle seed={n}>
            <View pointerEvents="none">{d.render(wide)}</View>
          </Jiggle>
          <Badge label={`Remove ${d.label}`} onPress={() => saveOrder(order.filter((x) => x !== d.id))} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={wide ? `Make ${d.label} small` : `Make ${d.label} wide`}
            hitSlop={6}
            onPress={() => toggleWide(d.id)}
            style={[styles.resize, { top: tcell - 22 }]}
          >
            <Ionicons name={wide ? 'contract' : 'expand'} size={14} color="#1C1C1E" />
          </Pressable>
        </View>
      ) : (
        <View key={d.id} style={box}>
          {d.render(wide)}
        </View>
      ),
    };
  });
  if (editing) {
    allTiles.push({ wide: false, node: (
      <Pressable
        key="__add"
        accessibilityRole="button"
        accessibilityLabel="Add a shortcut"
        onPress={() => { setAddQuery(""); setAddOpen(true); }}
        style={({ pressed }) => [{ width: cell, height: trow, alignItems: 'center' }, pressed && styles.pressed]}
      >
        <View style={[styles.addTile, { width: tcell, height: tcell, borderRadius: tcell * 0.34 }]}>
          <Ionicons name="add" size={tcell * 0.44} color={CC.text} />
        </View>
        <Text numberOfLines={1} style={styles.caption}>Add</Text>
      </Pressable>
    ) });
  }
  // The shortcuts flow into pages of however many rows fit; a wide one takes two cells (and starts a new row
  // when only one cell is left in the row).
  const pages: { key: string; items: ReactNode[] }[] = [];
  let col = 0;
  let rowN = 0;
  let current: ReactNode[] = [];
  for (const tile of allTiles) {
    const w = tile.wide ? 2 : 1;
    if (col + w > 4) {
      col = 0;
      rowN += 1;
    }
    if (rowN >= tileRows) {
      pages.push({ key: `p${pages.length}`, items: current });
      current = [];
      rowN = 0;
      col = 0;
    }
    current.push(tile.node);
    col += w;
  }
  if (current.length > 0 || pages.length === 0) pages.push({ key: `p${pages.length}`, items: current });

  const playing = music.playing;
  // A last page with a big Now playing card while something plays (swipe the shortcuts sideways to reach it).
  if (playing && !editing) {
    pages.push({
      key: 'media',
      items: [
        <View key="media" style={[styles.bigMedia, { width: gridWidth, height: tilesH }]}>
          {playing.art ? (
            <Image source={{ uri: playing.art }} style={{ width: tilesH * 0.5, height: tilesH * 0.5, borderRadius: 16 }} />
          ) : (
            <View style={[styles.bigArt, { width: tilesH * 0.5, height: tilesH * 0.5 }]}>
              <Ionicons name="musical-notes" size={tilesH * 0.2} color={CC.text} />
            </View>
          )}
          <Text numberOfLines={1} style={styles.bigTitle}>{playing.title || 'Playing'}</Text>
          {!!playing.artist && <Text numberOfLines={1} style={styles.bigArtist}>{playing.artist}</Text>}
          <View style={styles.bigControls}>
            {(['previous', playing.playing ? 'pause' : 'play', 'next'] as const).map((a) => (
              <Pressable key={a} accessibilityRole="button" accessibilityLabel={a} hitSlop={10} onPress={() => { haptic('light'); music.control(a); }}>
                <Ionicons
                  name={a === 'previous' ? 'play-skip-back' : a === 'next' ? 'play-skip-forward' : a === 'pause' ? 'pause' : 'play'}
                  size={a === 'previous' || a === 'next' ? 30 : 42}
                  color={CC.text}
                />
              </Pressable>
            ))}
          </View>
        </View>,
      ],
    });
  }

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents={open ? 'auto' : 'none'}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      {...panelSwitch}
      {...controller.sheetHandlers}
    >
      {/* The live home screen, blurred and darkened (Android 12+; older phones get a dark veil). */}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: backdropOpacity(controller, height) }]}>
        {pixel ? (
          // Pixel: the shade is a near-solid surface in the wallpaper's colours, no blur.
          <View style={[StyleSheet.absoluteFill, { backgroundColor: md.surface, opacity: 0.96 }]} />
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
        {/* Tap empty space to close. */}
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close control centre" />
      </Animated.View>

      <PanelStatusBar show={!!blurTarget && ownStatusBar} />
      {tip ? (
        <View pointerEvents="none" style={[styles.tipWrap, { top: insets.top + 6 }]}>
          <Text numberOfLines={2} style={styles.tip}>{tip}</Text>
        </View>
      ) : null}
      <Animated.View
        pointerEvents="box-none"
        style={[
          styles.content,
          { paddingTop: insets.top + Math.round(30 * s), paddingBottom: insets.bottom + 20 },
          { opacity: progress.interpolate({ inputRange: [0, 0.1], outputRange: [0, 1], extrapolate: 'clamp' }) },
        ]}
      >
        {!status ? (
          LauncherKit ? null : (
            <Text style={styles.note}>The control centre is available in the Android build of the launcher.</Text>
          )
        ) : (
          <View
            style={{ width: gridWidth, flex: 1, justifyContent: 'space-between' }}
            pointerEvents="box-none"
            onLayout={(e) => setGridH(Math.round(e.nativeEvent.layout.height))}
          >
            {/* Top: battery, settings */}
            <Animated.View style={[styles.topRow, row(0)]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Battery"
                onPress={() => panel('battery')}
                style={({ pressed }) => pressed && styles.pressed}
              >
                <Frost radius={26 * s} style={[{ minWidth: Math.round(52 * s) * 1.9, height: Math.round(52 * s), paddingHorizontal: Math.round(16 * s) }, styles.topPill]}>
                  <BatteryIcon level={battery ?? null} charging={status.charging} height={Math.round(18 * s)} color={CC.text} />
                  <Text style={[styles.topText, { fontSize: Math.round(22 * s) }]}>{battery != null ? `${battery}%` : '–'}</Text>
                </Frost>
              </Pressable>
              <View style={[styles.row, { gap: Math.round(10 * s) }]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={editing ? 'Done editing shortcuts' : 'Edit shortcuts'}
                  onPress={() => setEditing((e) => !e)}
                  style={({ pressed }) => pressed && styles.pressed}
                >
                  <Frost
                    radius={26 * s}
                    tone={editing ? 'white' : 'smoke'}
                    style={[{ height: Math.round(52 * s), paddingHorizontal: Math.round(16 * s), gap: Math.round(6 * s) }, styles.topPill]}
                  >
                    <Ionicons name={editing ? 'checkmark' : 'create-outline'} size={Math.round(22 * s)} color={editing ? CC.blue : CC.text} />
                    <Text style={[styles.topText, { fontSize: Math.round(17 * s) }, editing && { color: CC.blue }]}>{editing ? 'Done' : 'Edit'}</Text>
                  </Frost>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Settings"
                  onPress={() => panel('settings')}
                  style={({ pressed }) => pressed && styles.pressed}
                >
                  <Frost radius={26 * s} style={[{ width: Math.round(52 * s), height: Math.round(52 * s) }, styles.center]}>
                    <Ionicons name="settings-outline" size={Math.round(26 * s)} color={CC.text} />
                  </Frost>
                </Pressable>
              </View>
            </Animated.View>

            {/* Connectivity block | now playing */}
            <Animated.View style={[styles.row, { gap, marginTop: Math.round(28 * s) }, row(1)]}>
              <Frost radius={cell * 0.42} style={[{ width: span(2), height: rowH }, styles.connect]}>
                <RoundButton icon="airplane" label="Aeroplane mode" size={buttonSize} on={status.airplane} color="#FF9F0A" onPress={() => flip('airplane', 'airplane', { airplane: !status.airplane })} onLongPress={settingsPage('android.settings.AIRPLANE_MODE_SETTINGS')} />
                <RoundButton icon="cellular" label="Mobile data" size={buttonSize} on={mobileDataOn} color={CC.green} onPress={() => flip('mobiledata', 'internet', status.airplane ? undefined : { mobileData: !mobileDataOn }, !mobileDataOn)} onLongPress={settingsPage('android.settings.DATA_ROAMING_SETTINGS')} />
                <RoundButton icon="wifi" label="Wi-Fi" size={buttonSize} on={status.wifi} color="#0A84FF" onPress={() => flip('wifi', 'wifi', { wifi: !status.wifi })} onLongPress={settingsPage('android.settings.WIFI_SETTINGS')} />
                <RoundButton icon="bluetooth" label="Bluetooth" size={buttonSize} on={!!status.bluetooth} color="#0A84FF" onPress={() => flip('bluetooth', 'bluetooth', { bluetooth: !status.bluetooth })} onLongPress={settingsPage('android.settings.BLUETOOTH_SETTINGS')} />
              </Frost>
              <Frost radius={cell * 0.42} style={{ width: span(2), height: rowH, padding: cell * 0.2 }}>
                {playing?.art ? (
                  <>
                    {/* The album art, blurred and darkened, fills the tile behind the controls. */}
                    <Image source={{ uri: playing.art }} blurRadius={28} resizeMode="cover" style={[StyleSheet.absoluteFill, { opacity: 0.55 }]} />
                    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(8,12,20,0.35)' }]} />
                  </>
                ) : null}
                <View style={styles.mediaTop}>
                  <View style={[styles.cover, { width: cell * 0.62, height: cell * 0.62, borderRadius: cell * 0.14, boxShadow: playing?.art ? '0px 4px 12px rgba(0,0,0,0.5)' : undefined }]}>
                    {playing?.art ? (
                      <Image source={{ uri: playing.art }} resizeMode="cover" style={{ width: cell * 0.62, height: cell * 0.62 }} />
                    ) : (
                      <Ionicons name="musical-notes" size={cell * 0.34} color={CC.iconDim} />
                    )}
                  </View>
                  <Ionicons name="radio" size={cell * 0.3} color={CC.textMuted} />
                </View>
                <Text numberOfLines={1} style={[styles.mediaTitle, { fontSize: cell * 0.21 }, !playing && styles.dimText]}>
                  {playing ? playing.title || 'Playing' : 'Not playing'}
                </Text>
                {playing?.artist ? (
                  <Text numberOfLines={1} style={[styles.mediaArtist, { fontSize: cell * 0.17 }]}>
                    {playing.artist}
                  </Text>
                ) : null}
                <View style={styles.mediaControls}>
                  {(['previous', playing?.playing ? 'pause' : 'play', 'next'] as const).map((a) => (
                    <Pressable
                      key={a}
                      accessibilityRole="button"
                      accessibilityLabel={a}
                      disabled={!playing}
                      hitSlop={8}
                      onPress={() => music.control(a)}
                    >
                      <Ionicons
                        name={a === 'previous' ? 'play-skip-back' : a === 'next' ? 'play-skip-forward' : a === 'pause' ? 'pause' : 'play'}
                        size={cell * 0.3}
                        color={playing ? CC.text : CC.textDim}
                      />
                    </Pressable>
                  ))}
                </View>
              </Frost>
            </Animated.View>

            {/* Rotation, Do Not Disturb, sound mode | brightness | volume */}
            <Animated.View style={[styles.row, { gap, marginTop: gap }, row(2)]}>
              <View style={{ width: span(2), height: rowH, justifyContent: 'space-between' }}>
                {/* Focus: what's on, in its own colour. Tap: Do Not Disturb (or Focus off); touch and hold: the modes. */}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={focus === 'off' ? 'Do Not Disturb. Touch and hold for Focus modes' : `Focus: ${focusDef.label}`}
                  accessibilityState={{ selected: focusOn }}
                  onPress={() => {
                    if (focus !== 'off') return applyFocus('off');
                    act(() => LauncherKit?.setDoNotDisturb(!status.doNotDisturb), status.hasDndAccess ? { doNotDisturb: !status.doNotDisturb } : undefined);
                  }}
                  onLongPress={() => { haptic('long'); setFocusOpen(true); }}
                  delayLongPress={350}
                  style={({ pressed }) => pressed && styles.pressed}
                >
                  <Frost radius={cell * 0.34} style={[{ width: span(2), height: cell, paddingHorizontal: cell * 0.16, gap: cell * 0.16 }, styles.focusPill]}>
                    <View style={[styles.focusDisc, { width: cell * 0.62, height: cell * 0.62, borderRadius: cell * 0.31, backgroundColor: focusOn ? '#5E5CE6' : 'rgba(255,255,255,0.14)' }, focusOn && { boxShadow: '0px 4px 12px rgba(94,92,230,0.55)' }]}>
                      {focusOn && <LinearGradient pointerEvents="none" colors={['#8E7CFF', '#5E4BE0']} style={StyleSheet.absoluteFill} />}
                      <Ionicons name={focus === 'off' ? 'moon' : focusDef.icon} size={cell * 0.32} color="#FFFFFF" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={[styles.focusTitle, { fontSize: Math.max(13, cell * 0.2) }]}>Focus</Text>
                      <Text numberOfLines={1} style={[styles.focusSub, { fontSize: Math.max(11, cell * 0.16) }]}>
                        {focus !== 'off' ? focusDef.label : status.doNotDisturb ? 'Do Not Disturb' : 'Off'}
                      </Text>
                    </View>
                  </Frost>
                </Pressable>
                <Frost radius={cell * 0.34} style={[{ width: span(2), height: cell }, styles.ringer]}>
                  {RINGER_ORDER.map((m) => {
                    const active = m === ringerMode;
                    const disc = cell * 0.62;
                    return (
                      <Pressable
                        key={m}
                        accessibilityRole="button"
                        accessibilityLabel={`Sound mode: ${m}`}
                        accessibilityState={{ selected: active }}
                        onPress={() => act(() => LauncherKit?.setRingerMode(m), status.hasDndAccess ? { ringerMode: m } : undefined)}
                        style={[styles.ringerBtn, { width: disc, height: disc, borderRadius: disc / 2 }, active && { backgroundColor: CC.white, boxShadow: '0px 3px 10px rgba(0,0,0,0.25)' }]}
                      >
                        <Ionicons name={RINGER_ICON[m]} size={disc * 0.5} color={active ? CC.red : CC.iconDim} />
                      </Pressable>
                    );
                  })}
                </Frost>
              </View>
              <Slider
                orientation="vertical"
                accessibilityLabel="Brightness"
                value={status.brightness}
                onChange={onBrightness}
                onEnd={onSliderEnd}
                onLongPress={() => setBrightnessOpen(true)}
                showValue
                trackColor={CC.sliderTrack}
                fillColor={CC.sliderFill}
                style={[styles.sliderTrack, { width: cell, height: rowH, borderRadius: cell * 0.42 }]}
                gloss
                icon={(v) => (
                  // The sun grows with the brightness.
                  <Ionicons name={v < 0.3 ? 'sunny-outline' : 'sunny'} size={cell * (0.3 + v * 0.14)} color={v > 0.12 ? CC.darkIcon : CC.text} />
                )}
              />
              <Slider
                orientation="vertical"
                accessibilityLabel="Volume"
                value={status.mediaVolume}
                onChange={onVolume}
                onEnd={onSliderEnd}
                onLongPress={() => setVolumeOpen(true)}
                showValue
                trackColor={CC.sliderTrack}
                fillColor={CC.sliderFill}
                style={[styles.sliderTrack, { width: cell, height: rowH, borderRadius: cell * 0.42 }]}
                gloss
                icon={(v) => (
                  // More waves as the volume goes up.
                  <Ionicons
                    name={v <= 0 ? 'volume-mute' : v < 0.34 ? 'volume-low' : v < 0.67 ? 'volume-medium' : 'volume-high'}
                    size={cell * 0.38}
                    color={v > 0.12 ? CC.darkIcon : CC.text}
                  />
                )}
              />
            </Animated.View>

            {/* Icon tiles, two pages */}
            <Animated.View style={[{ marginTop: gap }, row(3)]}>
              <ScrollView
                horizontal
                pagingEnabled
                scrollEnabled={pages.length > 1}
                showsHorizontalScrollIndicator={false}
                onScroll={onScroll}
                scrollEventThrottle={32}
                style={{ width: gridWidth, height: tilesH }}
              >
                {pages.map((p) => (
                  <View key={p.key} style={[styles.tilePage, { width: gridWidth, height: tilesH, columnGap: gap, rowGap: tileRowGap }]}>
                    {p.items}
                  </View>
                ))}
              </ScrollView>
              {pages.length > 1 && (
                <View style={styles.dots}>
                  {pages.map((p, i) => (
                    <View key={p.key} style={[styles.dot, i === page && styles.dotOn]} />
                  ))}
                </View>
              )}
            </Animated.View>

            {!status.canWriteSettings && (
              <Pressable accessibilityRole="button" onPress={() => LauncherKit?.setBrightness(status.brightness)}>
                <Text style={styles.note}>
                  Allow “Modify system settings” to use brightness and rotation lock. Tap here.
                </Text>
              </Pressable>
            )}
          </View>
        )}
      </Animated.View>

      {/* Touch and hold on the moon: Focus modes. */}
      {focusOpen && status && (
        <View style={styles.optionsLayer} pointerEvents="box-none">
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setFocusOpen(false)} accessibilityLabel="Close Focus" />
          <View style={[styles.optionsCard, { width: gridWidth }]}>
            <Text style={styles.optionsTitle}>Focus</Text>
            {FOCUS.map((f) => (
              <Pressable
                key={f.id}
                accessibilityRole="button"
                accessibilityState={{ selected: focus === f.id }}
                onPress={() => applyFocus(f.id)}
                style={({ pressed }) => [styles.focusRow, focus === f.id && styles.focusRowOn, pressed && styles.pressed]}
              >
                <Ionicons name={f.icon} size={22} color={focus === f.id ? '#1C1C1E' : CC.text} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.focusLabel, focus === f.id && { color: '#1C1C1E' }]}>{f.label}</Text>
                  <Text style={[styles.focusNote, focus === f.id && { color: '#3A3A3C' }]}>{f.note}</Text>
                </View>
              </Pressable>
            ))}
            {!status.hasDndAccess && (
              <Text style={styles.focusNote}>Allow Do Not Disturb access when asked, so Focus can quiet the phone.</Text>
            )}
          </View>
        </View>
      )}

      {/* The Timer shortcut: start one in a tap. */}
      {timerOpen && (
        <View style={styles.optionsLayer} pointerEvents="box-none">
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setTimerOpen(false)} accessibilityLabel="Close timer" />
          <View style={[styles.optionsCard, { width: gridWidth }]}>
            <Text style={styles.optionsTitle}>Timer</Text>
            <View style={styles.timerRow}>
              {TIMER_PRESETS.map((m) => (
                <Pressable
                  key={m}
                  accessibilityRole="button"
                  accessibilityLabel={`Start a ${m} minute timer`}
                  onPress={() => {
                    haptic('medium');
                    setTimerOpen(false);
                    onClose();
                    void startTimer(m);
                  }}
                  style={({ pressed }) => [styles.timerChip, pressed && styles.pressed]}
                >
                  <Text style={styles.timerNum}>{m}</Text>
                  <Text style={styles.timerUnit}>min</Text>
                </Pressable>
              ))}
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setTimerOpen(false);
                onClose();
                launchIntent('android.intent.action.SHOW_TIMERS').catch(() => openClockApp());
              }}
              style={({ pressed }) => [styles.autoRow, pressed && styles.pressed]}
            >
              <Ionicons name="time-outline" size={22} color={CC.text} />
              <Text style={styles.focusLabel}>Open Clock timers</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* Touch and hold on the brightness bar: brightness and auto brightness, in one card. */}
      {brightnessOpen && status && (
        <View style={styles.optionsLayer} pointerEvents="box-none">
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setBrightnessOpen(false)}
            accessibilityLabel="Close brightness options"
          />
          <View style={[styles.optionsCard, { width: gridWidth }]}>
            <Text style={styles.optionsTitle}>Brightness</Text>
            <Slider
              accessibilityLabel="Brightness"
              value={status.brightness}
              onChange={onBrightness}
              onEnd={onSliderEnd}
              trackColor={CC.sliderTrack}
              fillColor={CC.sliderFill}
              style={{ height: Math.round(64 * s), borderRadius: Math.round(32 * s) }}
              icon={(v) => <Ionicons name="sunny" size={Math.round(26 * s)} color={v > 0.08 ? CC.darkIcon : CC.text} />}
            />
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: status.autoBrightness }}
              accessibilityLabel="Auto brightness"
              onPress={() =>
                toggleAutoBrightness()
              }
              style={({ pressed }) => [styles.autoRow, pressed && styles.pressed]}
            >
              <Ionicons name="sunny-outline" size={22} color={CC.text} />
              <View style={styles.autoText}>
                <Text style={styles.autoTitle}>Auto brightness</Text>
                <Text style={styles.autoSub}>
                  {status.autoBrightness ? 'The phone adjusts to the light around you' : 'Brightness stays where you set it'}
                </Text>
              </View>
              <View style={[styles.switchTrack, status.autoBrightness && styles.switchOn]}>
                <View style={[styles.switchKnob, status.autoBrightness && styles.knobOn]} />
              </View>
            </Pressable>
          </View>
        </View>
      )}

      {/* Touch and hold on the volume bar: volume, and where the sound plays (phone, earbuds, other devices). */}
      {volumeOpen && status && (
        <View style={styles.optionsLayer} pointerEvents="box-none">
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setVolumeOpen(false)}
            accessibilityLabel="Close sound options"
          />
          <View style={[styles.optionsCard, { width: gridWidth }]}>
            <Text style={styles.optionsTitle}>Sound</Text>
            <Slider
              accessibilityLabel="Volume"
              value={status.mediaVolume}
              onChange={onVolume}
              onEnd={onSliderEnd}
              trackColor={CC.sliderTrack}
              fillColor={CC.sliderFill}
              style={{ height: Math.round(64 * s), borderRadius: Math.round(32 * s) }}
              icon={(v) => <Ionicons name={v > 0 ? 'volume-high' : 'volume-mute'} size={Math.round(26 * s)} color={v > 0.08 ? CC.darkIcon : CC.text} />}
            />
            <Text style={styles.optionsLabel}>Play sound on</Text>
            {outputs && outputs.length > 0
              ? outputs.map((o) => (
                  <Pressable
                    key={`${o.kind}|${o.name}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${o.name}${o.active ? ', playing now' : ''}: choose where sound plays`}
                    onPress={chooseOutput}
                    style={({ pressed }) => [styles.autoRow, pressed && styles.pressed]}
                  >
                    <Ionicons name={OUTPUT_ICONS[o.kind]} size={24} color={o.active ? CC.blue : CC.text} />
                    <View style={styles.autoText}>
                      <Text style={styles.autoTitle} numberOfLines={1}>
                        {o.name}
                      </Text>
                      <Text style={styles.autoSub}>{o.active ? 'Playing now' : 'Connected'}</Text>
                    </View>
                    {o.active ? (
                      <Ionicons name="checkmark-circle" size={22} color={CC.blue} />
                    ) : (
                      <Ionicons name="chevron-forward" size={18} color={CC.textMuted} />
                    )}
                  </Pressable>
                ))
              : (
                [
                  { icon: 'phone-portrait-outline', title: 'This phone', sub: 'Speaker or earpiece' },
                  { icon: 'headset-outline', title: 'Earbuds & headphones', sub: 'Bluetooth or wired' },
                  { icon: 'tv-outline', title: 'Other connected devices', sub: 'Speakers, cars, cast' },
                ] as const
              ).map((o) => (
                <Pressable
                  key={o.title}
                  accessibilityRole="button"
                  accessibilityLabel={`${o.title}: choose where sound plays`}
                  onPress={chooseOutput}
                  style={({ pressed }) => [styles.autoRow, pressed && styles.pressed]}
                >
                  <Ionicons name={o.icon} size={24} color={CC.text} />
                  <View style={styles.autoText}>
                    <Text style={styles.autoTitle}>{o.title}</Text>
                    <Text style={styles.autoSub}>{o.sub}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={CC.textMuted} />
                </Pressable>
              ))}
            {outputs && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Choose where sound plays"
                onPress={chooseOutput}
                style={({ pressed }) => [styles.outputButton, pressed && styles.pressed]}
              >
                <Ionicons name="swap-horizontal" size={18} color={CC.text} />
                <Text style={styles.autoTitle}>Choose where sound plays</Text>
              </Pressable>
            )}
            <Text style={styles.autoSub}>Opens Android&apos;s sound output switcher, where you tap the device to use.</Text>
          </View>
        </View>
      )}

      {/* Add a shortcut: the ones that are switched off, tap to bring one back. */}
      {addOpen && status && (
        <View style={styles.optionsLayer} pointerEvents="box-none">
          <Pressable style={StyleSheet.absoluteFill} onPress={() => { setAddOpen(false); setAddQuery(''); }} accessibilityLabel="Close" />
          <View style={[styles.optionsCard, { width: gridWidth, maxHeight: height * 0.7 }]}>
            <Text style={styles.optionsTitle}>Add a shortcut</Text>
            <TextInput
              value={addQuery}
              onChangeText={setAddQuery}
              placeholder="Search shortcuts"
              placeholderTextColor="rgba(255,255,255,0.45)"
              autoCorrect={false}
              style={styles.addSearch}
            />
            <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 4 }}>
              {hidden.length === 0 && <Text style={styles.autoSub}>Every shortcut is already on.</Text>}
              {hidden.filter((d) => d.label.toLowerCase().includes(addQuery.trim().toLowerCase())).map((d) => (
                <Pressable
                  key={d.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Add ${d.label}`}
                  onPress={() => {
                    saveOrder([...order, d.id]);
                    if (hidden.length <= 1) setAddOpen(false);
                  }}
                  style={({ pressed }) => [styles.autoRow, pressed && styles.pressed]}
                >
                  <Ionicons name={d.icon} size={24} color={CC.text} />
                  <View style={styles.autoText}>
                    <Text style={styles.autoTitle}>{d.label}</Text>
                  </View>
                  <Ionicons name="add-circle" size={26} color={CC.green} />
                </Pressable>
              ))}
            </ScrollView>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                saveOrder(DEFAULT_TILES);
                setAddOpen(false);
              }}
            >
              <Text style={[styles.autoSub, { textAlign: 'center' }]}>Reset to the original shortcuts</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* Swipe up anywhere to close. */}
    </View>
  );
}

const styles = StyleSheet.create({
  dim: { backgroundColor: 'rgba(8,12,20,0.66)' },
  dimOverApp: { backgroundColor: 'rgba(10,14,26,0.95)' },
  frosted: { backgroundColor: 'rgba(14,18,30,0.92)' },
  content: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' },
  row: { flexDirection: 'row' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tipWrap: { position: 'absolute', left: 24, right: 24, alignItems: 'center', zIndex: 20 },
  tip: {
    backgroundColor: 'rgba(255,255,255,0.95)',
    color: '#111111',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 7,
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
    overflow: 'hidden',
    boxShadow: '0px 6px 18px rgba(0,0,0,0.35)',
  },
  addSearch: { color: CC.text, fontSize: 16, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.1)' },
  optionsLayer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.55)' },
  optionsCard: { padding: 20, gap: 18, borderRadius: 34, backgroundColor: 'rgba(30,36,52,0.97)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.3)', overflow: 'hidden' },
  minus: { position: 'absolute', top: 4, left: 4, width: 26, height: 26, borderRadius: 13, boxShadow: '0px 2px 6px rgba(0,0,0,0.5)', backgroundColor: '#FF453A', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(10,14,26,0.9)' },
  addTile: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.4)', backgroundColor: 'rgba(255,255,255,0.06)' },
  optionsLabel: { color: 'rgba(255,255,255,0.62)', fontSize: 13, fontWeight: '600', marginBottom: -6 },
  optionsTitle: { color: '#FFFFFF', fontSize: 20, fontWeight: '700' },
  wideLabel: { color: '#FFFFFF', fontWeight: '600', flexShrink: 1 },
  resize: { position: 'absolute', right: 2, width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 2px 6px rgba(0,0,0,0.5)' },
  focusRow: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.08)', marginTop: -8 },
  focusRowOn: { backgroundColor: '#FFFFFF' },
  focusLabel: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  focusNote: { color: 'rgba(255,255,255,0.6)', fontSize: 12.5, marginTop: 1 },
  timerRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  timerChip: { flex: 1, aspectRatio: 1, borderRadius: 999, backgroundColor: 'rgba(255,159,10,0.22)', alignItems: 'center', justifyContent: 'center' },
  timerNum: { color: '#FF9F0A', fontSize: 26, fontWeight: '700' },
  timerUnit: { color: 'rgba(255,255,255,0.7)', fontSize: 12 },
  bigMedia: { alignItems: 'center', justifyContent: 'center', gap: 6 },
  bigArt: { borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  bigTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '700', marginTop: 6, maxWidth: '86%' },
  bigArtist: { color: 'rgba(255,255,255,0.65)', fontSize: 14, maxWidth: '86%' },
  bigControls: { flexDirection: 'row', alignItems: 'center', gap: 36, marginTop: 8 },
  autoRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 4 },
  outputButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  autoText: { flex: 1 },
  autoTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  autoSub: { color: 'rgba(255,255,255,0.62)', fontSize: 12.5, marginTop: 2 },
  switchTrack: { width: 52, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.22)', padding: 2, justifyContent: 'center' },
  switchOn: { backgroundColor: '#34C759' },
  switchKnob: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#FFFFFF', alignSelf: 'flex-start' },
  knobOn: { alignSelf: 'flex-end' },
  topPill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  topText: { color: CC.text, fontWeight: '600' },
  center: { alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.95 }], opacity: 0.88 },
  iconShadow: { textShadowColor: 'rgba(0,0,0,0.28)', textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } },
  gloss: { position: 'absolute' },
  focusPill: { flexDirection: 'row', alignItems: 'center' },
  focusDisc: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  focusTitle: { color: '#FFFFFF', fontWeight: '700' },
  focusSub: { color: 'rgba(255,255,255,0.7)', marginTop: 1 },
  mediaTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  cover: { backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  mediaTitle: { color: CC.text, marginTop: 'auto', fontWeight: '500' },
  mediaArtist: { color: CC.textMuted, marginTop: 2 },
  mediaControls: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, paddingHorizontal: 4 },
  sliderTrack: { borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.3)', boxShadow: '0px 6px 14px rgba(0,0,0,0.28)' },
  ringer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly' },
  ringerBtn: { alignItems: 'center', justifyContent: 'center' },
  tilePage: { flexDirection: 'row', flexWrap: 'wrap', alignContent: 'flex-start' },
  connect: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-evenly', alignContent: 'space-evenly' },
  dimText: { color: CC.textDim },
  caption: { color: 'rgba(255,255,255,0.86)', fontSize: 11, fontWeight: '500', marginTop: 4, height: LABEL_H - 4, lineHeight: LABEL_H - 4, textAlign: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.3)' },
  dotOn: { backgroundColor: '#FFFFFF' },
  note: { color: CC.textMuted, fontSize: 12, textAlign: 'center', lineHeight: 16, paddingHorizontal: 8, marginTop: 12 },
});
