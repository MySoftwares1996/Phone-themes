import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type ComponentRef, type RefObject } from 'react';
import {
  Animated,
  AppState,
  Platform,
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
import { canLockScreen } from '../doubleTapLock';
import { useSheetLayer } from '../backStack';
import { setWidgetLook, useWidgetLook, type WidgetLook } from '../widgets/widgetLook';
import { useAutoHeight, useWidgetsAlign, type WidgetsAlign } from '../widgets/widgetLayout';
import { LauncherKit, type IconStyle, type InstalledApp } from '../../modules/launcher-kit';
import type { useEdgeTrigger } from '../hooks/useEdgeTrigger';
import { openLockEditor } from '../lockscreen/LockEditor';
import { usePowerSave } from '../hooks/powerSave';
import type { useOtaUpdates } from '../hooks/useOtaUpdates';
import {
  COLUMN_OPTIONS,
  MAIN_PAGE_OPTIONS,
  ROW_OPTIONS,
  useLauncherSettings,
  type ClockMode,
  type DrawerStyle,
  type HomeLayout,
  type IconSize,
  type IconSpacing,
} from '../settings/LauncherSettings';
import { md, ink } from '../pixel/md';
import { useLightScheme, type SchemeChoice } from '../pixel/scheme';
import { buildFeatureChecks, buildSetupChecks, healthSummary } from '../settings/health';
import { setLiveSettings, useLiveSettings } from '../liveAlerts/liveAlerts';
import { RESTRICTED_SETTINGS } from './SetupCard';
import {
  BLUE,
  GREEN,
  ICON_STYLE_TEXT,
  cap,
  Segmented,
  IosSwitch,
  Section,
  Divider,
  Row,
  PickerRow,
  styles,
} from './settings/ui';
import {
  UnlockToRow,
  LiveAlertsSection,
  GesturesSection,
  ReliabilitySection,
  PhoneAccessRow,
  SetupProgressCard,
  askWifiName,
  useWifiNameAllowed,
  WifiNameRow,
  DeviceOwnerRow,
  ThemeSection,
  WallpaperSection,
  Preview,
  UpdatesSection,
  batteryScreen,
  HealthSection,
} from './settings/sections';

type Route =
  | 'look'
  | 'icons'
  | 'home'
  | 'appscreen'
  | 'widgets'
  | 'lock'
  | 'status'
  | 'panels'
  | 'gestures'
  | 'defaults'
  | 'running'
  | 'updates'
  | 'help'
  | 'health';

const PAGE_TITLES: Record<Route, string> = {
  look: 'Colours & wallpaper',
  icons: 'Icons',
  home: 'Home screen',
  appscreen: 'App screen',
  widgets: 'Widgets',
  lock: 'Lock screen',
  status: 'Status bar & Live Alerts',
  panels: 'Control & notification centre',
  gestures: 'Gestures',
  defaults: 'Default apps',
  running: 'Keep it running',
  updates: 'Software update',
  help: 'Help & report',
  health: 'Setup & Health',
};

/** Oppo, Realme and OnePlus phones (ColorOS / OxygenOS) have the Auto-start screen the row opens. */
const IS_COLOROS = /oppo|realme|oneplus/i.test(
  `${Platform.OS === 'android' ? (Platform.constants?.Manufacturer ?? '') : ''} ${Platform.OS === 'android' ? (Platform.constants?.Brand ?? '') : ''}`,
);

/** Everything the Settings search finds: a name, the page it is on, and other words people may type. */
const SEARCH: { title: string; route: Route; words?: string }[] = [
  { title: 'Setup & Health', route: 'health', words: 'permissions setup install newest app apk features check' },
  { title: 'Colours', route: 'look', words: 'colors light dark auto material you scheme' },
  { title: 'Wallpaper', route: 'look', words: 'background photo lock screen picture' },
  { title: 'Same wallpaper on lock screen', route: 'look', words: 'lock' },
  { title: 'Theme', route: 'look', words: 'colours colors look style' },
  { title: 'Animations', route: 'look', words: 'motion parallax zoom' },
  { title: 'Live wallpaper', route: 'look', words: 'moving light' },
  { title: 'App icon style', route: 'icons', words: 'glass original themed vivid' },
  { title: 'Icon size', route: 'icons', words: 'big small' },
  { title: 'Icon spacing', route: 'icons', words: 'gap padding' },
  { title: 'Layout', route: 'home', words: 'home screen pages widgets standard drawer' },
  { title: 'Icons per row', route: 'home', words: 'columns rows grid' },
  { title: 'Main home screen', route: 'home', words: 'first page start' },
  { title: 'Clock', route: 'home', words: 'clock style time date' },
  { title: 'Unread badges', route: 'home', words: 'notification count dots' },
  { title: 'App screen opens on', route: 'appscreen', words: 'app library all apps groups drawer chips' },
  { title: 'Widget look', route: 'widgets', words: 'soft dark light clear glass text readable' },
  { title: 'Place the widgets', route: 'widgets', words: 'top middle bottom position placement align' },
  { title: 'Auto height', route: 'widgets', words: 'size tall short length' },
  { title: 'Theme lock screen', route: 'lock', words: 'lockscreen wake unlock clock privacy customize edit style' },
  { title: 'After unlocking, go to', route: 'lock', words: 'unlock home screen last app open' },
  { title: 'Charging animation', route: 'lock', words: 'charger plug ring battery' },
  { title: 'Status row', route: 'status', words: 'status bar battery signal clock every app' },
  { title: 'Text colour on the home screen', route: 'status', words: 'status bar clock white black dark light wallpaper contrast auto' },
  { title: 'Battery percentage', route: 'status', words: 'battery percent number inside outside hide show' },
  { title: 'Mobile signal & call pill', route: 'status', words: 'sim phone access' },
  { title: 'Live Alerts', route: 'status', words: 'capsule bubble island progress rides orders timers' },
  { title: 'Frosted notification banner', route: 'panels', words: 'banner heads up floating popup notification card' },
  { title: 'Open from any app', route: 'panels', words: 'swipe top edge panel quick settings control notification centre' },
  { title: 'Swipe from the very top', route: 'panels', words: 'accessibility service handles' },
  { title: 'Notification access', route: 'panels', words: 'notifications music playing' },
  { title: 'Double-tap to lock', route: 'gestures', words: 'lock screen home status bar tap' },
  { title: 'Double tap to wake', route: 'gestures', words: 'display wake screen' },
  { title: 'Default apps', route: 'defaults', words: 'home app phone dialer launcher' },
  { title: 'Show setup prompts again', route: 'defaults', words: 'cards prompts' },
  { title: 'Run without battery limits', route: 'running', words: 'battery keep running closes' },
  ...(IS_COLOROS ? [{ title: 'Auto-start', route: 'running' as Route, words: 'colorOS start by itself' }] : []),
  { title: 'Software update', route: 'updates', words: 'version runtime check restart ota' },
  { title: 'Send report to Claude', route: 'help', words: 'problem report crash log bug' },
];

function searchSettings(query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return SEARCH.filter((e) => {
    const hay = `${e.title} ${PAGE_TITLES[e.route]} ${e.words ?? ''}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}


const WIDGET_LOOKS: Record<WidgetLook, string> = { soft: 'Soft dark', light: 'Light', clear: 'Clear' };
const ALIGN_LABEL: Record<WidgetsAlign, string> = { top: 'Top', middle: 'Middle', bottom: 'Bottom' };
const DRAWER_LABEL: Record<DrawerStyle, string> = { all: 'All apps', groups: 'App Library' };

const LAYOUT_TEXT: Record<HomeLayout, { label: string; hint: string }> = {
  standard: { label: 'Standard', hint: 'Your apps on swipeable home pages, with widgets to the left.' },
  drawer: { label: 'Drawer', hint: 'Widgets and your dock on a clean home screen. Swipe up for all apps.' },
};


/** Pixel's colours: with the phone's dark theme (Auto), or always light or dark. */
const SCHEMES: SchemeChoice[] = ['auto', 'light', 'dark'];
const SCHEME_LABEL: Record<SchemeChoice, string> = { auto: 'Auto', light: 'Light', dark: 'Dark' };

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
  const liveSettings = useLiveSettings();
  const widgetLook = useWidgetLook();
  const [widgetsAlign, setWidgetsAlign] = useWidgetsAlign();
  const [autoHeight, setAutoHeight] = useAutoHeight();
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
  // One switch for the theme's notification centre, control centre and status row (details live under Options).
  const panelsOn = settings.panelStatusBar || settings.homeStatusBar || settings.statusEverywhere || (edge.supported && edge.enabled);
  const setPanels = (on: boolean) => {
    update({ panelStatusBar: on, homeStatusBar: on, statusEverywhere: on });
    if (edge.supported && edge.enabled !== on) edge.setEnabled(on);
  };
  const [anim] = useState(() => new Animated.Value(0));
  const [mounted, setMounted] = useState(visible);
  const [query, setQuery] = useState('');
  const results = query.trim() ? searchSettings(query) : null;
  const notificationAccess = useOnResume(readNotificationAccess);
  const isDefault = useOnResume(readDefaultLauncher);
  const isDefaultDialer = useOnResume(readDefaultDialer);
  const wifiNameAllowed = useWifiNameAllowed();
  const setupChecks = buildSetupChecks({
    isDefault,
    notificationAccess,
    overlayWanted: edge.supported && edge.enabled,
    overlayPermitted: edge.permitted,
    topEdge: edge.topEdge,
    topEdgeEnabled: edge.topEdgeEnabled,
    wifiName: wifiNameAllowed,
  });
  const health = healthSummary(setupChecks, buildFeatureChecks());
  /** The one next step on the setup card: the Android screen for it, or the Setup & Health page for the rest. */
  const doNext = (id: string) => {
    if (id === 'home') LauncherKit?.openHomeSettings();
    else if (id === 'notifications') LauncherKit?.requestNotificationAccess();
    else if (id === 'topEdge') edge.openAccessibilitySettings();
    else if (id === 'overlay') edge.requestPermission();
    else if (id === 'wifiName') void askWifiName();
    else go('health');
  };

  // Android Back: out of a page first (the home screen's Back handler asks this layer before closing Settings).
  useSheetLayer('settings', visible && route !== null, () => back());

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
            { backgroundColor: md.surface },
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
              <Text style={styles.doneLink}>Done</Text>
            </Pressable>
          </View>
          {/* Search: finds any setting and opens the page it is on. */}
          <View style={[styles.searchBox, styles.searchSolid]}>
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
                <Divider />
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
            )}

            {LauncherKit && <SetupProgressCard checks={setupChecks} onNext={doNext} />}

            <Section title="Appearance">
              <Row icon="color-palette" color="#5E5CE6" title="Colours & wallpaper" subtitle="Light · dark · wallpaper · theme" right={<Text style={styles.value}>{SCHEME_LABEL[settings.pixelColors]}</Text>} onPress={() => go('look')} chevron />
              <Divider />
              <Row icon="apps" color="#FF9F0A" title="Icons" subtitle="Style · size · spacing" right={<Text style={styles.value}>{ICON_STYLE_TEXT[settings.iconStyle].label}</Text>} onPress={() => go('icons')} chevron />
            </Section>

            <Section title="Home & App Library">
              <Row icon="home" color={BLUE} title="Home screen" subtitle="Layout · pages · clock · badges" right={<Text style={styles.value}>{LAYOUT_TEXT[settings.layout].label}</Text>} onPress={() => go('home')} chevron />
              <Divider />
              <Row icon="library" color="#34C759" title="App screen" subtitle="App Library · All apps" right={<Text style={styles.value}>{DRAWER_LABEL[settings.drawerStyle]}</Text>} onPress={() => go('appscreen')} chevron />
              <Divider />
              <Row icon="albums" color="#FF6B35" title="Widgets" subtitle="Look · size · placement" right={<Text style={styles.value}>{WIDGET_LOOKS[widgetLook]}</Text>} onPress={() => go('widgets')} chevron />
            </Section>

            <Section
              title="Panels & status bar"
              footer={
                panelsOn
                  ? undefined
                  : edge.topEdge
                    ? 'The status row and the corner swipes are off. The swipe from the very top is still switched on in Android’s accessibility settings; turn it off there (Options) to get Android’s own panels back.'
                    : 'Android’s own notification panel, quick settings and status bar are in use.'
              }
            >
              <Row
                icon="toggle"
                color="#30B0C7"
                title="Notification centre, control centre & status bar"
                subtitle={panelsOn ? 'The theme’s own, in every app' : 'Off: Android’s own'}
                right={<IosSwitch value={panelsOn} onChange={setPanels} label="Notification centre, control centre and status bar" />}
              />
              {(edge.supported || canLockScreen()) && <Divider />}
              {(edge.supported || canLockScreen()) && (
                <Row
                  icon="options"
                  color="#8E8E93"
                  title="Options & access"
                  subtitle="Status row, swipe from the top, gestures"
                  right={edge.supported && panelsOn && !edge.topEdge ? <Text style={styles.valueWarn}>Needs access</Text> : undefined}
                  onPress={() => go(edge.supported ? 'panels' : 'gestures')}
                  chevron
                />
              )}
            </Section>

            <Section title="Lock screen">
              <Row icon="lock-closed" color="#5E5CE6" title="Lock screen" subtitle="Style · charging · unlock" right={<Text style={styles.value}>{settings.lockScreen ? 'On' : 'Off'}</Text>} onPress={() => go('lock')} chevron />
            </Section>

            <Section title="Notifications & Live Alerts">
              <Row
                icon="pulse"
                color="#FF375F"
                title="Live Alerts"
                subtitle={liveSettings.enabled ? 'Capsule for rides, orders, timers' : 'Off: no capsule, nothing pinned in the notification centre'}
                right={<IosSwitch value={liveSettings.enabled} onChange={(enabled) => setLiveSettings({ enabled })} label="Live Alerts" />}
              />
            </Section>

            <Section title="Phone & permissions">
              {LauncherKit && (
                <>
                  <Row icon="star" color="#34C759" title="Default apps" subtitle="Home app · phone" onPress={() => go('defaults')} chevron />
                  <Divider />
                  <Row icon="battery-charging" color="#30D158" title="Keep it running" subtitle="Battery · auto-start" onPress={() => go('running')} chevron />
                  <Divider />
                </>
              )}
              <Row icon="cloud-download" color="#8E8E93" title="Software update" onPress={() => go('updates')} chevron />
              <Divider />
              <Row icon="paper-plane" color="#0A84FF" title="Help & report" subtitle="Send a report to Claude" onPress={() => go('help')} chevron />
            </Section>

            <Text style={styles.signature}>Phone Themes Launcher</Text>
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
              {shown === 'look' && (
                <>
                  <Section footer="Material You colours from your wallpaper, light or dark with your phone, round icons.">
                    <PickerRow icon="contrast" color="#5E5CE6" title="Colours">
                      <Segmented
                        options={SCHEMES}
                        value={settings.pixelColors}
                        label={(c) => SCHEME_LABEL[c]}
                        onChange={(pixelColors) => update({ pixelColors })}
                      />
                    </PickerRow>
                  </Section>
                  <WallpaperSection />
                  <ThemeSection />
                </>
              )}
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
          </Section>
                </>
              )}
              {shown === 'appscreen' && (
                <Section footer="App Library works like the iPhone’s: cards in two columns with the group name under each, Suggestions and Recently added first, then your groups, the most used first. Tap an icon to open the app, or the small cluster to see the whole group. Tap the search bar for an A to Z list. All apps is one alphabetical grid. The two chips at the top switch between them, and the last one you tap is remembered.">
                  <PickerRow icon="library" color="#0A84FF" title="App screen opens on">
                    <Segmented<DrawerStyle>
                      options={['groups', 'all']}
                      value={settings.drawerStyle}
                      onChange={(drawerStyle) => update({ drawerStyle })}
                      label={(v) => DRAWER_LABEL[v]}
                    />
                  </PickerRow>
                </Section>
              )}
              {shown === 'widgets' && (
                <Section
                  title="Widgets page"
                  footer="Soft dark keeps the text readable on any wallpaper; Light is the same in milky glass with dark text; Clear is nearly see-through. To resize, move, add or remove widgets, touch and hold the widgets page. Music that is playing keeps its own look."
                >
                  <PickerRow icon="contrast" color="#FF6B35" title="Widget look">
                    <Segmented<WidgetLook>
                      options={['soft', 'light', 'clear']}
                      value={widgetLook}
                      onChange={setWidgetLook}
                      label={(v) => WIDGET_LOOKS[v]}
                    />
                  </PickerRow>
                  <Divider />
                  <PickerRow icon="resize" color="#5E5CE6" title="Place the widgets">
                    <Segmented<WidgetsAlign>
                      options={['top', 'middle', 'bottom']}
                      value={widgetsAlign}
                      onChange={setWidgetsAlign}
                      label={(v) => ALIGN_LABEL[v]}
                    />
                  </PickerRow>
                  <Divider />
                  <Row
                    icon="swap-vertical"
                    color="#30B0C7"
                    title="Auto height"
                    subtitle="Each widget only as tall as its content"
                    right={<IosSwitch value={autoHeight} onChange={setAutoHeight} label="Auto height" />}
                  />
                </Section>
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
              {shown === 'lock' && (
                <>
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
                    ? 'Turn on “Swipe from the very top” in Control & notification centre first'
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
                </>
              )}
              {shown === 'status' && (
                <>
          <Section
            title="Status row"
            footer="Android keeps its own status bar and cannot be restyled. Here it steps aside and this row shows the clock, the signal of each SIM that is on, Wi-Fi, Bluetooth and the battery, plus the call pill during a call. It shows only what fits, most important first. Network speed and app notification icons are not shown while it is on. “Also in every app” covers Android’s bar in other apps with the same row (it steps aside on the home screen, the lock screen and when the phone is sideways)."
          >
            <Row
              icon="battery-full"
              color="#30D158"
              title="Status row"
              subtitle="In the notification and control centres"
              right={
                <IosSwitch
                  value={settings.panelStatusBar}
                  onChange={(panelStatusBar) => update({ panelStatusBar })}
                  label="Status row"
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
                    ? 'Turn on “Swipe from the very top” in Control & notification centre first'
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
            <PickerRow icon="contrast" color="#8E8E93" title="Text colour on the home screen">
              <Segmented<'auto' | 'light' | 'dark'>
                options={['auto', 'light', 'dark']}
                value={settings.statusInk}
                onChange={(statusInk) => update({ statusInk })}
                label={(v) => (v === 'auto' ? 'Follow wallpaper' : v === 'light' ? 'White' : 'Dark')}
              />
            </PickerRow>
            <Divider />
            <PickerRow icon="battery-full" color="#30D158" title="Battery percentage">
              <Segmented<'inside' | 'outside' | 'off'>
                options={['inside', 'outside', 'off']}
                value={settings.batteryPercent}
                onChange={(batteryPercent) => update({ batteryPercent })}
                label={(v) => (v === 'inside' ? 'In the battery' : v === 'outside' ? 'Next to it' : 'Hidden')}
              />
            </PickerRow>
            <Divider />
            <PhoneAccessRow />
            <Divider />
            <WifiNameRow />
            <Divider />
            <DeviceOwnerRow />
          </Section>
          <LiveAlertsSection />
                </>
              )}
              {shown === 'panels' && (
                <>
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
              {LauncherKit?.supportsCustomBanner?.() && (
                <>
                  <Divider />
                  <Row
                    icon="notifications"
                    color="#FF375F"
                    title="Frosted notification banner"
                    subtitle="Replaces Android’s banner. Also turn off “Floating notifications” in Android’s notification settings"
                    right={<IosSwitch value={settings.customBanner} onChange={(customBanner) => update({ customBanner })} label="Frosted notification banner" />}
                  />
                </>
              )}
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
              <Divider />
              <Row
                icon="battery-full"
                color="#30D158"
                title="Status row"
                subtitle="Where it shows, text colour, battery percentage"
                onPress={() => go('status')}
                chevron
              />
              {canLockScreen() && (
                <>
                  <Divider />
                  <Row
                    icon="hand-left"
                    color="#FF375F"
                    title="Gestures"
                    subtitle="Double-tap to lock · wake"
                    onPress={() => go('gestures')}
                    chevron
                  />
                </>
              )}
            </Section>
          )}
                </>
              )}
              {shown === 'gestures' && <GesturesSection edge={edge} />}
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
              {shown === 'running' && (
                <>
                  <ReliabilitySection part="running" />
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
              {IS_COLOROS && (
                <>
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
                </>
              )}
            </Section>
          )}
                </>
              )}
              {shown === 'help' && <ReliabilitySection part="help" />}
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
