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
import { every, onStatusChanged } from '../hooks/changeEvents';
import { openApp } from './InstalledAppIcon';
import { useTopEdge } from '../hooks/useEdgeTrigger';
import { usePanelSwitch } from '../hooks/usePanelSwitch';
import { backdropOpacity, type SheetController } from '../hooks/useHomeSheets';
import { useNowPlaying } from '../widgets/useWidgetData';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { BatteryIcon } from './BatteryIcon';
import { PanelStatusBar } from './PanelStatusBar';
import { Frost } from './Frost';
import { Slider } from './Slider';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** A shortcut the user can show: built only when it is on screen. */
type TileDef = { id: string; icon: IconName; label: string; render: () => ReactNode };

/**
 * The shortcuts shown until the user changes them: the switches people reach for, all on one page. Shortcuts
 * that only open an app (already on the home screen) can be added back with Edit.
 */
const DEFAULT_TILES = ['torch', 'calc', 'cam', 'rec', 'alarm', 'loc', 'bat', 'auto', 'hot', 'dark', 'nfc', 'cast'];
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

function loadTiles(): string[] {
  try {
    const raw = LauncherKit?.getSetting(TILES_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : null;
    if (Array.isArray(list) && list.every((x) => typeof x === 'string')) return list as string[];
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
  sliderTrack: 'rgba(24,30,40,0.72)',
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

function readStatus(): ControlStatus | null {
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
async function timedTap(toggle: NonNullable<NonNullable<typeof LauncherKit>['toggleSystemTileAsync']>, kind: TileKind) {
  const started = Date.now();
  const ok = await toggle.call(LauncherKit, kind).catch(() => false);
  recordTileTap(kind, ok, Date.now() - started);
  return ok;
}

/** Opens an app by its Android category (calculator, gallery, ...). */
function openByCategory(category: string, onClose: () => void) {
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
async function openScreenRecorder(onClose: () => void) {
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
  caption,
}: {
  icon: IconName;
  label: string;
  size: number;
  on?: boolean;
  dim?: boolean;
  onColor?: string;
  onPress: () => void;
  /** The short name shown under the tile (the shortcut grid); none for the big switches. */
  caption?: string;
}) {
  const accent = onColor ?? ACCENT[icon] ?? CC.blue;
  const [scale] = useState(() => new Animated.Value(1));
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 38, bounciness: v === 1 ? 9 : 0 }).start();
  const radius = size * 0.34;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!on, disabled: dim }}
      onPress={onPress}
      onPressIn={() => to(0.9)}
      onPressOut={() => to(1)}
    >
      <Animated.View
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          transform: [{ scale }],
          boxShadow: on
            ? `0px 3px 10px ${tint(accent, 0.42)}`
            : '0px 3px 8px rgba(0,0,0,0.34)',
        }}
      >
        <Frost radius={radius} tone={on ? 'white' : dim ? 'dim' : 'smoke'} style={[{ width: size, height: size }, styles.center]}>
          {!on && !dim && (
            <LinearGradient
              pointerEvents="none"
              colors={[tint(accent, 0), tint(accent, 0.26)]}
              start={{ x: 0.5, y: 0.2 }}
              end={{ x: 0.5, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
          )}
          <Ionicons
            name={icon}
            size={size * 0.44}
            color={on ? accent : dim ? CC.iconDim : CC.text}
            style={
              on || dim
                ? undefined
                : { textShadowColor: tint(accent, 0.95), textShadowRadius: size * 0.22, textShadowOffset: { width: 0, height: 0 } }
            }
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
}: {
  icon: IconName;
  label: string;
  size: number;
  on: boolean;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.center,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: on ? color : 'rgba(255,255,255,0.16)' },
        on && { boxShadow: `0px 4px 14px ${tint(color, 0.55)}` },
        pressed && styles.pressed,
      ]}
    >
      <Ionicons name={icon} size={size * 0.46} color={CC.text} />
    </Pressable>
  );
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
  const [status, setStatus] = useState<ControlStatus | null>(readStatus);
  const { settings: launcherSettings } = useLauncherSettings();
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
  const topEdge = useTopEdge(open);
  const music = useNowPlaying(open);
  const panelSwitch = usePanelSwitch('right', onSwitch);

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
  /**
   * Flip the switch right away when this phone and build allow it (the top-swipe service taps the
   * real quick-settings tile); otherwise, or if that didn't work, open the system panel for it.
   */
  const flip = async (kind: TileKind, fallback: SystemPanel, patch?: Partial<ControlStatus>) => {
    const toggle = LauncherKit?.toggleSystemTileAsync;
    if (!topEdge || !toggle || !LauncherKit) return panel(fallback);
    haptic('light');
    if (patch) optimistic(patch);
    const ok = await timedTap(toggle, kind);
    if (!ok && patch) Object.keys(patch).forEach((k) => forget(k as keyof ControlStatus));
    refresh();
    if (!ok) panel(fallback);
  };

  /**
   * The same for switches that have no panel of their own in the app: flip the real tile when this
   * build can, otherwise open the phone's own settings page for it (and Settings itself if that is missing).
   */
  const flipOrOpen = async (kind: TileKind | null, action: string, patch?: Partial<ControlStatus>) => {
    const toggle = LauncherKit?.toggleSystemTileAsync;
    if (kind && topEdge && toggle && LauncherKit) {
      if (patch) optimistic(patch);
      const ok = await timedTap(toggle, kind);
      if (!ok && patch) Object.keys(patch).forEach((k) => forget(k as keyof ControlStatus));
      refresh();
      if (ok) return;
    }
    onClose();
    launchIntent(action).catch(() => launchIntent('android.settings.SETTINGS').catch(() => {}));
  };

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
    more?: { on?: boolean; dim?: boolean; onColor?: string },
  ): TileDef => ({
    id,
    icon,
    label,
    render: () => <Tile icon={icon} label={label} caption={caption} size={tcell} onPress={onPress} {...more} />,
  });
  const app = (category: string) => () => openByCategory(`android.intent.category.${category}`, onClose);
  const batteryIcon: IconName = status?.charging ? 'battery-charging' : 'battery-half';
  const catalog: TileDef[] = status
    ? [
          t('torch', 'flashlight', 'Torch', 'Torch', () => status.hasTorch && act(() => LauncherKit?.setTorch(!status.torch), { torch: !status.torch }), { on: status.torch, dim: !status.hasTorch, onColor: '#FF9F0A' }),
          t('calc', 'calculator', 'Calculator', 'Calculator', app('APP_CALCULATOR')),
          t('cam', 'camera', 'Camera', 'Camera', () => { onClose(); launchIntent('android.media.action.STILL_IMAGE_CAMERA').catch(() => {}); }),
          t('alarm', 'alarm', 'Alarms', 'Alarms', () => { onClose(); openClockApp(); }),
          t('rec', 'videocam', 'Screen recorder', 'Screen rec', screenRecord),
          t('loc', 'location', 'Location', 'Location', () => flip('location', 'location', { location: !status.location }), { on: status.location }),
          status.powerSave === undefined
            ? t('bat', batteryIcon, 'Battery', 'Battery', () => panel('battery'), { on: status.charging, onColor: CC.green })
            : t('bat', batteryIcon, 'Power saver', 'Power saver', () => flip('powersave', 'battery', { powerSave: !status.powerSave }), { on: status.powerSave, onColor: CC.green }),
          t('auto', 'sunny-outline', 'Auto brightness', 'Auto bright', toggleAutoBrightness, { on: status.autoBrightness, onColor: '#FF9F0A' }),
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
          t('nfc', 'card', 'NFC', 'NFC', () => flipOrOpen('nfc', 'android.settings.NFC_SETTINGS', status.nfc === undefined ? undefined : { nfc: !status.nfc }), { on: status.nfc }),
          t('dark', 'moon-outline', 'Dark theme', 'Dark theme', () => flipOrOpen('darktheme', 'android.settings.DISPLAY_SETTINGS', status.darkTheme === undefined ? undefined : { darkTheme: !status.darkTheme }), { on: status.darkTheme, onColor: '#5E5CE6' }),
          t('cast', 'tv', 'Cast', 'Cast', () => flipOrOpen(null, 'android.settings.CAST_SETTINGS')),
          t('data', 'stats-chart', 'Data usage', 'Data usage', () => flipOrOpen(null, 'android.settings.DATA_USAGE_SETTINGS')),
          t('vpn', 'shield-checkmark', 'VPN', 'VPN', () => flipOrOpen(null, 'android.settings.VPN_SETTINGS')),
          t('phone', 'call', 'Phone', 'Phone', () => { onClose(); LauncherKit?.openDialer(); }),
          t('contacts', 'people', 'Contacts', 'Contacts', app('APP_CONTACTS')),
          t('settings', 'settings', 'Settings', 'Settings', () => panel('settings')),
          t('x-wifi', 'wifi', 'Wi‑Fi', 'Wi‑Fi', () => flipOrOpen('wifi', 'android.settings.WIFI_SETTINGS', { wifi: !status.wifi }), { on: status.wifi }),
          t('x-bt', 'bluetooth', 'Bluetooth', 'Bluetooth', () => flipOrOpen('bluetooth', 'android.settings.BLUETOOTH_SETTINGS', { bluetooth: !status.bluetooth }), { on: !!status.bluetooth }),
          t('x-air', 'airplane', 'Airplane mode', 'Airplane', () => flipOrOpen('airplane', 'android.settings.AIRPLANE_MODE_SETTINGS', { airplane: !status.airplane }), { on: status.airplane, onColor: '#FF9F0A' }),
          ...SYSTEM_SHORTCUTS.map((x) => t(x.id, x.icon, x.label, x.label, () => flipOrOpen(null, x.action), { onColor: x.color })),
      ]
    : [];
  const visible = order.map((id) => catalog.find((d) => d.id === id)).filter((d): d is TileDef => !!d);
  const hidden = catalog.filter((d) => !order.includes(d.id));
  const allTiles: ReactNode[] = visible.map((d, n) =>
    editing ? (
      <View key={d.id} style={{ width: cell, height: trow, alignItems: 'center' }}>
        <Jiggle seed={n}>
          <View pointerEvents="none">{d.render()}</View>
        </Jiggle>
        <Badge label={`Remove ${d.label}`} onPress={() => saveOrder(order.filter((x) => x !== d.id))} />
      </View>
    ) : (
      <View key={d.id} style={{ width: cell, height: trow, alignItems: 'center' }}>
        {d.render()}
      </View>
    ),
  );
  if (editing) {
    allTiles.push(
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
      </Pressable>,
    );
  }
  // The shortcuts flow into pages of however many rows fit.
  const perPage = tileRows * 4;
  const pages: { key: string; items: ReactNode[] }[] = [];
  for (let i = 0; i < allTiles.length; i += perPage) pages.push({ key: `p${i / perPage}`, items: allTiles.slice(i, i + perPage) });
  if (pages.length === 0) pages.push({ key: 'p0', items: [] });

  const playing = music.playing;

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
        {blurTarget && !saving ? (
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
                <RoundButton icon="airplane" label="Aeroplane mode" size={buttonSize} on={status.airplane} color="#FF9F0A" onPress={() => flip('airplane', 'airplane', { airplane: !status.airplane })} />
                <RoundButton icon="swap-vertical" label="Mobile data" size={buttonSize} on={mobileDataOn} color={CC.green} onPress={() => flip('mobiledata', 'internet', status.airplane ? undefined : { mobileData: !mobileDataOn })} />
                <RoundButton icon="wifi" label="Wi-Fi" size={buttonSize} on={status.wifi} color="#0A84FF" onPress={() => flip('wifi', 'wifi', { wifi: !status.wifi })} />
                <RoundButton icon="bluetooth" label="Bluetooth" size={buttonSize} on={!!status.bluetooth} color="#0A84FF" onPress={() => flip('bluetooth', 'bluetooth', { bluetooth: !status.bluetooth })} />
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
                <View style={[styles.row, { gap }]}>
                  <Tile icon="sync" label="Auto-rotate" size={cell} on={status.autoRotate} onPress={() => act(() => LauncherKit?.setAutoRotate(!status.autoRotate), status.canWriteSettings ? { autoRotate: !status.autoRotate } : undefined)} />
                  <Tile icon="moon" label="Do Not Disturb" size={cell} on={status.doNotDisturb} onColor="#5E5CE6" onPress={() => act(() => LauncherKit?.setDoNotDisturb(!status.doNotDisturb), status.hasDndAccess ? { doNotDisturb: !status.doNotDisturb } : undefined)} />
                </View>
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
                        style={[styles.ringerBtn, { width: disc, height: disc, borderRadius: disc * 0.34 }, active && { backgroundColor: CC.white }]}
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
                trackColor={CC.sliderTrack}
                fillColor={CC.sliderFill}
                style={[styles.sliderTrack, { width: cell, height: rowH, borderRadius: cell * 0.42 }]}
                icon={(v) => <Ionicons name="sunny" size={cell * 0.38} color={v > 0.12 ? CC.darkIcon : CC.text} />}
              />
              <Slider
                orientation="vertical"
                accessibilityLabel="Volume"
                value={status.mediaVolume}
                onChange={onVolume}
                onEnd={onSliderEnd}
                onLongPress={() => setVolumeOpen(true)}
                trackColor={CC.sliderTrack}
                fillColor={CC.sliderFill}
                style={[styles.sliderTrack, { width: cell, height: rowH, borderRadius: cell * 0.42 }]}
                icon={(v) => (
                  <Ionicons name={v > 0 ? 'volume-high' : 'volume-mute'} size={cell * 0.38} color={v > 0.12 ? CC.blue : CC.text} />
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
  addSearch: { color: CC.text, fontSize: 16, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.1)' },
  optionsLayer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.55)' },
  optionsCard: { padding: 20, gap: 18, borderRadius: 34, backgroundColor: 'rgba(30,36,52,0.97)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.3)', overflow: 'hidden' },
  minus: { position: 'absolute', top: 4, left: 4, width: 26, height: 26, borderRadius: 13, boxShadow: '0px 2px 6px rgba(0,0,0,0.5)', backgroundColor: '#FF453A', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(10,14,26,0.9)' },
  addTile: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.4)', backgroundColor: 'rgba(255,255,255,0.06)' },
  optionsLabel: { color: 'rgba(255,255,255,0.62)', fontSize: 13, fontWeight: '600', marginBottom: -6 },
  optionsTitle: { color: '#FFFFFF', fontSize: 20, fontWeight: '700' },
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
  mediaTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  cover: { backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  mediaTitle: { color: CC.text, marginTop: 'auto', fontWeight: '500' },
  mediaArtist: { color: CC.textMuted, marginTop: 2 },
  mediaControls: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, paddingHorizontal: 4 },
  sliderTrack: { borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.3)' },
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
