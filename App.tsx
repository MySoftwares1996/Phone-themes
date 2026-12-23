import { BlurTargetView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { AppState, BackHandler, PermissionsAndroid, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { LauncherKit } from './modules/launcher-kit';
import { dockShortcuts } from './src/apps';
import { AppDrawer } from './src/components/AppDrawer';
import { Dock } from './src/components/Dock';
import { HelpSheet } from './src/components/HelpSheet';
import { PhoneAppCard, SetupCard } from './src/components/SetupCard';
import { useHomeSheets } from './src/hooks/useHomeSheets';
import { useInstalledApps } from './src/hooks/useInstalledApps';
import { useIconPreload } from './src/components/InstalledAppIcon';
import { useLauncherSetup } from './src/hooks/useLauncherSetup';
import { useOtaUpdates } from './src/hooks/useOtaUpdates';
import { WidgetsPage } from './src/widgets/WidgetsPage';
import { HomeMenu, openHomeMenu } from './src/components/HomeMenu';
import { runBackLayer, runSheetLayer } from './src/backStack';
import { AppMenuProvider } from './src/components/AppMenu';
import { LauncherSettingsProvider, useLauncherSettings } from './src/settings/LauncherSettings';
import { useTheme } from './src/theme/ThemeContext';
import { HOME_BACKGROUND } from './src/theme/themes';
import { useLightScheme } from './src/pixel/scheme';
import { noted } from './src/support/errorLog';

function HomeScreen() {
  const theme = useTheme();
  const lightScheme = useLightScheme();
  const { settings, update } = useLauncherSettings();
  const { status, requestDefault } = useLauncherSetup();
  const { apps, defaults, available } = useInstalledApps();
  useIconPreload(apps);
  const updates = useOtaUpdates();
  const [helpOpen, setHelpOpen] = useState(false);
  /** The home screen, blurred behind the app drawer. */
  const homeRef = useRef<ComponentRef<typeof View>>(null);

  const markSwipeHintSeen = useCallback(() => update({ swipeHintSeen: true }), [update]);
  // The hint teaches once: gone after the first swipe up, or after a while on the home screen (a person who has
  // not swiped up by then has read it).
  useEffect(() => {
    if (settings.swipeHintSeen) return;
    const id = setTimeout(markSwipeHintSeen, 20000);
    return () => clearTimeout(id);
  }, [settings.swipeHintSeen, markSwipeHintSeen]);
  const { homeHandlers, drawer } = useHomeSheets({
    onDrawerOpened: settings.swipeHintSeen ? undefined : markSwipeHintSeen,
  });
  const { controller: drawerController, hide: hideDrawer } = drawer;

  // Home pressed (button or gesture bar): close everything.
  useEffect(() => {
    const sub = LauncherKit?.addListener('onHomePress', () => {
      setHelpOpen(false);
      hideDrawer();
    });
    return () => sub?.remove();
  }, [hideDrawer]);

  // A launcher is the home screen: Back closes the top layer (Updates & help, the app screen, widget edit mode),
  // but never the launcher.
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
      if (helpOpen) setHelpOpen(false);
      else if (drawerController.isOpen) {
        // Search in the app screen steps back to the app screen first.
        if (!runSheetLayer('drawer')) hideDrawer();
      }
      else runBackLayer();
      return true;
    });
    return () => sub.remove();
  }, [
    helpOpen,
    drawer.open,
    backEpoch,
    drawerController,
    hideDrawer,
  ]);

  return (
    // Swipe up anywhere on the home screen: All apps. Swipe down: Android's own panel.
    // The gesture lives on the outermost view, outside the blur target, so the
    // blur layer can't get between it and the touches.
    <View style={styles.fill} {...(helpOpen ? undefined : homeHandlers)}>
      {/* Over the light sheets, dark status icons; over the dark background, white ones. */}
      <StatusBar style={lightScheme && (drawer.open || helpOpen) ? 'dark' : 'light'} />
      <BlurTargetView ref={homeRef} style={styles.fill}>
        <LinearGradient colors={HOME_BACKGROUND} style={StyleSheet.absoluteFill} />
        {/* Touch and hold an empty place for the home screen menu. */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onLongPress={(e) => openHomeMenu(e)}
          delayLongPress={450}
          accessibilityLabel="Home screen"
        />
        <SafeAreaView style={styles.fill} pointerEvents="box-none">
          <PhoneAppCard />
          {!settings.homeCardDismissed && (
            <SetupCard status={status} onSetDefault={requestDefault} onDeny={() => update({ homeCardDismissed: true })} />
          )}
          <View style={styles.fill}>
            <WidgetsPage apps={apps} active={!drawer.open} />
          </View>
          {!settings.swipeHintSeen && (
            <Text pointerEvents="none" style={[styles.swipeHint, { color: theme.colors.textMuted }]}>
              Swipe up for apps · Swipe down for notifications
            </Text>
          )}
          {/* One bar along the bottom: the dock, with search as its last button. */}
          <Dock shortcuts={dockShortcuts} defaults={defaults} apps={apps} onSearch={() => drawer.openDrawer(true)} />
        </SafeAreaView>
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
      <HomeMenu onOpenHelp={() => setHelpOpen(true)} />
      <HelpSheet visible={helpOpen} updates={updates} onClose={() => setHelpOpen(false)} />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <LauncherSettingsProvider>
        <AppMenuProvider>
          <HomeScreen />
        </AppMenuProvider>
      </LauncherSettingsProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  swipeHint: { textAlign: 'center', fontSize: 12, marginBottom: 8 },
});
