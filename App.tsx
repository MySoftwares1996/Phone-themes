import { BlurTargetView } from 'expo-blur';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Animated, AppState, BackHandler, Easing, PermissionsAndroid, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { LauncherKit } from './modules/launcher-kit';
import { dockShortcuts, homeShortcuts } from './src/apps';
import { AppDrawer } from './src/components/AppDrawer';
import { SearchPill } from './src/components/SearchPill';
import { AppGrid } from './src/components/AppGrid';
import { PixelQuickSettings } from './src/pixel/PixelQuickSettings';
import { Clock } from './src/components/Clock';
import { Dock } from './src/components/Dock';
import { HomePages } from './src/components/HomePages';
import { LiveWallpaper } from './src/components/LiveWallpaper';
import { onAppLaunch } from './src/launchEvents';
import { SettingsSheet } from './src/components/SettingsSheet';
import { ChargeOnPlugIn } from './src/components/ChargeAnimation';
import { LockEditor } from './src/lockscreen/LockEditor';
import { NotificationCenter } from './src/components/NotificationCenter';
import { RecentApps } from './src/components/RecentApps';
import { OverlayPermissionCard, SetupCard, TopEdgeCard } from './src/components/SetupCard';
import { useMotion } from './src/hooks/useMotion';
import { useHomeSheets } from './src/hooks/useHomeSheets';
import { useInstalledApps } from './src/hooks/useInstalledApps';
import { useIconPreload } from './src/components/InstalledAppIcon';
import { useEdgeTrigger } from './src/hooks/useEdgeTrigger';
import { useLauncherSetup } from './src/hooks/useLauncherSetup';
import { useOtaUpdates } from './src/hooks/useOtaUpdates';
import { WidgetsPage } from './src/widgets/WidgetsPage';
import { PanelStatusBar } from './src/components/PanelStatusBar';
import { HomeMenu, openHomeMenu } from './src/components/HomeMenu';
import { runBackLayer, runSheetLayer } from './src/backStack';
import { useDoubleTapLock } from './src/doubleTapLock';
import { AppMenuProvider } from './src/components/AppMenu';
import { BadgeProvider } from './src/hooks/useBadges';
import { LauncherSettingsProvider, useLauncherSettings } from './src/settings/LauncherSettings';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { themeFor } from './src/theme/themes';
import { useLightScheme } from './src/pixel/scheme';
import { resolveWallpapers } from './src/theme/wallpapers';
import { useWallpaperTone } from './src/theme/wallpaperTone';
import { noted } from './src/support/errorLog';

function HomeScreen() {
  const theme = useTheme();
  const lightScheme = useLightScheme();
  const { settings, update } = useLauncherSettings();
  const wallpapers = useMemo(
    () => resolveWallpapers(settings),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings.homeWallpaper, settings.lockWallpaper, settings.homePhoto, settings.lockPhoto],
  );
  const { tone } = useWallpaperTone(settings.statusInk, wallpapers.homePhoto, wallpapers.home);
  const { status, requestDefault, applyTheme } = useLauncherSetup(wallpapers);
  const { apps, defaults, available } = useInstalledApps();
  useIconPreload(apps);
  const updates = useOtaUpdates();
  const edge = useEdgeTrigger();
  // The status row over other apps is drawn by the app's native side; tell it whether it should show.
  useEffect(() => {
    LauncherKit?.setStatusStrip?.(settings.statusEverywhere);
  }, [settings.statusEverywhere]);
  // Double-tap the home screen or the status bar to lock; the status bar part is read by the native service.
  const lockTap = useDoubleTapLock();
  useEffect(() => {
    LauncherKit?.setDoubleTapStatus?.(settings.doubleTapStatus);
  }, [settings.doubleTapStatus]);
  // As the phone app, incoming calls come as a notification: without notification access Android drops it
  // silently and a call shows nowhere. Ask once from home too, not only when the Phone app is opened.
  useEffect(() => {
    if (Platform.OS !== 'android' || !LauncherKit?.isDefaultDialer?.()) return;
    const P = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
    if (!P) return;
    PermissionsAndroid.check(P)
      .then((ok) => (ok ? undefined : PermissionsAndroid.request(P)))
      .catch(noted('App'));
  }, []);
  const [settingsOpen, setSettingsOpen] = useState(false);
  /** Bumped when the Home button/bar is pressed: back to the first home page. */
  const [homeSignal, setHomeSignal] = useState(0);
  /** The home screen, blurred behind the control centre and app drawer. */
  const homeRef = useRef<ComponentRef<typeof View>>(null);
  /** 0 at rest, 1 while an app is opening: the home screen zooms and fades away. */
  const launch = useRef(new Animated.Value(0)).current;
  const giveUp = useRef<ReturnType<typeof setTimeout>>(undefined);
  const { animations, live } = useMotion();
  useEffect(() => {
    const settle = () =>
      Animated.spring(launch, { toValue: 0, useNativeDriver: true, stiffness: 260, damping: 30, mass: 1 }).start();
    const off = onAppLaunch(() => {
      if (!animations) return;
      Animated.timing(launch, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      // If the app never took the screen (failed to open), come back by itself.
      clearTimeout(giveUp.current);
      giveUp.current = setTimeout(() => {
        if (AppState.currentState === 'active') settle();
      }, 1500);
    });
    // Coming back from an app: the home screen springs back from its zoom.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') settle();
    });
    return () => {
      off();
      clearTimeout(giveUp.current);
      sub.remove();
    };
  }, [animations, launch]);

  const markSwipeHintSeen = useCallback(() => update({ swipeHintSeen: true }), [update]);
  // The hint teaches once: gone after the first swipe up, or after a while on the home screen (a person who has
  // not swiped up by then has read it).
  useEffect(() => {
    if (settings.swipeHintSeen) return;
    const id = setTimeout(markSwipeHintSeen, 20000);
    return () => clearTimeout(id);
  }, [settings.swipeHintSeen, markSwipeHintSeen]);
  const { homeHandlers, drawer, controls, notifications } = useHomeSheets({
    onDrawerOpened: settings.swipeHintSeen ? undefined : markSwipeHintSeen,
  });
  const { controller: drawerController, hide: hideDrawer } = drawer;
  const { controller: controlsController, hide: hideControls, show: showControls } = controls;
  const { controller: notificationsController, hide: hideNotifications, show: showNotifications } = notifications;
  // Swiping past the last home page opens the app drawer.
  const { openDrawer } = drawer;
  const openDrawerFromPages = useCallback(() => openDrawer(false), [openDrawer]);

  // Home pressed (button or gesture bar): close everything, show the first home page.
  useEffect(() => {
    const sub = LauncherKit?.addListener('onHomePress', () => {
      setSettingsOpen(false);
      Animated.spring(launch, { toValue: 0, useNativeDriver: true, stiffness: 260, damping: 30, mass: 1 }).start();
      hideControls();
      hideNotifications();
      hideDrawer();
      setHomeSignal((n) => n + 1);
    });
    return () => sub?.remove();
  }, [hideControls, hideNotifications, hideDrawer, launch]);

  // A launcher is the home screen: Back closes the top layer (Settings, a panel, the app screen, widget edit mode,
  // a home page that isn't the main one), but never the launcher.
  // Android gives Back to the handler added last, and other screens of the app share this JavaScript runtime. So
  // the handler is added again whenever a sheet opens or this screen comes back to the front: it is then on top.
  const [backEpoch, setBackEpoch] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setBackEpoch((n) => n + 1));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (settingsOpen) {
        // A Settings page steps back to the list first; the list closes Settings.
        if (!runSheetLayer('settings')) setSettingsOpen(false);
      }
      else if (controlsController.isOpen) hideControls();
      else if (notificationsController.isOpen) hideNotifications();
      else if (drawerController.isOpen) {
        // Search in the app screen steps back to the app screen first.
        if (!runSheetLayer('drawer')) hideDrawer();
      }
      else runBackLayer();
      return true;
    });
    return () => sub.remove();
  }, [
    settingsOpen,
    drawer.open,
    controls.open,
    notifications.open,
    backEpoch,
    drawerController,
    hideDrawer,
    controlsController,
    hideControls,
    notificationsController,
    hideNotifications,
  ]);

  // Apps already in the dock are not repeated on the home pages. The dock's
  // Phone is this launcher's own, so another phone app stays on the pages.
  const { phone: _phone, ...dockDefaults } = defaults;
  const dockPackages = new Set(Object.values(LauncherKit ? dockDefaults : defaults).filter(Boolean));
  const pageApps = apps.filter((a) => !dockPackages.has(a.packageName));
  const isStandard = settings.layout === 'standard';

  return (
    // Swipe up anywhere on the home screen: All apps. Swipe down: control centre.
    // The gesture lives on the outermost view, outside the blur target, so the
    // blur layer can't get between it and the touches.
    <View style={styles.fill} {...(settingsOpen ? undefined : homeHandlers)}>
      {/* Over Pixel's light panels and sheets, dark status icons; over the wallpaper, the theme's. */}
      <StatusBar style={lightScheme && (controls.open || notifications.open || drawer.open || settingsOpen) ? 'dark' : tone === 'dark' ? 'dark' : 'light'} />
      <BlurTargetView ref={homeRef} style={styles.fill}>
        <View style={styles.fill}>
          <LiveWallpaper
            colors={wallpapers.home}
            photo={wallpapers.homePhoto}
            accent={theme.colors.accent}
            live={live}
            paused={drawer.open || controls.open || notifications.open || settingsOpen}
          />
          <Animated.View
            style={[
              styles.fill,
              {
                opacity: launch.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
                transform: [{ scale: launch.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] }) }],
              },
            ]}
          >
            {/* Touch and hold empty wallpaper for the home screen menu (settings). */}
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={lockTap}
              onLongPress={(e) => openHomeMenu(e)}
              delayLongPress={450}
              accessibilityLabel="Home screen"
            />
            <SafeAreaView style={styles.fill} pointerEvents="box-none">
              {!settings.homeCardDismissed && (
                <SetupCard
                  status={status}
                  onSetDefault={requestDefault}
                  onRetry={applyTheme}
                  onDeny={() => update({ homeCardDismissed: true })}
                />
              )}
              {status === 'ready' && edge.supported && edge.enabled && !edge.permitted && !settings.overlayCardDismissed && (
                <OverlayPermissionCard
                  onAllow={edge.requestPermission}
                  onDismiss={() => update({ overlayCardDismissed: true })}
                />
              )}
              {status === 'ready' &&
                edge.supported &&
                !edge.topEdge &&
                !settings.topEdgeCardDismissed &&
                // One question at a time: this one waits for the overlay prompt above.
                !(edge.enabled && !edge.permitted && !settings.overlayCardDismissed) && (
                <TopEdgeCard
                  enabledButStopped={edge.topEdgeEnabled}
                  onAllowRestricted={edge.openAppSettings}
                  onOpenAccessibility={edge.openAccessibilitySettings}
                  onDismiss={() => update({ topEdgeCardDismissed: true })}
                />
              )}
              {settings.clockMode !== 'off' && (
                <View pointerEvents="none">
                  <Clock />
                </View>
              )}

              {isStandard ? (
                available ? (
                  <HomePages apps={pageApps} allApps={apps} homeSignal={homeSignal} onOpenDrawer={openDrawerFromPages} />
                ) : (
                  <View style={styles.fill} pointerEvents="box-none">
                    <View style={styles.fill} pointerEvents="none" />
                    <AppGrid shortcuts={homeShortcuts} />
                  </View>
                )
              ) : (
                <View style={styles.fill}>
                  <WidgetsPage apps={apps} active={!drawer.open && !controls.open && !notifications.open} />
                </View>
              )}

              {!settings.swipeHintSeen && (
                <Text pointerEvents="none" style={[styles.swipeHint, { color: theme.colors.textMuted }]}>
                  Swipe up for apps · Swipe down: left for notifications, right for controls
                </Text>
              )}
              {/* The dock, then the search bar along the bottom. */}
              <Dock shortcuts={dockShortcuts} defaults={defaults} apps={apps} />
              <SearchPill onPress={() => drawer.openDrawer(true)} />
            </SafeAreaView>
          </Animated.View>
        </View>
      </BlurTargetView>

      <AppDrawer
        open={drawer.open}
        controller={drawerController}
        blurTarget={homeRef}
        focusSearch={drawer.focusSearch}
        apps={apps}
        available={available}
        onClose={drawer.hide}
      />
      <NotificationCenter
        controller={notificationsController}
        open={notifications.open}
        onClose={hideNotifications}
        onSwitch={() => {
          // Hand over in one frame: the backdrop stays put, this panel's content goes and the other's settles in.
          controlsController.holdBackdrop();
          notificationsController.snapClosed();
          showControls();
        }}
        blurTarget={homeRef}
      />
      <PixelQuickSettings
        controller={controlsController}
        open={controls.open}
        onClose={hideControls}
        onSwitch={() => {
          notificationsController.holdBackdrop();
          controlsController.snapClosed();
          showNotifications();
        }}
        blurTarget={homeRef}
      />
      <HomeMenu onOpenSettings={() => setSettingsOpen(true)} />
      <RecentApps apps={apps} />
      <SettingsSheet
        visible={settingsOpen}
        updates={updates}
        edge={edge}
        apps={apps}
        blurTarget={homeRef}
        onClose={() => setSettingsOpen(false)}
      />
      {/* Customize the lock screen (from Settings, or touch and hold on the lock screen). */}
      <LockEditor />
      {/* The charging animation when the charger goes in. */}
      <ChargeOnPlugIn enabled={settings.chargeAnimation} />
      {/* The same iOS-style status row on the home screen and in settings (the panels draw their own while open). */}
      <PanelStatusBar
        show={settings.homeStatusBar && !controls.open && !notifications.open}
        surface={lightScheme && (drawer.open || settingsOpen)}
        tone={drawer.open || settingsOpen ? undefined : tone}
      />
    </View>
  );
}

/** The chosen theme (colors, icon shape, clock) for everything below it. */
function Themed() {
  const { settings } = useLauncherSettings();
  return (
    <ThemeProvider theme={themeFor(settings.themeId)}>
      <BadgeProvider>
        <AppMenuProvider>
          <HomeScreen />
        </AppMenuProvider>
      </BadgeProvider>
    </ThemeProvider>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <LauncherSettingsProvider>
        <Themed />
      </LauncherSettingsProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pressed: { opacity: 0.7 },
  swipeHint: { textAlign: 'center', fontSize: 12, marginBottom: 8 },
});
