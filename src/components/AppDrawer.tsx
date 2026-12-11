import * as IntentLauncher from 'expo-intent-launcher';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { FlatList, Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LauncherKit, type InstalledApp } from '../../modules/launcher-kit';
import { useTheme } from '../theme/ThemeContext';

const iconCache = new Map<string, string>();

function InstalledAppIcon({ app, onOpen }: { app: InstalledApp; onOpen: () => void }) {
  const theme = useTheme();
  const [icon, setIcon] = useState(() => iconCache.get(app.packageName) ?? '');

  useEffect(() => {
    if (icon) return;
    let cancelled = false;
    IntentLauncher.getApplicationIconAsync(app.packageName)
      .then((uri) => {
        iconCache.set(app.packageName, uri);
        if (!cancelled) setIcon(uri);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [app.packageName, icon]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={app.label}
      onPress={onOpen}
      style={({ pressed }) => [styles.cell, pressed && styles.pressed]}
    >
      <View style={[styles.tile, { backgroundColor: theme.colors.iconBackground, borderRadius: theme.radius.icon }]}>
        {icon ? <Image source={{ uri: icon }} style={styles.icon} /> : null}
      </View>
      <Text numberOfLines={1} style={[styles.label, { color: theme.colors.text }]}>
        {app.label}
      </Text>
    </Pressable>
  );
}

export function AppDrawer({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const theme = useTheme();
  const [apps, setApps] = useState<InstalledApp[]>([]);

  useEffect(() => {
    if (!visible || !LauncherKit) return;
    LauncherKit.getInstalledAppsAsync().then(setApps).catch(() => {});
  }, [visible]);

  const open = (app: InstalledApp) => {
    onClose();
    try {
      IntentLauncher.openApplication(app.packageName);
    } catch {
      // App was uninstalled since the list was loaded.
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <LinearGradient colors={theme.wallpaper} style={styles.fill}>
        <SafeAreaView style={styles.fill}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: theme.colors.text }]}>All apps</Text>
            <Pressable accessibilityRole="button" onPress={onClose} hitSlop={12}>
              <Text style={[styles.close, { color: theme.colors.accent }]}>Done</Text>
            </Pressable>
          </View>
          {LauncherKit ? (
            <FlatList
              data={apps}
              numColumns={4}
              keyExtractor={(a) => a.packageName}
              renderItem={({ item }) => <InstalledAppIcon app={item} onOpen={() => open(item)} />}
              contentContainerStyle={styles.list}
            />
          ) : (
            <Text style={[styles.empty, { color: theme.colors.textMuted }]}>
              The app list is available in the Android build of the launcher.
            </Text>
          )}
        </SafeAreaView>
      </LinearGradient>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16 },
  title: { fontSize: 24, fontWeight: '600' },
  close: { fontSize: 16, fontWeight: '600' },
  list: { paddingHorizontal: 8, paddingBottom: 24 },
  cell: { width: '25%', alignItems: 'center', marginBottom: 20 },
  pressed: { opacity: 0.6 },
  tile: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 44, height: 44 },
  label: { fontSize: 12, marginTop: 6, maxWidth: 72 },
  empty: { textAlign: 'center', marginTop: 40, paddingHorizontal: 32 },
});
