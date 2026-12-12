import { BlurTargetView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { BackHandler, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { LauncherKit } from './modules/launcher-kit';
import { dockShortcuts, homeShortcuts } from './src/apps';
import { AppDrawer } from './src/components/AppDrawer';
import { AppGrid } from './src/components/AppGrid';
import { ControlCenter } from './src/components/ControlCenter';
import { Clock } from './src/components/Clock';
import { Dock } from './src/components/Dock';
import { HomePages } from './src/components/HomePages';
import { SettingsSheet } from './src/components/SettingsSheet';
import { NotificationCenter } from './src/components/NotificationCenter';
import { OverlayPermissionCard, SetupCard, TopEdgeCard } from './src/components/SetupCard';
import { useHomeSheets } from './src/hooks/useHomeSheets';
import { useInstalledApps } from './src/hooks/useInstalledApps';
import { useEdgeTrigger } from './src/hooks/useEdgeTrigger';
import { useLauncherSetup } from './src/hooks/useLauncherSetup';
import { useOtaUpdates } from './src/hooks/useOtaUpdates';
import { WidgetsPage } from './src/widgets/WidgetsPage';
import { HomeMenu, openHomeMenu } from './src/components/HomeMenu';
import { LauncherSettingsProvider, useLauncherSettings } from './src/settings/LauncherSettings';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { defaultTheme } from './src/theme/themes';
import { resolveWallpapers } from './src/theme/wallpapers';

function HomeScreen() {
  const theme = useTheme();
  const { settings, update } = useLauncherSettings();
  const wallpapers = useMemo(
    () => resolveWallpapers(settings),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings.homeWallpaper, settings.lockWallpaper, settings.homePhoto, settings.lockPhoto],
  );
  const { status, requestDefault, applyTheme } = useLauncherSetup(wallpapers);
  const { apps, defaults, available } = useInstalledApps();
  const updates = useOtaUpdates();
  const edge = useEdgeTrigger();
  const [overlayCardDismissed, setOverlayCardDismissed] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  /** Bumped when the Home button/bar is pressed: back to the first home page. */
  const [homeSignal, setHomeSignal] = useState(0);
  /** The home screen, blurred behind the control centre and app drawer. */
  const homeRef = useRef<ComponentRef<typeof View>>(null);
  const markSwipeHintSeen = useCallback(() => update({ swipeHintSeen: true }), [update]);
  const { homeHandlers, drawer, controls, notifications } = useHomeSheets({
    onDrawerOpened: settings.swipeHintSeen ? undefined : markSwipeHintSeen,
  });
  const { controller: drawerController, hide: hideDrawer } = drawer;
  const { controller: controlsController, hide: hideControls, show: showControls } = controls;
  const { controller: notificationsController, hide: hideNotifications, show: showNotifications } = notifications;

  // Home pressed (button or gesture bar): close everything, show the first home page.
  useEffect(() => {
    const sub = LauncherKit?.addListener('onHomePress', () => {
      setSettingsOpen(false);
      hideControls();
      hideNotifications();
      hideDrawer();
      setHomeSignal((n) => n + 1);
    });
    return () => sub?.remove();
  }, [hideControls, hideNotifications, hideDrawer]);

  // A launcher is the home screen: Back closes an open sheet, but never the launcher.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (settingsOpen) setSettingsOpen(false);
      else if (controlsController.isOpen) hideControls();
      else if (notificationsController.isOpen) hideNotifications();
      else if (drawerController.isOpen) hideDrawer();
      return true;
    });
    return () => sub.remove();
  }, [
    settingsOpen,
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
      <StatusBar style={theme.statusBar} />
      <BlurTargetView ref={homeRef} style={styles.fill}>
        <LinearGradient colors={wallpapers.home} style={styles.fill}>
          {wallpapers.homePhoto ? (
            <Image source={{ uri: wallpapers.homePhoto }} resizeMode="cover" style={StyleSheet.absoluteFill} />
          ) : null}
          <View style={styles.fill}>
            {/* Touch and hold empty wallpaper for the home screen menu (settings). */}
            <Pressable
              style={StyleSheet.absoluteFill}
              onLongPress={(e) => openHomeMenu(e)}
              delayLongPress={450}
              accessibilityLabel="Home screen"
            />
            <SafeAreaView style={styles.fill} pointerEvents="box-none">
              <SetupCard status={status} onSetDefault={requestDefault} onRetry={applyTheme} />
              {status === 'ready' && edge.supported && edge.enabled && !edge.permitted && !overlayCardDismissed && (
                <OverlayPermissionCard
                  onAllow={edge.requestPermission}
                  onDismiss={() => setOverlayCardDismissed(true)}
                />
              )}
              {status === 'ready' && edge.supported && !edge.topEdge && !settings.topEdgeCardDismissed && (
                <TopEdgeCard
                  enabledButStopped={edge.topEdgeEnabled}
                  onAllowRestricted={edge.openAppSettings}
                  onOpenAccessibility={edge.openAccessibilitySettings}
                  onDismiss={() => update({ topEdgeCardDismissed: true })}
                />
              )}
              <View pointerEvents="none">
                <Clock compact />
              </View>

              {isStandard ? (
                available ? (
                  <HomePages apps={pageApps} allApps={apps} homeSignal={homeSignal} />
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
              <Dock shortcuts={dockShortcuts} defaults={defaults} apps={apps} />
            </SafeAreaView>
          </View>
        </LinearGradient>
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
          hideNotifications();
          showControls();
        }}
        blurTarget={homeRef}
      />
      <ControlCenter
        controller={controlsController}
        open={controls.open}
        onClose={hideControls}
        onSwitch={() => {
          hideControls();
          showNotifications();
        }}
        blurTarget={homeRef}
      />
      <HomeMenu onOpenSettings={() => setSettingsOpen(true)} />
      <SettingsSheet
        visible={settingsOpen}
        updates={updates}
        edge={edge}
        apps={apps}
        blurTarget={homeRef}
        onClose={() => setSettingsOpen(false)}
      />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider theme={defaultTheme}>
        <LauncherSettingsProvider>
          <HomeScreen />
        </LauncherSettingsProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pressed: { opacity: 0.7 },
  swipeHint: { textAlign: 'center', fontSize: 12, marginBottom: 8 },
});
