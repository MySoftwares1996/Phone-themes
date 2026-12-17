import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type ComponentProps, type ComponentRef, type ReactNode, type RefObject } from 'react';
import {
  Alert,
  Animated,
  AppState,
  BackHandler,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { launchIntent } from '../launch';
import { LauncherKit, type IconStyle, type InstalledApp } from '../../modules/launcher-kit';
import type { useEdgeTrigger } from '../hooks/useEdgeTrigger';
import { haptic } from '../haptics';
import { useInstantSwitches } from '../hooks/instantSwitches';
import { openLockEditor } from '../lockscreen/LockEditor';
import { usePowerSave } from '../hooks/powerSave';
import type { useOtaUpdates } from '../hooks/useOtaUpdates';
import {
  COLUMN_OPTIONS,
  MAIN_PAGE_OPTIONS,
  ICON_SIZES,
  ROW_OPTIONS,
  SETTINGS_STYLES,
  useLauncherSettings,
  type ClockMode,
  type Design,
  type ClockStyle,
  type DrawerStyle,
  type HomeLayout,
  type IconSize,
  type IconSpacing,
  type SettingsStyle,
} from '../settings/LauncherSettings';
import { md, usePixel, ink, themed } from '../pixel/md';
import { useLightScheme, type SchemeChoice } from '../pixel/scheme';
import { useTheme } from '../theme/ThemeContext';
import { getTheme, themeList, type LauncherTheme } from '../theme/themes';
import { getWallpaper, resolveWallpapers, WALLPAPERS, type Wallpaper } from '../theme/wallpapers';
import { setLiveSettings, useLiveSettings } from '../liveAlerts/liveAlerts';
import { Glass } from './Glass';
import { hasPhoneAccess, requestPhoneAccess } from './PanelStatusBar';
import { GlowTile, shownStyle, useAppColor } from './GlowIcon';
import { useAppIcon } from './InstalledAppIcon';
import { buildFeatureChecks, buildSetupChecks, healthSummary } from '../settings/health';
import { RESTRICTED_SETTINGS } from './SetupCard';
import { ReportSheet } from '../support/ReportSheet';

type IconName = ComponentProps<typeof Ionicons>['name'];

type Route = 'wallpaper' | 'theme' | 'home' | 'icons' | 'centres' | 'defaults' | 'updates' | 'health';
const PAGE_TITLES: Record<Route, string> = {
  wallpaper: 'Wallpaper',
  theme: 'Theme',
  home: 'Home Screen',
  icons: 'App Icons',
  centres: 'Control & Notifications',
  defaults: 'Default Apps',
  updates: 'Software Update',
  health: 'Setup & Health',
};

/** Everything the Settings search finds: a name, the page it is on, and other words people may type. */
const SEARCH: { title: string; route: Route; words?: string }[] = [
  { title: 'Setup & Health', route: 'health', words: 'permissions setup install newest app apk features check' },
  { title: 'Wallpaper', route: 'wallpaper', words: 'background photo lock screen picture' },
  { title: 'Same wallpaper on lock screen', route: 'wallpaper', words: 'lock' },
  { title: 'Theme', route: 'theme', words: 'colours colors look style' },
  { title: 'Settings style', route: 'theme', words: 'glass classic material minimal' },
  { title: 'Animations', route: 'theme', words: 'motion parallax zoom' },
  { title: 'Live wallpaper', route: 'theme', words: 'moving light' },
  { title: 'Layout', route: 'home', words: 'home screen pages widgets standard' },
  { title: 'App drawer', route: 'home', words: 'app library all apps groups' },
  { title: 'Icons per row', route: 'home', words: 'columns rows grid' },
  { title: 'Main home screen', route: 'home', words: 'first page start' },
  { title: 'Clock', route: 'home', words: 'clock style time date' },
  { title: 'Unread badges', route: 'home', words: 'notification count dots' },
  { title: 'App icon style', route: 'icons', words: 'glass original themed' },
  { title: 'Icon size', route: 'icons', words: 'big small' },
  { title: 'Icon spacing', route: 'icons', words: 'gap padding' },
  { title: 'Instant switches', route: 'centres', words: 'shizuku wifi bluetooth data airplane toggle control centre direct' },
  { title: 'After unlocking, go to', route: 'centres', words: 'unlock home screen last app open' },
  { title: 'Lock screen', route: 'centres', words: 'lockscreen wake unlock clock privacy customize edit style' },
  { title: 'Status row', route: 'centres', words: 'status bar battery signal clock every app' },
  { title: 'Mobile signal & call pill', route: 'centres', words: 'sim phone access' },
  { title: 'Live Alerts', route: 'centres', words: 'capsule bubble island progress' },
  { title: 'Run without battery limits', route: 'centres', words: 'battery keep running closes' },
  { title: 'Send report to Claude', route: 'centres', words: 'problem report crash log bug' },
  { title: 'Control & notification centre', route: 'centres', words: 'swipe top edge panel quick settings' },
  { title: 'Notification access', route: 'centres', words: 'notifications music playing' },
  { title: 'Auto-start', route: 'centres', words: 'colorOS start by itself' },
  { title: 'Default apps', route: 'defaults', words: 'home app phone dialer launcher' },
  { title: 'Show setup prompts again', route: 'defaults', words: 'cards prompts' },
  { title: 'Software Update', route: 'updates', words: 'version runtime check restart ota' },
];

function searchSettings(query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return SEARCH.filter((e) => {
    const hay = `${e.title} ${PAGE_TITLES[e.route]} ${e.words ?? ''}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

const BLUE = '#0A84FF';
const GREEN = '#30D158';

const LAYOUT_TEXT: Record<HomeLayout, { label: string; hint: string }> = {
  standard: { label: 'Standard', hint: 'Your apps on swipeable home pages, with widgets to the left.' },
  drawer: { label: 'Drawer', hint: 'Widgets and your dock on a clean home screen. Swipe up for all apps.' },
};

const ICON_STYLE_TEXT: Record<IconStyle, { label: string; hint: string }> = {
  glass: { label: 'Glass', hint: 'Clear crystal glass icons for every app, like iOS 26.' },
  glow: { label: 'Glow', hint: 'Glass tiles tinted in each app’s color with a soft glow, like iOS 27. New apps join by themselves.' },
  colorful: { label: 'Vivid', hint: "Each app in its own colours, the same rounded shape, with a soft shine and shadow. Easy to tell apart at a glance." },
  tinted: { label: 'Tinted', hint: 'Every icon redrawn in one color.' },
  original: { label: 'Original', hint: 'Icons exactly as each app ships them.' },
};

const MANUAL_TEXT = {
  idle: '',
  checking: 'Checking…',
  'up-to-date': 'You have the latest version.',
  downloaded: 'Update downloaded. It installs on its own.',
  error: 'Could not check. Are you online?',
};

const cap = (v: string) => v[0].toUpperCase() + v.slice(1);

// ---------- Building blocks ----------

/** iOS-style glass segmented control: the selected option is a white pill. */
function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label = (v: T) => String(v),
}: {
  options: T[];
  value: T;
  onChange: (v: T) => void;
  label?: (v: T) => string;
}) {
  const pixel = usePixel();
  return (
    <View style={styles.segmented}>
      {options.map((opt) => {
        const selected = opt === value;
        return (
          <Pressable
            key={String(opt)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(opt)}
            style={[styles.segment, selected && styles.segmentOn, pixel && selected && { backgroundColor: md.secondaryContainer, boxShadow: undefined }]}
          >
            <Text numberOfLines={1} style={[styles.segmentText, selected && styles.segmentTextOn, pixel && selected && { color: md.onSecondaryContainer }]}>
              {label(opt)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** iOS switch: green track, white knob. */
function IosSwitch({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  const pixel = usePixel();
  if (pixel) {
    // Material 3 switch: a filled primary track while on, an outlined track with a small knob while off.
    return (
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityState={{ checked: value }}
        onPress={() => {
          haptic('select');
          onChange(!value);
        }}
        hitSlop={8}
        style={[
          styles.switch,
          { backgroundColor: value ? md.primary : md.surfaceContainerHighest, borderWidth: 2, borderColor: value ? md.primary : md.outline, padding: 4 },
          value && styles.switchOn,
        ]}
      >
        <View
          style={
            value
              ? { width: 22, height: 22, borderRadius: 11, backgroundColor: md.onPrimary }
              : { width: 14, height: 14, borderRadius: 7, marginLeft: 2, backgroundColor: md.outline }
          }
        />
      </Pressable>
    );
  }
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => {
        haptic('select');
        onChange(!value);
      }}
      hitSlop={8}
      style={[styles.switch, { backgroundColor: value ? GREEN : ink.a(0.22) }, value && styles.switchOn]}
    >
      <View style={styles.knob} />
    </Pressable>
  );
}

const DESIGNS: Design[] = ['pixel', 'ios'];
/** Pixel's colours: with the phone's dark theme (Auto), or always light or dark. */
const SCHEMES: SchemeChoice[] = ['auto', 'light', 'dark'];

/** What each Settings style changes: the cards, the icons, the dividers and the dimming. */
const LOOKS: Record<
  SettingsStyle,
  { label: string; hint: string; icon: number; iconRadius: number; divider: number; dim: string }
> = {
  glass: { label: 'Glass', hint: 'Frosted glass cards over your home screen.', icon: 32, iconRadius: 9, divider: 58, dim: 'rgba(4,8,24,0.6)' },
  classic: { label: 'Classic', hint: 'A tidy grouped list on a solid background, like the iPhone.', icon: 29, iconRadius: 7, divider: 54, dim: '#000000' },
  material: { label: 'Material', hint: 'Soft rounded cards with round icons.', icon: 38, iconRadius: 19, divider: 66, dim: 'rgba(10,12,22,0.94)' },
  minimal: { label: 'Minimal', hint: 'No cards: plain rows with colored symbols.', icon: 28, iconRadius: 0, divider: 52, dim: 'rgba(0,0,0,0.96)' },
};

function useLook() {
  const { settings } = useLauncherSettings();
  return { style: settings.settingsStyle, ...LOOKS[settings.settingsStyle] };
}

/** Colored icon: a rounded square (Glass, Classic), a circle (Material) or just the symbol (Minimal). */
function RowIcon({ icon, color }: { icon: IconName; color: string }) {
  const look = useLook();
  if (look.style === 'minimal') {
    return (
      <View style={{ width: look.icon, alignItems: 'center' }}>
        <Ionicons name={icon} size={23} color={color} />
      </View>
    );
  }
  return (
    <View
      style={[
        styles.rowIcon,
        { backgroundColor: color, width: look.icon, height: look.icon, borderRadius: look.iconRadius },
      ]}
    >
      <Ionicons name={icon} size={look.style === 'classic' ? 16 : look.style === 'material' ? 20 : 17} color="#FFFFFF" />
    </View>
  );
}

function Section({ title, footer, children }: { title?: string; footer?: string; children: ReactNode }) {
  const look = useLook();
  const pixel = usePixel();
  const material = look.style === 'material';
  return (
    <View style={styles.section}>
      {title ? (
        <Text style={[styles.sectionTitle, material && styles.sectionTitleMaterial, material && pixel && { color: md.primary }]}>{title}</Text>
      ) : null}
      {look.style === 'glass' ? (
        <Glass themed radius={24} intensity={0.95} style={styles.card}>
          {children}
        </Glass>
      ) : look.style === 'classic' ? (
        <View style={[styles.card, styles.classicCard]}>{children}</View>
      ) : material ? (
        <View style={[styles.card, styles.materialCard, pixel && { backgroundColor: md.surfaceContainer }]}>{children}</View>
      ) : (
        <View style={[styles.card, styles.minimalCard]}>{children}</View>
      )}
      {footer ? <Text style={styles.footer}>{footer}</Text> : null}
    </View>
  );
}

/** "Phone" access for the status row: mobile signal of each SIM, and the call pill. Stays on the phone. */
/**
 * Instant switches: with the free Shizuku helper app running, Wi-Fi, Bluetooth, mobile data and the rest flip right in
 * the control centre instead of opening Android's panel. Three steps, each ticked off as it is done.
 */
function InstantSwitchesSection() {
  const [state, reread] = useInstantSwitches();
  if (state === null) return null;
  const installed = state !== 'missing';
  const running = state === 'denied' || state === 'ready';
  const ready = state === 'ready';
  const allow = () => void LauncherKit?.requestInstantSwitchesAsync?.().then(reread).catch(reread);
  const step = (done: boolean, title: string, subtitle: string, button?: { label: string; onPress: () => void }) => (
    <Row
      icon={done ? 'checkmark-circle' : 'ellipse-outline'}
      color={done ? '#30D158' : '#0A84FF'}
      title={title}
      subtitle={subtitle}
      onPress={button?.onPress}
      right={button && !done ? <Text style={styles.valueWarn}>{button.label}</Text> : undefined}
    />
  );
  return (
    <Section
      title="Instant switches"
      footer="Works for Wi-Fi, Bluetooth, mobile data, airplane mode, location, NFC, Battery saver and Dark theme: one tap in the control centre turns them on or off right there. Shizuku is a free, open-source helper with the same rights as a computer cable; it only runs these switch commands and nothing is sent anywhere. After restarting the phone, open Shizuku and tap Start; until then a switch opens Android's panel. Touch and hold a switch for its full settings."
    >
      <Row
        icon="flash"
        color={ready ? '#30D158' : '#FF9F0A'}
        title="Status"
        subtitle={
          ready
            ? 'Ready: switches flip in the control centre'
            : running
              ? 'Shizuku is running: allow Phone Themes'
              : installed
                ? 'Shizuku is installed but not started'
                : 'Set up once: three steps'
        }
        right={<Text style={ready ? styles.value : styles.valueWarn}>{ready ? 'Ready' : 'Set up'}</Text>}
      />
      <Divider />
      {step(installed, 'Install Shizuku', 'Free, from the Play Store', { label: 'Get', onPress: () => LauncherKit?.openShizuku?.() })}
      <Divider />
      {step(
        running,
        'Start Shizuku',
        'In Shizuku: turn on Wireless debugging in Developer options, pair once, then tap Start',
        installed ? { label: 'Open', onPress: () => LauncherKit?.openShizuku?.() } : undefined,
      )}
      <Divider />
      {step(ready, 'Allow Phone Themes', 'One tap in Shizuku’s prompt', running ? { label: 'Allow', onPress: allow } : undefined)}
    </Section>
  );
}

/** Where unlocking from the theme's lock screen lands: the home screen (default) or the app that was open before. */
function UnlockToRow() {
  const [to, setTo] = useState<'home' | 'last'>(() => (LauncherKit?.getSetting('unlockTo') === 'last' ? 'last' : 'home'));
  return (
    <PickerRow icon="home" color="#0A84FF" title="After unlocking, go to">
      <Segmented<'home' | 'last'>
        options={['home', 'last']}
        value={to}
        onChange={(v) => {
          setTo(v);
          LauncherKit?.setSetting('unlockTo', v);
        }}
        label={(v) => ({ home: 'Home screen', last: 'Last app' })[v]}
      />
    </PickerRow>
  );
}

/** Live Alerts: the capsule at the top for rides, orders, timers and other things that are going on. */
function LiveAlertsSection() {
  const live = useLiveSettings();
  const apps = Object.entries(live.seen).sort((a, b) => a[1].localeCompare(b[1]));
  return (
    <Section
      title="Live Alerts"
      footer="A capsule in the middle of the status row for what is going on: a ride, an order, a timer. It uses the notifications apps already post, so an app that posts nothing with a clock or progress shows nothing. Swipe a capsule right to put it away, left for the next one. Apps appear in the list below once they have shown a capsule."
    >
      <Row
        icon="pulse"
        color="#FF375F"
        title="Live Alerts"
        subtitle="Capsule at the top of the home screen and in the panels"
        right={<IosSwitch value={live.enabled} onChange={(enabled) => setLiveSettings({ enabled })} label="Live Alerts" />}
      />
      <Divider />
      <PickerRow icon="hand-left" color="#0A84FF" title="Touch a capsule to">
        <Segmented<'open' | 'card'>
          options={['open', 'card']}
          value={live.tap}
          onChange={(tap) => setLiveSettings({ tap })}
          label={(v) => ({ open: 'Open the app', card: 'View the card' })[v]}
        />
      </PickerRow>
      <Divider />
      <Row
        icon="ellipse"
        color="#30D158"
        title="Shrink to a bubble after a while"
        subtitle="When nothing about it has changed"
        right={<IosSwitch value={live.bubble} onChange={(bubble) => setLiveSettings({ bubble })} label="Shrink to a bubble" />}
      />
      {apps.map(([pkg, name]) => (
        <View key={pkg}>
          <Divider />
          <Row
            icon="notifications"
            color="#8E8E93"
            title={name}
            right={
              <IosSwitch
                value={!live.off.includes(pkg)}
                onChange={(on) => setLiveSettings({ off: on ? live.off.filter((x) => x !== pkg) : [...live.off, pkg] })}
                label={`Live Alerts for ${name}`}
              />
            }
          />
        </View>
      ))}
    </Section>
  );
}

/**
 * Keeping the launcher on the phone: Android (ColorOS above all) closes apps it limits in the background, and a home
 * screen that is closed or crashes is replaced by the phone's own launcher. The last crash, if any, is shown so it
 * can be sent and fixed.
 */
function ReliabilitySection() {
  const [unlimited, setUnlimited] = useState<boolean | null>(null);
  const [problem, setProblem] = useState<{ time: number; text: string } | null>(null);
  const [report, setReport] = useState(false);
  useEffect(() => {
    const read = () => {
      try {
        setUnlimited(LauncherKit?.isIgnoringBatteryOptimizations?.() ?? null);
        // Only a complete record is shown (anything else must not take the whole Settings page down).
        const last = LauncherKit?.getLastProblem?.();
        setProblem(last && typeof last.text === 'string' && typeof last.time === 'number' ? last : null);
      } catch {
        // older build: nothing to show
      }
    };
    const first = setTimeout(read, 0);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && read());
    return () => {
      clearTimeout(first);
      sub.remove();
    };
  }, []);
  return (
    <Section
      title="Keep the launcher on"
      footer="If the phone goes back to its own launcher by itself, the launcher was closed or crashed. Allow it to run without battery limits, and in ColorOS also lock it in Recents (pull its card down). Something wrong? Send a report: you see all of it first, and you choose where it goes."
    >
      {unlimited !== null && (
        <Row
          icon="battery-charging"
          color="#30D158"
          title="Run without battery limits"
          subtitle={unlimited ? 'Allowed: Android won’t close the launcher to save battery' : 'Android may close the launcher in the background'}
          onPress={unlimited ? undefined : () => LauncherKit?.requestIgnoreBatteryOptimizations?.()}
          right={unlimited ? <Ionicons name="checkmark-circle" size={22} color="#30D158" /> : <Text style={styles.valueWarn}>Allow</Text>}
        />
      )}
      {problem && (
        <>
          {unlimited !== null && <Divider />}
          <Row
            icon="bug"
            color="#FF453A"
            title={`Last crash: ${new Date(problem.time).toLocaleString()}`}
            subtitle={problem.text.split('\n').slice(0, 6).join('\n')}
            onPress={() => {
              LauncherKit?.clearLastProblem?.();
              setProblem(null);
            }}
            right={<Text style={styles.valueWarn}>Clear</Text>}
          />
        </>
      )}
      {(unlimited !== null || problem) && <Divider />}
      <Row
        icon="paper-plane"
        color="#0A84FF"
        title="Send report to Claude"
        subtitle="App version, phone model, permissions, the last crash and recent errors. Nothing personal."
        onPress={() => setReport(true)}
        chevron
      />
      <ReportSheet visible={report} onClose={() => setReport(false)} />
    </Section>
  );
}

function PhoneAccessRow() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    const read = () => void hasPhoneAccess().then((v) => alive && setAllowed(v));
    read();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && read());
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  const ask = () => void requestPhoneAccess().then(setAllowed);
  return (
    <Row
      icon="cellular"
      color="#34C759"
      title="Mobile signal & call pill"
      subtitle={
        allowed
          ? 'Allowed. Each SIM that is on shows its bars; a call shows a pill at the top'
          : 'Allow “Phone” access to show each SIM’s signal and the call pill, like Android’s own bar'
      }
      onPress={allowed ? undefined : ask}
      right={allowed ? <Ionicons name="checkmark-circle" size={22} color="#30D158" /> : <Text style={styles.valueWarn}>Allow</Text>}
    />
  );
}

function Divider() {
  const look = useLook();
  return <View style={[styles.divider, { marginLeft: look.divider }]} />;
}

/** A row: icon, title, and something on the right (value, switch, chevron). */
function Row({
  icon,
  color,
  title,
  subtitle,
  right,
  onPress,
  chevron,
}: {
  icon: IconName;
  color: string;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <RowIcon icon={icon} color={color} />
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
      </View>
      {right}
      {chevron ? <Ionicons name="chevron-forward" size={18} color={ink.muted} /> : null}
    </Pressable>
  );
}

/** A row whose control (a segmented picker) sits under its title. */
function PickerRow({
  icon,
  color,
  title,
  children,
}: {
  icon: IconName;
  color: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.pickerRow}>
      <View style={styles.pickerHead}>
        <RowIcon icon={icon} color={color} />
        <Text style={styles.rowTitle}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

// ---------- Live preview of the icon settings ----------

function PreviewIcon({ app }: { app: InstalledApp }) {
  const theme = useTheme();
  const { settings } = useLauncherSettings();
  const tile = ICON_SIZES[settings.iconSize];
  const cornerRatio = theme.radius.icon / 56;
  const style = shownStyle(settings.iconStyle);
  const icon = useAppIcon(app.packageName, style, theme.colors.iconForeground, cornerRatio);
  const glow = useAppColor(app.packageName, style === 'glow');
  const scale = style === 'tinted' ? 0.7 : style === 'glass' || style === 'glow' ? 0.86 : 1;
  return (
    <View style={styles.previewCell}>
      <View
        style={[
          styles.previewTile,
          { width: tile, height: tile },
          style === 'tinted' && {
            backgroundColor: theme.colors.iconBackground,
            borderRadius: tile * cornerRatio,
          },
        ]}
      >
        {style === 'glow' && (
          <View style={StyleSheet.absoluteFill}>
            <GlowTile size={tile} radius={tile * cornerRatio} color={glow} />
          </View>
        )}
        {style === 'glass' && (
          <Glass themed radius={tile * cornerRatio} intensity={1.1} style={StyleSheet.absoluteFill} />
        )}
        {icon ? <Image source={{ uri: icon }} style={{ width: tile * scale, height: tile * scale }} /> : null}
      </View>
      <Text numberOfLines={1} style={styles.previewLabel}>
        {app.label}
      </Text>
    </View>
  );
}

// ---------- Wallpaper ----------

/** A small phone showing the wallpaper, as it looks on the home or the lock screen. */
function PhoneMini({ kind, wallpaper, photo, selected, onPress }: { kind: 'home' | 'lock'; wallpaper: Wallpaper; photo: string | null; selected: boolean; onPress: () => void }) {
  const time = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M/i, '');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${kind === 'home' ? 'Home screen' : 'Lock screen'} wallpaper`}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={styles.miniWrap}
    >
      <View style={[styles.mini, selected && styles.miniSelected]}>
        <LinearGradient colors={wallpaper.colors} style={StyleSheet.absoluteFill} />
        {photo ? <Image source={{ uri: photo }} resizeMode="cover" style={StyleSheet.absoluteFill} /> : null}
        {kind === 'lock' ? (
          <View style={styles.miniLock}>
            <Ionicons name="lock-closed" size={11} color={ink.a(0.85)} />
            <Text style={styles.miniTime}>{time}</Text>
          </View>
        ) : (
          <View style={styles.miniIcons}>
            {Array.from({ length: 8 }, (_, i) => (
              <View key={i} style={styles.miniIcon} />
            ))}
          </View>
        )}
      </View>
      <Text style={[styles.miniLabel, selected && styles.miniLabelOn]}>{kind === 'home' ? 'Home screen' : 'Lock screen'}</Text>
    </Pressable>
  );
}

function ThemeCard({ theme, selected, onPress }: { theme: LauncherTheme; selected: boolean; onPress: () => void }) {
  const wp = getWallpaper(theme.wallpaperId);
  // The icon shape, scaled down from the 56dp tile the theme is defined for.
  const r = (theme.radius.icon / 56) * 22;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${theme.name} theme`}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={styles.themeWrap}
    >
      <View style={[styles.themeRing, selected && { borderColor: theme.colors.accent }]}>
        <LinearGradient colors={wp.colors} style={styles.themeCard}>
          <Text style={[styles.themeClock, { fontWeight: theme.font.clockWeight }]}>9:41</Text>
          <View style={styles.themeIcons}>
            {[0, 1, 2, 3].map((i) => (
              <View key={i} style={[styles.themeIcon, { borderRadius: r, backgroundColor: i === 0 ? theme.colors.accent : ink.a(0.28) }]} />
            ))}
          </View>
          <View style={[styles.themeDock, { borderRadius: (theme.radius.dock / 34) * 8 }]} />
        </LinearGradient>
      </View>
      <Text numberOfLines={1} style={[styles.swatchName, selected && styles.miniLabelOn]}>
        {theme.name}
      </Text>
    </Pressable>
  );
}

function ThemeSection() {
  const { settings, update } = useLauncherSettings();
  return (
    <Section
      title="Theme"
      footer="A theme sets the colors, icon shape, clock style and wallpaper together. You can still change the wallpaper below."
    >
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.themeRow}>
        {themeList.map((t) => (
          <ThemeCard
            key={t.id}
            theme={t}
            selected={t.id === settings.themeId}
            onPress={() => update({ themeId: t.id, homeWallpaper: t.wallpaperId })}
          />
        ))}
      </ScrollView>
      <Divider />
      <PickerRow icon="albums" color="#5E5CE6" title="Settings style">
        <Segmented<SettingsStyle>
          options={SETTINGS_STYLES}
          value={settings.settingsStyle}
          onChange={(settingsStyle) => update({ settingsStyle })}
          label={(v) => LOOKS[v].label}
        />
        <Text style={styles.rowSubtitle}>{LOOKS[settings.settingsStyle].hint}</Text>
      </PickerRow>
      <Divider />
      <Row
        icon="sparkles"
        color="#BF5AF2"
        title="Live wallpaper"
        subtitle="Optional: soft moving light behind the icons"
        right={<IosSwitch value={settings.liveWallpaper} onChange={(v) => update({ liveWallpaper: v })} label="Live wallpaper" />}
      />
      <Divider />
      <Row
        icon="flash"
        color="#FF9F0A"
        title="Animations"
        subtitle="iOS-style taps, page parallax and app open zoom"
        right={<IosSwitch value={settings.animations} onChange={(v) => update({ animations: v })} label="Animations" />}
      />
    </Section>
  );
}

function WallpaperSection() {
  const { settings, update } = useLauncherSettings();
  // Older builds of the app can only set one wallpaper for both screens, and have no photo picker.
  const canSplit = typeof LauncherKit?.setWallpaperAsync === 'function';
  const canPhoto = typeof LauncherKit?.pickWallpaperPhotoAsync === 'function';
  const same = settings.lockWallpaper === 'same' || !canSplit;
  const [target, setTarget] = useState<'home' | 'lock'>('home');
  const [busy, setBusy] = useState(false);
  const editing = same ? 'home' : target;
  const resolved = resolveWallpapers(settings);
  const home = getWallpaper(settings.homeWallpaper);
  const lock = same ? home : getWallpaper(settings.lockWallpaper);
  const photoNow = editing === 'home' ? resolved.homePhoto : resolved.lockPhoto;
  const current = photoNow ? 'photo' : editing === 'home' ? home.id : lock.id;

  const pick = (id: string) => {
    if (editing === 'home') update({ homeWallpaper: id });
    else update({ lockWallpaper: id });
  };

  const pickPhoto = async () => {
    if (!canPhoto || !LauncherKit?.pickWallpaperPhotoAsync) {
      Alert.alert('Needs the next app build', 'Choosing your own photo is added by the next version of the app (an APK update).');
      return;
    }
    setBusy(true);
    try {
      // Same wallpaper on both screens: one photo for both.
      const uri = await LauncherKit.pickWallpaperPhotoAsync(same ? 'both' : editing);
      if (uri) {
        if (editing === 'home') update({ homeWallpaper: 'photo', homePhoto: uri });
        else update({ lockWallpaper: 'photo', lockPhoto: uri });
      }
    } catch {
      Alert.alert('Could not use that photo', 'Try another one.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section
      title="Wallpaper"
      footer={
        canSplit
          ? 'Changes reach the phone a few seconds after you pick one. The system colors follow the wallpaper.'
          : 'This version sets one wallpaper for both screens. The next app build adds a separate lock screen wallpaper and your own photos.'
      }
    >
      <View style={styles.miniRow}>
        <PhoneMini kind="home" wallpaper={home} photo={resolved.homePhoto} selected={editing === 'home'} onPress={() => setTarget('home')} />
        <PhoneMini
          kind="lock"
          wallpaper={lock}
          photo={resolved.lockPhoto}
          selected={editing === 'lock'}
          onPress={() => {
            if (!canSplit) return;
            if (same) update({ lockWallpaper: home.id === 'photo' ? 'default' : home.id });
            setTarget('lock');
          }}
        />
      </View>
      <View style={styles.swatches}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Choose one of your photos"
          accessibilityState={{ selected: current === 'photo', busy }}
          onPress={pickPhoto}
          disabled={busy}
          style={styles.swatchWrap}
        >
          <View style={[styles.swatchRing, current === 'photo' && styles.swatchRingOn]}>
            <View style={[styles.swatch, styles.photoTile]}>
              {photoNow ? (
                <Image source={{ uri: photoNow }} resizeMode="cover" style={StyleSheet.absoluteFill} />
              ) : (
                <Ionicons name="images" size={22} color={ink.text} />
              )}
            </View>
          </View>
          <Text numberOfLines={1} style={[styles.swatchName, current === 'photo' && styles.miniLabelOn]}>
            {busy ? 'Opening…' : 'My photos'}
          </Text>
        </Pressable>
        {WALLPAPERS.map((w) => {
          const on = w.id === current;
          return (
            <Pressable
              key={w.id}
              accessibilityRole="button"
              accessibilityLabel={`${w.name} wallpaper`}
              accessibilityState={{ selected: on }}
              onPress={() => pick(w.id)}
              style={styles.swatchWrap}
            >
              <View style={[styles.swatchRing, on && styles.swatchRingOn]}>
                <LinearGradient colors={w.colors} style={styles.swatch} />
              </View>
              <Text numberOfLines={1} style={[styles.swatchName, on && styles.miniLabelOn]}>
                {w.name}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {canSplit && (
        <>
          <Divider />
          <Row
            icon="lock-closed"
            color="#5E5CE6"
            title="Same wallpaper on lock screen"
            right={
              <IosSwitch
                value={settings.lockWallpaper === 'same'}
                onChange={(v) => {
                  update({ lockWallpaper: v ? 'same' : home.id === 'photo' ? 'default' : home.id });
                  if (v) setTarget('home');
                }}
                label="Same wallpaper on lock screen"
              />
            }
          />
        </>
      )}
    </Section>
  );
}

function Preview({ apps }: { apps: InstalledApp[] }) {
  const { settings } = useLauncherSettings();
  const shown = apps.slice(0, 4);
  if (!shown.length) return null;
  return (
    <Glass themed radius={28} intensity={0.8} style={styles.preview}>
      <View style={[styles.previewRow, { gap: { compact: 4, normal: 12, wide: 22 }[settings.iconSpacing] }]}>
        {shown.map((a) => (
          <PreviewIcon key={a.packageName} app={a} />
        ))}
      </View>
      <Text style={styles.previewCaption}>
        {ICON_STYLE_TEXT[settings.iconStyle].label} · {cap(settings.iconSize)} · {cap(settings.iconSpacing)}
      </Text>
    </Glass>
  );
}

// ---------- Sections with live system state ----------

function readDefaultDialer() {
  return LauncherKit?.isDefaultDialer() ?? false;
}

function useOnResume<T>(read: () => T) {
  const [value, setValue] = useState(read);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setValue(read()));
    return () => sub.remove();
  }, [read]);
  return value;
}

const readNotificationAccess = () => LauncherKit?.hasNotificationAccess() ?? false;
const readDefaultLauncher = () => LauncherKit?.isDefaultLauncher() ?? false;

function UpdatesSection({ updates }: { updates: ReturnType<typeof useOtaUpdates> }) {
  if (!updates.supported) {
    return (
      <Section title="App updates">
        <Row icon="cloud-download" color={BLUE} title="Updates" subtitle="Work in release builds of the app." />
      </Section>
    );
  }
  const version = updates.runningUpdateDate
    ? updates.runningUpdateDate.toLocaleDateString([], {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Built-in';
  const status = updates.manual !== 'checking' ? MANUAL_TEXT[updates.manual] : '';
  return (
    <Section title="App updates" footer={status || 'Updates download and install on their own, no restart prompt.'}>
      <Row icon="sparkles" color="#5E5CE6" title="Version" right={<Text style={styles.value}>{version}</Text>} />
      <Divider />
      <Row
        icon="hardware-chip"
        color="#8E8E93"
        title="Runtime"
        right={
          <Text style={styles.value}>
            {updates.channel ?? '–'} · {(updates.runtimeVersion ?? '–').slice(0, 8)}
          </Text>
        }
      />
      <Divider />
      {updates.isUpdatePending ? (
        <Row icon="refresh" color={GREEN} title="Restart to update" onPress={updates.apply} chevron />
      ) : (
        <Row
          icon="cloud-download"
          color={BLUE}
          title={updates.busy ? 'Checking…' : 'Check for updates'}
          onPress={updates.busy ? undefined : updates.checkNow}
          chevron={!updates.busy}
        />
      )}
    </Section>
  );
}


function batteryScreen(edge: ReturnType<typeof useEdgeTrigger>) {
  launchIntent('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS').catch(() =>
    edge.openAppSettings(),
  );
}

/** One page for everything the phone must allow, and what this installed app can do. */
function HealthSection({
  updates,
  edge,
  isDefault,
  notificationAccess,
}: {
  updates: ReturnType<typeof useOtaUpdates>;
  edge: ReturnType<typeof useEdgeTrigger>;
  isDefault: boolean;
  notificationAccess: boolean;
}) {
  const checks = buildSetupChecks({
    isDefault,
    notificationAccess,
    overlayWanted: edge.supported && edge.enabled,
    overlayPermitted: edge.permitted,
    topEdge: edge.topEdge,
    topEdgeEnabled: edge.topEdgeEnabled,
  });
  const features = buildFeatureChecks();
  const open: Record<string, () => void> = {
    home: () => LauncherKit?.openHomeSettings(),
    notifications: () => LauncherKit?.requestNotificationAccess(),
    topEdge: () => edge.openAccessibilitySettings(),
    overlay: () => edge.requestPermission(),
    battery: () => batteryScreen(edge),
  };
  const icons: Record<string, IconName> = {
    home: 'home',
    notifications: 'notifications',
    topEdge: 'swap-vertical',
    overlay: 'layers',
    battery: 'battery-charging',
  };
  const needsApp = features.some((f) => !f.available && f.inLatestApp);
  return (
    <>
      <Section title="Setup" footer="Each item opens the one Android screen where it is switched on. Come back here and the tick appears by itself.">
        {checks.map((c, i) => (
          <View key={c.id}>
            {i > 0 && <Divider />}
            <Row
              icon={icons[c.id] ?? 'checkmark'}
              color={c.state === 'ok' ? GREEN : c.state === 'todo' ? '#FF9F0A' : '#8E8E93'}
              title={c.title}
              subtitle={c.detail}
              right={
                c.state === 'ok' ? (
                  <Ionicons name="checkmark-circle" size={22} color={GREEN} />
                ) : (
                  <Text style={c.state === 'todo' ? styles.valueWarn : styles.value}>{c.label}</Text>
                )
              }
              onPress={c.state === 'ok' ? undefined : open[c.id]}
              chevron={c.state !== 'ok'}
            />
          </View>
        ))}
      </Section>
      <Section
        title="This installed app"
        footer={
          needsApp
            ? 'Some features are not in the app installed on this phone. Install the newest app (APK) once and they switch on. Everything else updates by itself.'
            : 'Updates arrive by themselves. Features marked “Next app” need a future app install.'
        }
      >
        {features.map((f, i) => (
          <View key={f.id}>
            {i > 0 && <Divider />}
            <Row
              icon={f.available ? 'checkmark' : 'download'}
              color={f.available ? GREEN : f.inLatestApp ? '#FF9F0A' : '#8E8E93'}
              title={f.title}
              right={
                <Text style={f.available ? styles.value : f.inLatestApp ? styles.valueWarn : styles.value}>
                  {f.available ? 'Ready' : f.inLatestApp ? 'Install app' : 'Next app'}
                </Text>
              }
            />
          </View>
        ))}
      </Section>
      <UpdatesSection updates={updates} />
    </>
  );
}

// ---------- The screen ----------

/**
 * iOS 26-style Settings: a full-screen page of grouped glass cards over the
 * blurred home screen, with a live preview of the icon settings.
 */
export function SettingsSheet({
  visible,
  updates,
  edge,
  apps,
  blurTarget,
  onClose,
}: {
  visible: boolean;
  updates: ReturnType<typeof useOtaUpdates>;
  edge: ReturnType<typeof useEdgeTrigger>;
  apps: InstalledApp[];
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
  onClose: () => void;
}) {
  useLightScheme(); // redraw in the other colours when the phone's theme changes
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const { settings, update } = useLauncherSettings();
  // Hot or on Battery saver: no live blur behind Settings (the tint alone is light work).
  const saving = usePowerSave();
  // iOS-style navigation: the list, and one page pushed on top of it.
  const [route, setRoute] = useState<Route | null>(null);
  const [shown, setShown] = useState<Route | null>(null);
  const [push] = useState(() => new Animated.Value(0));
  const go = (r: Route) => {
    setShown(r);
    setRoute(r);
    Animated.spring(push, { toValue: 1, stiffness: 320, damping: 34, mass: 1, useNativeDriver: true }).start();
  };
  const back = () => {
    setRoute(null);
    Animated.timing(push, { toValue: 0, duration: 230, useNativeDriver: true }).start(({ finished }) => {
      if (finished) setShown(null);
    });
  };
  const [anim] = useState(() => new Animated.Value(0));
  const [mounted, setMounted] = useState(visible);
  const [query, setQuery] = useState('');
  const results = query.trim() ? searchSettings(query) : null;
  const classic = settings.settingsStyle !== 'glass';
  const notificationAccess = useOnResume(readNotificationAccess);
  const isDefault = useOnResume(readDefaultLauncher);
  const isDefaultDialer = useOnResume(readDefaultDialer);
  const health = healthSummary(
    buildSetupChecks({
      isDefault,
      notificationAccess,
      overlayWanted: edge.supported && edge.enabled,
      overlayPermitted: edge.permitted,
      topEdge: edge.topEdge,
      topEdgeEnabled: edge.topEdgeEnabled,
    }),
    buildFeatureChecks(),
  );
  const wallpaperName = resolveWallpapers(settings).homePhoto ? 'Photo' : getWallpaper(settings.homeWallpaper).name;

  // Android Back: out of a page first, then close Settings.
  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (route) back();
      else onClose();
      return true;
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, route]);

  // Closed: the next opening starts at the list.
  useEffect(() => {
    if (visible) return;
    const t = setTimeout(() => {
      setRoute(null);
      setShown(null);
      setQuery('');
      push.setValue(0);
    }, 300);
    return () => clearTimeout(t);
  }, [visible, push]);

  useEffect(() => {
    if (visible) {
      const t = setTimeout(() => setMounted(true), 0);
      Animated.spring(anim, { toValue: 1, stiffness: 300, damping: 32, mass: 1, useNativeDriver: true }).start();
      return () => clearTimeout(t);
    }
    Animated.timing(anim, { toValue: 0, duration: 200, useNativeDriver: true }).start(({ finished }) => {
      if (finished) setMounted(false);
    });
  }, [visible, anim]);

  if (!mounted && !visible) return null;

  const pageStyle = {
    opacity: anim.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 0.7, 1] }),
    transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [height * 0.12, 0] }) }],
  };

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={visible ? 'auto' : 'none'}>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: anim }]}>
        {blurTarget && !saving ? (
          <BlurView
            blurTarget={blurTarget}
            blurMethod="dimezisBlurViewSdk31Plus"
            intensity={90}
            tint="dark"
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        <View
          style={[
            StyleSheet.absoluteFill,
            styles.dim,
            { backgroundColor: settings.design === 'pixel' && settings.settingsStyle === 'material' ? md.surface : LOOKS[settings.settingsStyle].dim },
          ]}
        />
      </Animated.View>

      <Animated.View style={[styles.fill, pageStyle]}>
        {/* Main list: iOS Settings. Each row opens its own page, sliding in from the right. */}
        <Animated.View
          style={[
            styles.fill,
            {
              opacity: push.interpolate({ inputRange: [0, 0.6], outputRange: [1, 0], extrapolate: 'clamp' }),
              transform: [{ translateX: push.interpolate({ inputRange: [0, 1], outputRange: [0, -width * 0.28] }) }],
            },
          ]}
          pointerEvents={route ? 'none' : 'auto'}
        >
          <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
            <Text style={styles.title}>Settings</Text>
            <Pressable
              accessibilityRole="button"
              onPress={onClose}
              hitSlop={10}
              style={({ pressed }) => pressed && styles.rowPressed}
            >
              {classic ? (
                <Text style={styles.doneLink}>Done</Text>
              ) : (
                <Glass themed radius={20} style={styles.donePill}>
                  <Text style={styles.doneText}>Done</Text>
                </Glass>
              )}
            </Pressable>
          </View>
          {/* Search: finds any setting and opens the page it is on. */}
          <View style={[styles.searchBox, classic ? styles.searchSolid : styles.searchGlass]}>
            <Ionicons name="search" size={17} color={ink.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search"
              placeholderTextColor={ink.muted}
              style={styles.searchInput}
              returnKeyType="search"
              autoCorrect={false}
              accessibilityLabel="Search settings"
            />
            {query ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery('')} hitSlop={10}>
                <Ionicons name="close-circle" size={17} color={ink.muted} />
              </Pressable>
            ) : null}
          </View>
          <ScrollView
            style={styles.fill}
            contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {results ? (
              results.length ? (
                <Section>
                  {results.map((r, i) => (
                    <View key={r.title}>
                      {i > 0 && <Divider />}
                      <Row icon="search" color="#636366" title={r.title} subtitle={PAGE_TITLES[r.route]} onPress={() => go(r.route)} chevron />
                    </View>
                  ))}
                </Section>
              ) : (
                <Text style={styles.noResults}>No settings match “{query.trim()}”</Text>
              )
            ) : (
            <>
            {LauncherKit && (
              <Section>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => LauncherKit?.openHomeSettings()}
                  style={({ pressed }) => [styles.profile, pressed && styles.rowPressed]}
                >
                  <LinearGradient colors={['#64D2FF', '#0A84FF']} style={styles.profileIcon}>
                    <Ionicons name="phone-portrait" size={30} color={ink.text} />
                  </LinearGradient>
                  <View style={styles.rowText}>
                    <Text style={styles.profileName}>Phone Themes Launcher</Text>
                    <Text style={styles.rowSubtitle}>
                      {isDefault ? 'Your home screen' : 'Not your home screen yet · tap to set'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={ink.muted} />
                </Pressable>
              </Section>
            )}

            <Section>
              <Row
                icon="shield-checkmark"
                color={health.warn ? '#FF9F0A' : GREEN}
                title="Setup & Health"
                right={
                  health.count > 0 ? (
                    <View style={styles.badge} accessibilityLabel={health.text}>
                      <Text style={styles.badgeText}>{health.count}</Text>
                    </View>
                  ) : (
                    <Text style={styles.value}>{health.text}</Text>
                  )
                }
                onPress={() => go('health')}
                chevron
              />
            </Section>

            <Section footer="Pixel: Material You colours from your wallpaper, light or dark with your phone, round icons. iPhone: the frosted glass look.">
              <PickerRow icon="phone-portrait" color="#34A853" title="Design">
                <Segmented
                  options={DESIGNS}
                  value={settings.design}
                  label={(d) => (d === 'pixel' ? 'Pixel' : 'iPhone')}
                  onChange={(design) => {
                    update(design === 'pixel' ? { design, settingsStyle: 'material', drawerStyle: 'all' } : { design, settingsStyle: 'classic', drawerStyle: 'library' });
                    // The Live Alert capsule at the top is part of the iPhone look.
                    setLiveSettings({ enabled: design === 'ios' });
                  }}
                />
              </PickerRow>
              {settings.design === 'pixel' && (
                <>
                  <Divider />
                  <PickerRow icon="contrast" color="#5E5CE6" title="Colours">
                    <Segmented
                      options={SCHEMES}
                      value={settings.pixelColors}
                      label={(c) => (c === 'auto' ? 'Auto' : c === 'light' ? 'Light' : 'Dark')}
                      onChange={(pixelColors) => update({ pixelColors })}
                    />
                  </PickerRow>
                </>
              )}
            </Section>

            <Section>
              <Row icon="image" color="#5AC8FA" title="Wallpaper" right={<Text style={styles.value}>{wallpaperName}</Text>} onPress={() => go('wallpaper')} chevron />
              <Divider />
              <Row icon="color-palette" color="#BF5AF2" title="Theme" right={<Text style={styles.value}>{getTheme(settings.themeId).name}</Text>} onPress={() => go('theme')} chevron />
            </Section>

            <Section>
              <Row icon="home" color={BLUE} title="Home Screen" right={<Text style={styles.value}>{LAYOUT_TEXT[settings.layout].label}</Text>} onPress={() => go('home')} chevron />
              <Divider />
              {/* Straight to the lock screen editor (it was only reachable inside Control & Notification Centre). */}
              <Row icon="lock-closed" color="#5E5CE6" title="Lock Screen" right={<Text style={styles.value}>{settings.lockScreen ? 'Customize' : 'Off'}</Text>} onPress={openLockEditor} chevron />
              <Divider />
              <Row icon="apps" color="#FF9F0A" title="App Icons" right={<Text style={styles.value}>{ICON_STYLE_TEXT[settings.iconStyle].label}</Text>} onPress={() => go('icons')} chevron />
            </Section>

            {edge.supported && (
              <Section>
                <Row
                  icon="toggle"
                  color="#8E8E93"
                  title="Control & Notification Centre"
                  right={<Text style={edge.topEdge ? styles.value : styles.valueWarn}>{edge.topEdge ? 'On' : 'Off'}</Text>}
                  onPress={() => go('centres')}
                  chevron
                />
              </Section>
            )}

            <Section>
              {LauncherKit && (
                <>
                  <Row icon="star" color="#34C759" title="Default Apps" onPress={() => go('defaults')} chevron />
                  <Divider />
                </>
              )}
              <Row icon="cloud-download" color="#8E8E93" title="Software Update" onPress={() => go('updates')} chevron />
            </Section>

            <Text style={styles.signature}>Phone Themes Launcher · iOS 26 glass</Text>
            </>
            )}
          </ScrollView>
        </Animated.View>

        {/* Detail page. */}
        {shown && (
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              {
                opacity: push.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 1, 1] }),
                transform: [{ translateX: push.interpolate({ inputRange: [0, 1], outputRange: [width, 0] }) }],
              },
            ]}
            pointerEvents={route ? 'auto' : 'none'}
          >
            <View style={[styles.navBar, { paddingTop: insets.top + 10 }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back to Settings"
                onPress={back}
                hitSlop={10}
                style={({ pressed }) => [styles.backButton, pressed && styles.rowPressed]}
              >
                <Ionicons name="chevron-back" size={26} color={BLUE} />
                <Text style={styles.backText}>Settings</Text>
              </Pressable>
              <Text pointerEvents="none" style={[styles.navTitle, { top: insets.top + 10 }]}>
                {PAGE_TITLES[shown]}
              </Text>
            </View>
            <ScrollView
              style={styles.fill}
              contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
              showsVerticalScrollIndicator={false}
            >
              {shown === 'wallpaper' && <WallpaperSection />}
              {shown === 'theme' && <ThemeSection />}
              {shown === 'home' && (
                <>
          <Section title="Layout" footer={LAYOUT_TEXT[settings.layout].hint}>
            <PickerRow icon="grid" color={BLUE} title="Layout">
              <Segmented<HomeLayout>
                options={['standard', 'drawer']}
                value={settings.layout}
                onChange={(layout) => update({ layout })}
                label={(v) => LAYOUT_TEXT[v].label}
              />
            </PickerRow>
            <Divider />
            <PickerRow icon="library" color="#0A84FF" title="App drawer">
              <Segmented<DrawerStyle>
                options={['library', 'all', 'groups']}
                value={settings.drawerStyle}
                onChange={(drawerStyle) => update({ drawerStyle })}
                label={(v) => ({ library: 'App Library', all: 'All apps', groups: 'Groups' })[v]}
              />
            </PickerRow>
            <Divider />
            <PickerRow icon="apps" color="#FF9F0A" title="Icons per row">
              <Segmented
                options={COLUMN_OPTIONS}
                value={settings.columns}
                onChange={(columns) => update({ columns })}
              />
            </PickerRow>
            {settings.layout === 'standard' && (
              <>
                <Divider />
                <PickerRow icon="home" color="#34C759" title="Main home screen">
                  <Segmented
                    options={MAIN_PAGE_OPTIONS}
                    value={settings.mainPage}
                    onChange={(mainPage) => update({ mainPage })}
                    label={(v) => (v === 0 ? 'Widgets' : `Page ${v}`)}
                  />
                </PickerRow>
                <Divider />
                <PickerRow
                  icon="albums"
                  color="#FF375F"
                  title={`Rows per screen · ${settings.columns * settings.rows} apps`}
                >
                  <Segmented options={ROW_OPTIONS} value={settings.rows} onChange={(rows) => update({ rows })} />
                </PickerRow>
              </>
            )}
            <Divider />
            <PickerRow icon="time" color="#30B0C7" title="Clock">
              <Segmented<ClockMode>
                options={['off', 'home', 'everywhere']}
                value={settings.clockMode}
                onChange={(clockMode) => update({ clockMode })}
                label={(v) => ({ off: 'Off', home: 'Home', everywhere: 'Every screen' })[v]}
              />
            </PickerRow>
            <Divider />
            <Row
              icon="notifications-circle"
              color="#FF3B30"
              title="Unread badges"
              subtitle="Show how many notifications an app has on its icon"
              right={<IosSwitch value={settings.badges} onChange={(badges) => update({ badges })} label="Unread badges" />}
            />
            {settings.clockMode !== 'off' && (
              <>
                <Divider />
                <PickerRow icon="text" color="#5E5CE6" title="Clock style">
                  <Segmented<ClockStyle>
                    options={['card', 'plain']}
                    value={settings.clockStyle}
                    onChange={(clockStyle) => update({ clockStyle })}
                    label={(v) => ({ card: 'Glass card', plain: 'Plain' })[v]}
                  />
                </PickerRow>
              </>
            )}
          </Section>
                </>
              )}
              {shown === 'icons' && (
                <>
                  <Preview apps={apps} />
          <Section title="App icons" footer={ICON_STYLE_TEXT[settings.iconStyle].hint}>
            <PickerRow icon="diamond" color="#64D2FF" title="Style">
              <Segmented<IconStyle>
                options={['glass', 'colorful', 'tinted', 'original']}
                value={settings.iconStyle}
                onChange={(iconStyle) => update({ iconStyle })}
                label={(v) => ICON_STYLE_TEXT[v].label}
              />
            </PickerRow>
            <Divider />
            <PickerRow icon="resize" color={GREEN} title="Size">
              <Segmented<IconSize>
                options={['small', 'medium', 'large']}
                value={settings.iconSize}
                onChange={(iconSize) => update({ iconSize })}
                label={cap}
              />
            </PickerRow>
            <Divider />
            <PickerRow icon="expand" color="#BF5AF2" title="Spacing">
              <Segmented<IconSpacing>
                options={['compact', 'normal', 'wide']}
                value={settings.iconSpacing}
                onChange={(iconSpacing) => update({ iconSpacing })}
                label={cap}
              />
            </PickerRow>
          </Section>
                </>
              )}
              {shown === 'centres' && (
                <>
          <InstantSwitchesSection />
          <Section
            title="Lock screen"
            footer="When you wake the phone, the theme's lock screen shows the clock, your widgets, Now playing, Live Alerts and which apps have notifications (their text stays hidden until you unlock, unless you choose otherwise). Swipe up to unlock with your fingerprint, face or PIN as usual: Android's own lock stays in charge, so the phone is exactly as safe. Swipe left for the camera; touch and hold to customize. It stays away during calls."
          >
            <Row
              icon="lock-closed"
              color="#5E5CE6"
              title="Theme lock screen"
              subtitle={
                !LauncherKit?.supportsLockScreen
                  ? 'Needs the newest version of the app'
                  : !edge.topEdge
                    ? 'Turn on “Swipe from the very top” below first'
                    : 'Shown when you wake the phone'
              }
              right={
                <IosSwitch
                  value={settings.lockScreen}
                  onChange={(lockScreen) => update({ lockScreen })}
                  label="Theme lock screen"
                />
              }
            />
            <Divider />
            <Row
              icon="color-palette"
              color="#FF375F"
              title="Customize"
              subtitle="Style, clock, widgets, notifications, buttons and wallpaper"
              onPress={openLockEditor}
              chevron
            />
            <Divider />
            <UnlockToRow />
            <Divider />
            <Row
              icon="battery-charging"
              color="#30D158"
              title="Charging animation"
              subtitle="When the charger goes in: home, other apps and the lock screen"
              right={
                <IosSwitch
                  value={settings.chargeAnimation}
                  onChange={(chargeAnimation) => update({ chargeAnimation, lock: { ...settings.lock, chargeRing: chargeAnimation } })}
                  label="Charging animation"
                />
              }
            />
          </Section>
          <Section
            title="Status row"
            footer="Android keeps its own status bar and cannot be restyled. Here it steps aside and this row shows the clock, the signal of each SIM that is on, Wi-Fi, Bluetooth and the iOS 26 battery, plus the call pill during a call. It shows only what fits, most important first. Network speed and app notification icons are not shown while it is on. “Also in every app” covers Android’s bar in other apps with the same row (it steps aside on the home screen, the lock screen and when the phone is sideways)."
          >
            <Row
              icon="battery-full"
              color="#30D158"
              title="iOS-style status row"
              subtitle="In the notification and control centres"
              right={
                <IosSwitch
                  value={settings.panelStatusBar}
                  onChange={(panelStatusBar) => update({ panelStatusBar })}
                  label="iOS-style status row"
                />
              }
            />
            <Divider />
            <Row
              icon="home"
              color="#0A84FF"
              title="Also on the home screen"
              subtitle="Replaces Android's bar while you are on the home screen"
              right={
                <IosSwitch
                  value={settings.homeStatusBar}
                  onChange={(homeStatusBar) => update({ homeStatusBar })}
                  label="Status row on the home screen"
                />
              }
            />
            <Divider />
            <Row
              icon="apps"
              color="#FF9F0A"
              title="Also in every app"
              subtitle={
                !LauncherKit?.setStatusStrip
                  ? 'Needs the newest version of the app'
                  : !edge.topEdge
                    ? 'Turn on “Swipe from the very top” below first'
                    : 'A black strip over Android’s bar, with the same row'
              }
              right={
                <IosSwitch
                  value={settings.statusEverywhere}
                  onChange={(statusEverywhere) => update({ statusEverywhere })}
                  label="Status row in every app"
                />
              }
            />
            <Divider />
            <PhoneAccessRow />
          </Section>
          <LiveAlertsSection />
          <ReliabilitySection />
          {edge.supported && (
            <Section
              title="Control & notification centre"
              footer={
                edge.topEdge
                  ? 'Swipe down from the top of the screen in any app: left half for notifications, right half for controls. Android’s own panel no longer opens from the top; a small link at the bottom of each centre still reaches it.'
                  : 'Until “Swipe from the very top” is on, a swipe on the status bar still opens Android’s own panel; use the small handles just under it instead (left: notifications, right: controls).'
              }
            >
              <Row
                icon="options"
                color="#8E8E93"
                title="Open from any app"
                right={<IosSwitch value={edge.enabled} onChange={edge.setEnabled} label="Open from any app" />}
              />
              {edge.enabled && !edge.permitted && (
                <>
                  <Divider />
                  <Row
                    icon="layers"
                    color="#FF9F0A"
                    title="Display over other apps"
                    subtitle="Needed for the corner swipes"
                    right={<Text style={styles.valueWarn}>Off</Text>}
                    onPress={edge.requestPermission}
                    chevron
                  />
                </>
              )}
              <Divider />
              <Row
                icon="swap-vertical"
                color={BLUE}
                title="Swipe from the very top"
                subtitle={
                  edge.topEdge
                    ? 'Replaces Android’s panel: left half notifications, right half controls'
                    : edge.topEdgeEnabled
                      ? 'Switched on but not running: turn it off and on again'
                      : 'Replace Android’s panel. Tap, then Downloaded apps → Phone Themes top swipe → On'
                }
                right={
                  <Text style={edge.topEdge ? styles.value : styles.valueWarn}>{edge.topEdge ? 'On' : 'Off'}</Text>
                }
                onPress={edge.openAccessibilitySettings}
                chevron
              />
              {RESTRICTED_SETTINGS && !edge.topEdge && !edge.topEdgeEnabled && (
                <>
                  <Divider />
                  <Row
                    icon="lock-open"
                    color="#FF9F0A"
                    title="Switch greyed out?"
                    subtitle="Android blocks it for apps not from the Play Store. Tap, then ⋮ → Allow restricted settings"
                    onPress={edge.openAppSettings}
                    chevron
                  />
                </>
              )}
              {edge.enabled && edge.permitted && !edge.topEdge && (
                <>
                  <Divider />
                  <Row
                    icon="eye"
                    color="#8E8E93"
                    title="Show handles"
                    subtitle="The small bars under the status bar. The swipe works without them."
                    right={
                      <IosSwitch
                        value={settings.edgeHandles}
                        onChange={(edgeHandles) => {
                          update({ edgeHandles });
                          LauncherKit?.setSetting('edgeHandlesVisible', edgeHandles ? '1' : '0');
                          LauncherKit?.syncEdgeTrigger();
                        }}
                        label="Show handles"
                      />
                    }
                  />
                </>
              )}
              {edge.enabled && edge.permitted && !edge.topEdge && (
                <>
                  <Divider />
                  <Row
                    icon="remove"
                    color={edge.showing ? '#30D158' : '#FF9F0A'}
                    title="Handles"
                    subtitle={
                      edge.showing
                        ? 'Under the status bar, left and right'
                        : `${edge.error ?? 'Your phone stopped them'}. Tap, then allow Autostart and set Battery to Unrestricted.`
                    }
                    right={
                      <Text style={edge.showing ? styles.value : styles.valueWarn}>
                        {edge.showing ? 'Showing' : 'Not showing'}
                      </Text>
                    }
                    onPress={edge.showing ? undefined : edge.openAppSettings}
                    chevron={!edge.showing}
                  />
                </>
              )}
              <Divider />
              <Row
                icon="notifications"
                color="#FF453A"
                title="Notification access"
                subtitle="Notifications and what's playing"
                right={
                  <Text style={notificationAccess ? styles.value : styles.valueWarn}>
                    {notificationAccess ? 'On' : 'Off'}
                  </Text>
                }
                onPress={() => LauncherKit?.requestNotificationAccess()}
                chevron
              />
            </Section>
          )}
          {LauncherKit && (
            <Section
              title="Keep it running"
              footer="Oppo, Realme, OnePlus, Xiaomi and Samsung phones stop background apps to save battery, which can switch off the swipe from the top and the edge handles. Allow this app to run in the background."
            >
              <Row
                icon="battery-charging"
                color="#30D158"
                title="Battery: no restrictions"
                subtitle="Don't let the phone stop the launcher"
                onPress={() => batteryScreen(edge)}
                chevron
              />
              <Divider />
              <Row
                icon="rocket"
                color="#FF9F0A"
                title="Auto-start (ColorOS)"
                subtitle="Allow the launcher to start by itself"
                onPress={() =>
                  launchIntent('android.intent.action.MAIN', {
                    packageName: 'com.coloros.safecenter',
                    className: 'com.coloros.safecenter.startupapp.StartupAppListActivity',
                  }).catch(() => edge.openAppSettings())
                }
                chevron
              />
            </Section>
          )}
                </>
              )}
              {shown === 'defaults' && (
                <>
          {LauncherKit && (
            <Section title="Default apps">
              <Row
                icon="home"
                color={BLUE}
                title="Phone Themes Launcher"
                subtitle={isDefault ? 'Your home screen' : 'Not your home screen yet'}
                right={<Text style={isDefault ? styles.value : styles.valueWarn}>{isDefault ? 'Default' : 'Set'}</Text>}
                onPress={() => LauncherKit?.openHomeSettings()}
                chevron
              />
              <Divider />
              <Row
                icon="call"
                color="#34C759"
                title="Phone"
                subtitle={isDefaultDialer ? 'Your phone app · tap to open' : 'Glass keypad, recents and call screen'}
                right={
                  <Text style={isDefaultDialer ? styles.value : styles.valueWarn}>
                    {isDefaultDialer ? 'Default' : 'Set'}
                  </Text>
                }
                onPress={() => (isDefaultDialer ? LauncherKit?.openDialer() : LauncherKit?.requestDefaultDialer())}
                chevron
              />
              <Divider />
              <Row
                icon="refresh"
                color="#8E8E93"
                title="Show setup prompts again"
                subtitle="Home app, Display over other apps, top swipe"
                onPress={() =>
                  update({ homeCardDismissed: false, overlayCardDismissed: false, topEdgeCardDismissed: false })
                }
              />
            </Section>
          )}
                </>
              )}
              {shown === 'updates' && <UpdatesSection updates={updates} />}
              {shown === 'health' && (
                <HealthSection updates={updates} edge={edge} isDefault={isDefault} notificationAccess={notificationAccess} />
              )}
            </ScrollView>
          </Animated.View>
        )}
      </Animated.View>
    </View>
  );
}

const styles = themed(() => ({
  miniRow: { flexDirection: 'row', justifyContent: 'center', gap: 28, paddingTop: 16, paddingBottom: 6 },
  miniWrap: { alignItems: 'center', gap: 6 },
  mini: {
    width: 84,
    height: 150,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: ink.a(0.18),
  },
  miniSelected: { borderColor: BLUE },
  miniLabel: { color: ink.muted, fontSize: 12, fontWeight: '500' },
  miniLabelOn: { color: ink.text, fontWeight: '600' },
  miniLock: { alignItems: 'center', paddingTop: 16, gap: 2 },
  miniTime: { color: ink.text, fontSize: 26, fontWeight: '300' },
  miniIcons: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, padding: 10, paddingTop: 22 },
  miniIcon: { width: 14, height: 14, borderRadius: 4, backgroundColor: ink.a(0.4) },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 10, paddingVertical: 10 },
  swatchWrap: { width: '25%', alignItems: 'center', paddingVertical: 6, gap: 4 },
  themeRow: { paddingHorizontal: 14, paddingVertical: 14, gap: 12 },
  themeWrap: { width: 86, alignItems: 'center', gap: 6 },
  themeRing: { padding: 3, borderRadius: 20, borderWidth: 2, borderColor: 'transparent' },
  themeCard: { width: 74, height: 108, borderRadius: 15, alignItems: 'center', paddingTop: 10, overflow: 'hidden' },
  themeClock: { color: ink.text, fontSize: 17 },
  themeIcons: { flexDirection: 'row', flexWrap: 'wrap', width: 52, gap: 4, marginTop: 10, justifyContent: 'center' },
  themeIcon: { width: 22, height: 22 },
  themeDock: { position: 'absolute', bottom: 6, width: 62, height: 14, backgroundColor: ink.a(0.22) },
  swatchRing: { padding: 3, borderRadius: 18, borderWidth: 2, borderColor: 'transparent' },
  swatchRingOn: { borderColor: BLUE },
  swatch: { width: 52, height: 52, borderRadius: 14 },
  swatchName: { color: ink.muted, fontSize: 11 },
  photoTile: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: ink.a(0.18) },
  fill: { flex: 1 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  profileIcon: { width: 56, height: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  profileName: { color: ink.text, fontSize: 18, fontWeight: '600' },
  navBar: { paddingHorizontal: 8, paddingBottom: 8, minHeight: 56 },
  backButton: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', paddingVertical: 4 },
  backText: { color: BLUE, fontSize: 17 },
  navTitle: { position: 'absolute', left: 0, right: 0, textAlign: 'center', color: ink.text, fontSize: 17, fontWeight: '600', lineHeight: 34 },
  dim: { backgroundColor: 'rgba(4,8,24,0.6)' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  title: { color: ink.text, fontSize: 34, fontWeight: '700', letterSpacing: -0.5 },
  donePill: { height: 40, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  doneText: { color: ink.text, fontSize: 16, fontWeight: '600' },
  content: { paddingHorizontal: 16, paddingTop: 8, gap: 22 },

  preview: { paddingVertical: 18, paddingHorizontal: 12, alignItems: 'center', gap: 12 },
  previewRow: { flexDirection: 'row', justifyContent: 'center' },
  previewCell: { width: 72, alignItems: 'center', gap: 6 },
  previewTile: { alignItems: 'center', justifyContent: 'center' },
  previewLabel: { color: ink.text, fontSize: 11.5, fontWeight: '500', maxWidth: 72 },
  previewCaption: { color: ink.muted, fontSize: 12.5, fontWeight: '600' },

  section: { gap: 7 },
  sectionTitle: {
    color: ink.muted,
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    paddingHorizontal: 16,
  },
  footer: { color: ink.muted, fontSize: 13, lineHeight: 18, paddingHorizontal: 16 },
  card: { paddingVertical: 2 },
  classicCard: { backgroundColor: ink.card, borderRadius: 12, overflow: 'hidden' },
  materialCard: { backgroundColor: ink.a(0.11), borderRadius: 30, overflow: 'hidden', paddingVertical: 6 },
  minimalCard: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: ink.a(0.14),
    marginHorizontal: -16,
    paddingHorizontal: 16,
  },
  sectionTitleMaterial: { textTransform: 'none', fontSize: 15, letterSpacing: 0, color: '#8AB4FF' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: ink.a(0.14), marginLeft: 58 },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    minHeight: 54,
    paddingVertical: 8,
  },
  rowPressed: { opacity: 0.6 },
  rowIcon: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { color: ink.text, fontSize: 16, fontWeight: '500' },
  rowSubtitle: { color: ink.muted, fontSize: 12.5, marginTop: 1 },
  value: { color: ink.muted, fontSize: 15 },
  badge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: '#FF3B30', alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: ink.text, fontSize: 13, fontWeight: '700' },
  doneLink: { color: BLUE, fontSize: 17, fontWeight: '600', paddingVertical: 6 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginBottom: 6, height: 38, borderRadius: 11, paddingHorizontal: 10 },
  searchSolid: { backgroundColor: ink.card },
  searchGlass: { backgroundColor: ink.a(0.12) },
  searchInput: { flex: 1, color: ink.text, fontSize: 16, paddingVertical: 0 },
  noResults: { color: ink.muted, fontSize: 15, textAlign: 'center', marginTop: 30 },
  valueWarn: { color: '#FF9F0A', fontSize: 15, fontWeight: '600' },

  pickerRow: { paddingHorizontal: 14, paddingVertical: 12, gap: 10 },
  pickerHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },

  segmented: { flexDirection: 'row', borderRadius: 14, padding: 3, backgroundColor: ink.a(0.1) },
  segment: { flex: 1, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  segmentOn: {
    backgroundColor: ink.a(0.94),
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  segmentText: { color: ink.text, fontSize: 14, fontWeight: '600' },
  segmentTextOn: { color: ink.inverse },

  switch: { width: 52, height: 32, borderRadius: 16, padding: 3, justifyContent: 'center' },
  switchOn: { alignItems: 'flex-end' },
  knob: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: ink.text,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  signature: { color: ink.a(0.4), fontSize: 12, textAlign: 'center', marginTop: 4 },
}));
