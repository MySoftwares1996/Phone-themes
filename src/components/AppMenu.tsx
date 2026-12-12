import Ionicons from '@expo/vector-icons/Ionicons';
import * as IntentLauncher from 'expo-intent-launcher';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { LauncherKit, type AppShortcut, type InstalledApp } from '../../modules/launcher-kit';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { useTheme } from '../theme/ThemeContext';
import { Glass } from './Glass';
import { openApp, useAppIcon } from './InstalledAppIcon';

const AppMenuContext = createContext<(app: InstalledApp) => void>(() => {});

/** Touch and hold an app icon: a menu with the app's own shortcuts and its App info page. */
export function useAppMenu() {
  return useContext(AppMenuContext);
}

export function AppMenuProvider({ children }: { children: ReactNode }) {
  const [app, setApp] = useState<InstalledApp | null>(null);
  const close = useCallback(() => setApp(null), []);

  // Home pressed while the menu is up: put it away.
  useEffect(() => {
    const sub = LauncherKit?.addListener('onHomePress', close);
    return () => sub?.remove();
  }, [close]);

  return (
    <AppMenuContext.Provider value={setApp}>
      {children}
      {app && <AppMenu app={app} onClose={close} />}
    </AppMenuContext.Provider>
  );
}

function AppMenu({ app, onClose }: { app: InstalledApp; onClose: () => void }) {
  const theme = useTheme();
  const { settings } = useLauncherSettings();
  const icon = useAppIcon(app.packageName, settings.iconStyle, theme.colors.iconForeground, theme.radius.icon / 56);
  const [shortcuts, setShortcuts] = useState<AppShortcut[]>([]);
  const cloned = app.packageName.includes('@');

  // The shortcuts the app publishes ("New message", "Take a selfie", ...). Only newer builds can list them.
  useEffect(() => {
    const list = LauncherKit?.getAppShortcutsAsync;
    if (!list || cloned || !LauncherKit) return;
    let alive = true;
    list
      .call(LauncherKit, app.packageName)
      .then((s) => alive && setShortcuts(s))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [app.packageName, cloned]);

  const appInfo = () => {
    onClose();
    if (cloned) return;
    IntentLauncher.startActivityAsync('android.settings.APPLICATION_DETAILS_SETTINGS', {
      data: `package:${app.packageName}`,
    }).catch(() => {});
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.wrap}>
        <Pressable accessibilityLabel="Close menu" style={StyleSheet.absoluteFill} onPress={onClose} />
        <Glass radius={26} intensity={1.1} tint="rgba(16,20,32,0.62)" style={styles.card}>
          <View style={styles.head}>
            {icon ? <Image source={{ uri: icon }} style={styles.icon} /> : <View style={styles.icon} />}
            <Text numberOfLines={1} style={styles.title}>
              {app.label}
            </Text>
          </View>
          <Item
            icon="open-outline"
            label="Open"
            onPress={() => {
              onClose();
              openApp(app.packageName);
            }}
          />
          {shortcuts.map((s) => (
            <Item
              key={s.id}
              icon="flash-outline"
              label={s.label}
              onPress={() => {
                onClose();
                LauncherKit?.startAppShortcut?.(app.packageName, s.id);
              }}
            />
          ))}
          {!cloned && <Item icon="information-circle-outline" label="App info" onPress={appInfo} />}
        </Glass>
      </View>
    </Modal>
  );
}

function Item({ icon, label, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={20} color="#FFFFFF" />
      <Text numberOfLines={1} style={styles.itemText}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.45)', padding: 28 },
  card: { width: '100%', maxWidth: 320, padding: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  icon: { width: 44, height: 44, borderRadius: 11 },
  title: { flex: 1, color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 12, height: 48, borderRadius: 14 },
  itemText: { flex: 1, color: '#FFFFFF', fontSize: 16 },
  pressed: { backgroundColor: 'rgba(255,255,255,0.14)' },
});
