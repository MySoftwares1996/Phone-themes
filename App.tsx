import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { BackHandler, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { dockShortcuts, homeShortcuts } from './src/apps';
import { AppGrid } from './src/components/AppGrid';
import { Clock } from './src/components/Clock';
import { Dock } from './src/components/Dock';
import { SearchBar } from './src/components/SearchBar';
import { UpdateBanner } from './src/components/UpdateBanner';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { defaultTheme } from './src/theme/themes';

function HomeScreen() {
  const theme = useTheme();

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
          <Clock />
          <View style={styles.spacer} />
          <AppGrid shortcuts={homeShortcuts} />
          <SearchBar />
          <Dock shortcuts={dockShortcuts} />
        </View>
      </SafeAreaView>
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
