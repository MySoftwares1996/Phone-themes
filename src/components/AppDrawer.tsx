import { LinearGradient } from 'expo-linear-gradient';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { InstalledApp } from '../../modules/launcher-kit';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { useTheme } from '../theme/ThemeContext';
import { InstalledAppIcon } from './InstalledAppIcon';

type Props = {
  visible: boolean;
  apps: InstalledApp[];
  available: boolean;
  onClose: () => void;
};

export function AppDrawer({ visible, apps, available, onClose }: Props) {
  const theme = useTheme();
  const { settings } = useLauncherSettings();
  const cellWidth = `${100 / settings.columns}%` as const;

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
          {available ? (
            <FlatList
              key={settings.columns /* numColumns can't change on the fly */}
              data={apps}
              numColumns={settings.columns}
              keyExtractor={(a) => a.packageName}
              renderItem={({ item }) => (
                <View style={{ width: cellWidth, marginBottom: 18 }}>
                  {/* Opening an app hides the drawer, so Home returns to the home screen. */}
                  <InstalledAppIcon app={item} width="100%" onOpened={onClose} />
                </View>
              )}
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
  empty: { textAlign: 'center', marginTop: 40, paddingHorizontal: 32 },
});
