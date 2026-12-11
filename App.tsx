import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { BackHandler, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { dockShortcuts, homeShortcuts } from './src/apps';
import { AppDrawer } from './src/components/AppDrawer';
import { AppGrid } from './src/components/AppGrid';
import { Clock } from './src/components/Clock';
import { Dock } from './src/components/Dock';
import { HomePages } from './src/components/HomePages';
import { SearchBar } from './src/components/SearchBar';
import { SettingsSheet } from './src/components/SettingsSheet';
import { SetupCard } from './src/components/SetupCard';
import { UpdateBanner } from './src/components/UpdateBanner';
import { useInstalledApps } from './src/hooks/useInstalledApps';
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
  const [drawer, setDrawer] = useState<{ open: boolean; search: boolean }>({ open: false, search: false });
  const [settingsOpen, setSettingsOpen] = useState(false);

  // A launcher is the home screen: the back button should never close it.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  // Swipe up anywhere on the home screen opens All apps (with search).
  const swipeUp = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dy < -12 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5,
        onPanResponderRelease: (_, g) => {
          if (g.dy < -60 || g.vy < -0.5) {
            setDrawer({ open: true, search: false });
            update({ swipeHintSeen: true });
          }
        },
      }),
    [update],
  );

  // Apps already in the dock are not repeated on the home pages.
  const dockPackages = new Set(Object.values(defaults).filter(Boolean));
  const pageApps = apps.filter((a) => !dockPackages.has(a.packageName));
  const isStandard = settings.layout === 'standard';

  return (
    <LinearGradient colors={theme.wallpaper} style={styles.fill}>
      <StatusBar style={theme.statusBar} />
      <SafeAreaView style={styles.fill}>
        {/* Long-press anywhere on the wallpaper opens the home screen settings. */}
        <Pressable
          style={styles.fill}
          onLongPress={() => setSettingsOpen(true)}
          delayLongPress={450}
          {...swipeUp.panHandlers}
        >
          <View style={styles.topBar}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Home screen settings"
              onPress={() => setSettingsOpen(true)}
              hitSlop={12}
            >
              <Text style={[styles.menu, { color: theme.colors.text }]}>⋮</Text>
            </Pressable>
          </View>
          <UpdateBanner visible={updates.isUpdatePending} onApply={updates.apply} />
          <SetupCard status={status} onSetDefault={requestDefault} onRetry={applyTheme} />
          <Clock compact={isStandard} />

          {isStandard ? (
            available ? (
              <HomePages apps={pageApps} />
            ) : (
              <View style={styles.fill}>
                <View style={styles.fill} />
                <AppGrid shortcuts={homeShortcuts} />
              </View>
            )
          ) : (
            <View style={styles.fill} />
          )}

          {!settings.swipeHintSeen && (
            <Text style={[styles.swipeHint, { color: theme.colors.textMuted }]}>︿  Swipe up for all apps</Text>
          )}
          <SearchBar onPress={() => setDrawer({ open: true, search: true })} />
          <Dock
            shortcuts={dockShortcuts}
            defaults={defaults}
            apps={apps}
          />
        </Pressable>
      </SafeAreaView>
      <AppDrawer
        visible={drawer.open}
        focusSearch={drawer.search}
        apps={apps}
        available={available}
        onClose={() => setDrawer({ open: false, search: false })}
      />
      <SettingsSheet visible={settingsOpen} updates={updates} onClose={() => setSettingsOpen(false)} />
    </LinearGradient>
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
