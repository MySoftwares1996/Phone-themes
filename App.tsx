import { BlurTargetView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { BackHandler, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { dockShortcuts, homeShortcuts } from './src/apps';
import { AppDrawer } from './src/components/AppDrawer';
import { AppGrid } from './src/components/AppGrid';
import { ControlCenter } from './src/components/ControlCenter';
import { Clock } from './src/components/Clock';
import { Dock } from './src/components/Dock';
import { HomePages } from './src/components/HomePages';
import { SearchBar } from './src/components/SearchBar';
import { SettingsSheet } from './src/components/SettingsSheet';
import { OverlayPermissionCard, SetupCard } from './src/components/SetupCard';
import { useHomeSheets } from './src/hooks/useHomeSheets';
import { useInstalledApps } from './src/hooks/useInstalledApps';
import { useEdgeTrigger } from './src/hooks/useEdgeTrigger';
import { useLauncherSetup } from './src/hooks/useLauncherSetup';
import { useOtaUpdates } from './src/hooks/useOtaUpdates';
import { LauncherSettingsProvider, useLauncherSettings } from './src/settings/LauncherSettings';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { defaultTheme } from './src/theme/themes';

function HomeScreen() {
  const theme = useTheme();
  const { settings, update } = useLauncherSettings();
  const { status, requestDefault, applyTheme } = useLauncherSetup(theme);
  const { apps, defaults, available } = useInstalledApps();
  const updates = useOtaUpdates();
  const edge = useEdgeTrigger();
  const [overlayCardDismissed, setOverlayCardDismissed] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  /** The home screen, blurred behind the control centre and app drawer. */
  const homeRef = useRef<ComponentRef<typeof View>>(null);
  const markSwipeHintSeen = useCallback(() => update({ swipeHintSeen: true }), [update]);
  const { homeHandlers, drawer, controls } = useHomeSheets({
    onDrawerOpened: settings.swipeHintSeen ? undefined : markSwipeHintSeen,
  });
  const { controller: drawerController, hide: hideDrawer } = drawer;
  const { controller: controlsController, hide: hideControls } = controls;

  // A launcher is the home screen: Back closes an open sheet, but never the launcher.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (controlsController.isOpen) hideControls();
      else if (drawerController.isOpen) hideDrawer();
      return true;
    });
    return () => sub.remove();
  }, [drawerController, hideDrawer, controlsController, hideControls]);

  // Apps already in the dock are not repeated on the home pages.
  const dockPackages = new Set(Object.values(defaults).filter(Boolean));
  const pageApps = apps.filter((a) => !dockPackages.has(a.packageName));
  const isStandard = settings.layout === 'standard';

  return (
    // Swipe up anywhere on the home screen: All apps. Swipe down: control centre.
    // The gesture lives on the outermost view, outside the blur target, so the
    // blur layer can't get between it and the touches.
    <View style={styles.fill} {...homeHandlers}>
      <StatusBar style={theme.statusBar} />
      <BlurTargetView ref={homeRef} style={styles.fill}>
        <LinearGradient colors={theme.wallpaper} style={styles.fill}>
          <View style={styles.fill}>
            {/* Long-press on empty wallpaper opens the home screen settings. */}
            <Pressable
              style={StyleSheet.absoluteFill}
              onLongPress={() => setSettingsOpen(true)}
              delayLongPress={450}
              accessibilityLabel="Home screen"
            />
            <SafeAreaView style={styles.fill} pointerEvents="box-none">
              <View style={styles.topBar} pointerEvents="box-none">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Home screen settings"
                  onPress={() => setSettingsOpen(true)}
                  hitSlop={12}
                >
                  <Text style={[styles.menu, { color: theme.colors.text }]}>⋮</Text>
                </Pressable>
              </View>
              <SetupCard status={status} onSetDefault={requestDefault} onRetry={applyTheme} />
              {status === 'ready' && edge.supported && edge.enabled && !edge.permitted && !overlayCardDismissed && (
                <OverlayPermissionCard onAllow={edge.requestPermission} onDismiss={() => setOverlayCardDismissed(true)} />
              )}
              <View pointerEvents="none">
                <Clock compact={isStandard} />
              </View>

              {isStandard ? (
                available ? (
                  <HomePages apps={pageApps} />
                ) : (
                  <View style={styles.fill} pointerEvents="box-none">
                    <View style={styles.fill} pointerEvents="none" />
                    <AppGrid shortcuts={homeShortcuts} />
                  </View>
                )
              ) : (
                <View style={styles.fill} pointerEvents="none" />
              )}

              {!settings.swipeHintSeen && (
                <Text pointerEvents="none" style={[styles.swipeHint, { color: theme.colors.textMuted }]}>
                  ︿ Swipe up for apps  ·  Swipe down for controls ﹀
                </Text>
              )}
              <SearchBar onPress={() => drawer.openDrawer(true)} />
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
      <ControlCenter controller={controlsController} open={controls.open} onClose={hideControls} blurTarget={homeRef} />
      <SettingsSheet visible={settingsOpen} updates={updates} edge={edge} onClose={() => setSettingsOpen(false)} />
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
  topBar: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 20, paddingTop: 4 },
  menu: { fontSize: 24, fontWeight: '700' },
  swipeHint: { textAlign: 'center', fontSize: 12, marginBottom: 8 },
});
