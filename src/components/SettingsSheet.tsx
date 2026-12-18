import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type ComponentRef, type RefObject } from 'react';
import {
  Animated,
  AppState,
  BackHandler,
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
import { openLockEditor } from '../lockscreen/LockEditor';
import { usePowerSave } from '../hooks/powerSave';
import type { useOtaUpdates } from '../hooks/useOtaUpdates';
import {
  COLUMN_OPTIONS,
  MAIN_PAGE_OPTIONS,
  ROW_OPTIONS,
  useLauncherSettings,
  type ClockMode,
  type Design,
  type ClockStyle,
  type DrawerStyle,
  type HomeLayout,
  type IconSize,
  type IconSpacing,
} from '../settings/LauncherSettings';
import { md, ink } from '../pixel/md';
import { useLightScheme, type SchemeChoice } from '../pixel/scheme';
import { getTheme } from '../theme/themes';
import { getWallpaper, resolveWallpapers } from '../theme/wallpapers';
import { setLiveSettings } from '../liveAlerts/liveAlerts';
import { Glass } from './Glass';
import { buildFeatureChecks, buildSetupChecks, healthSummary } from '../settings/health';
import { RESTRICTED_SETTINGS } from './SetupCard';
import {
  BLUE,
  GREEN,
  ICON_STYLE_TEXT,
  cap,
  Segmented,
  IosSwitch,
  LOOKS,
  Section,
  Divider,
  Row,
  PickerRow,
  styles,
} from './settings/ui';
import {
  UnlockToRow,
  LiveAlertsSection,
  ReliabilitySection,
  PhoneAccessRow,
  ThemeSection,
  WallpaperSection,
  Preview,
  UpdatesSection,
  batteryScreen,
  HealthSection,
} from './settings/sections';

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

const LAYOUT_TEXT: Record<HomeLayout, { label: string; hint: string }> = {
  standard: { label: 'Standard', hint: 'Your apps on swipeable home pages, with widgets to the left.' },
  drawer: { label: 'Drawer', hint: 'Widgets and your dock on a clean home screen. Swipe up for all apps.' },
};

const DESIGNS: Design[] = ['pixel', 'ios'];

/** Pixel's colours: with the phone's dark theme (Auto), or always light or dark. */
const SCHEMES: SchemeChoice[] = ['auto', 'light', 'dark'];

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
