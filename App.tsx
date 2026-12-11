import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { BackHandler, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { dockShortcuts, homeShortcuts } from './src/apps';
import { AppDrawer } from './src/components/AppDrawer';
import { AppGrid } from './src/components/AppGrid';
import { Clock } from './src/components/Clock';
import { Dock } from './src/components/Dock';
import { SearchBar } from './src/components/SearchBar';
import { SetupCard } from './src/components/SetupCard';
import { UpdateBanner } from './src/components/UpdateBanner';
import { useLauncherSetup } from './src/hooks/useLauncherSetup';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { defaultTheme } from './src/theme/themes';

function HomeScreen() {
  const theme = useTheme();
  const { status, requestDefault, applyTheme } = useLauncherSetup(theme);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // A launcher is the home screen: the back button should never close it.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  return (
    <LinearGradient colors={theme.wallpaper} style={styles.fill}>
      <StatusBar style={theme.statusBar} />
      <SafeAreaView style={styles.fill}>
        <View style={styles.content}>
          <UpdateBanner />
          <SetupCard status={status} onSetDefault={requestDefault} onRetry={applyTheme} />
          <Clock />
          <View style={styles.spacer} />
          <AppGrid shortcuts={homeShortcuts} />
          <SearchBar />
          <Dock shortcuts={dockShortcuts} onOpenAllApps={() => setDrawerOpen(true)} />
        </View>
      </SafeAreaView>
      <AppDrawer visible={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </LinearGradient>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider theme={defaultTheme}>
        <HomeScreen />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flex: 1, paddingBottom: 16 },
  spacer: { flex: 1 },
});
