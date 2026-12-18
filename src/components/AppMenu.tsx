import Ionicons from '@expo/vector-icons/Ionicons';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { launchIntent } from '../launch';
import { LauncherKit, type AppShortcut, type InstalledApp } from '../../modules/launcher-kit';
import { APP_GROUPS, autoGroup, groupOf, setAppGroup, tint, useAppGroupChoices } from '../appGroups';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { useTheme } from '../theme/ThemeContext';
import { Glass } from './Glass';
import { openApp, useAppIcon } from './InstalledAppIcon';
import { noted } from '../support/errorLog';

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
  const [picking, setPicking] = useState(false);
  const choices = useAppGroupChoices();
  const current = groupOf(app, choices);
  const cloned = app.packageName.includes('@');

  // The shortcuts the app publishes ("New message", "Take a selfie", ...). Only newer builds can list them.
  useEffect(() => {
    const list = LauncherKit?.getAppShortcutsAsync;
    if (!list || cloned || !LauncherKit) return;
    let alive = true;
    list
      .call(LauncherKit, app.packageName)
      .then((s) => alive && setShortcuts(s))
      .catch(noted('AppMenu'));
    return () => {
      alive = false;
    };
  }, [app.packageName, cloned]);

  const appInfo = () => {
    onClose();
    if (cloned) return;
    launchIntent('android.settings.APPLICATION_DETAILS_SETTINGS', {
      data: `package:${app.packageName}`,
    }).catch(noted('AppMenu'));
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
          <Item icon="folder-open-outline" label={`Group: ${current.name}`} onPress={() => setPicking((p) => !p)} />
          {picking && (
            <ScrollView style={styles.groupList} showsVerticalScrollIndicator={false}>
              {APP_GROUPS.map((g) => (
                <Pressable
                  key={g.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Move to ${g.name}`}
                  onPress={() => {
                    setAppGroup(app.packageName, g.id === autoGroup(app).id ? null : g.id);
                    onClose();
                  }}
                  style={({ pressed }) => [
                    styles.groupRow,
                    { backgroundColor: tint(g.color, 0.16) },
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={[styles.dot, { backgroundColor: g.color }]}>
                    <Ionicons name={g.icon} size={14} color="#FFFFFF" />
                  </View>
                  <Text numberOfLines={1} style={styles.itemText}>
                    {g.name}
                  </Text>
                  {g.id === current.id && <Ionicons name="checkmark-circle" size={20} color={g.color} />}
                </Pressable>
              ))}
            </ScrollView>
          )}
          {!cloned && <Item icon="information-circle-outline" label="App info" onPress={appInfo} />}
        </Glass>
      </View>
    </Modal>
  );
}

function Item({
  icon,
  label,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
}) {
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
  wrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
    padding: 28,
  },
  card: { width: '100%', maxWidth: 320, padding: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  icon: { width: 44, height: 44, borderRadius: 11 },
  title: { flex: 1, color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 12,
    height: 48,
    borderRadius: 14,
  },
  itemText: { flex: 1, color: '#FFFFFF', fontSize: 16 },
  pressed: { backgroundColor: 'rgba(255,255,255,0.14)' },
  groupList: { maxHeight: 250 },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    height: 42,
    borderRadius: 12,
    marginHorizontal: 4,
    marginBottom: 3,
  },
  dot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
