import Ionicons from '@expo/vector-icons/Ionicons';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { launchIntent } from '../launch';
import { LauncherKit, type AppShortcut, type InstalledApp } from '../../modules/launcher-kit';
import { APP_GROUPS, autoGroup, groupOf, setAppGroup, useAppGroupChoices } from '../appGroups';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { useTheme } from '../theme/ThemeContext';
import { ui } from '../design/controls';
import { ink, md, themed, useLightScheme } from '../pixel/md';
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
  useLightScheme(); // redraw when the light or dark scheme changes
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
      <View style={[styles.wrap, ui.scrim]}>
        <Pressable accessibilityLabel="Close menu" style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[ui.dialog, styles.card]}>
          <View style={styles.head}>
            {icon ? <Image source={{ uri: icon }} style={styles.icon} /> : <View style={styles.icon} />}
            <Text numberOfLines={1} style={[ui.title, styles.grow]}>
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
                    ui.row,
                    g.id === current.id && styles.current,
                    pressed && ui.pressed,
                  ]}
                >
                  <View style={[styles.dot, { backgroundColor: g.color }]}>
                    <Ionicons name={g.icon} size={14} color="#FFFFFF" />
                  </View>
                  <Text numberOfLines={1} style={[ui.item, styles.grow]}>
                    {g.name}
                  </Text>
                  {g.id === current.id && <Ionicons name="checkmark" size={20} color={md.primary} />}
                </Pressable>
              ))}
            </ScrollView>
          )}
          {!cloned && <Item icon="information-circle-outline" label="App info" onPress={appInfo} />}
        </View>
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
      style={({ pressed }) => [ui.row, pressed && ui.pressed]}
    >
      <Ionicons name={icon} size={20} color={ink.muted} />
      <Text numberOfLines={1} style={[ui.item, styles.grow]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = themed(() => ({
  wrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 28 },
  card: { width: '100%', maxWidth: 320, paddingVertical: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  icon: { width: 44, height: 44, borderRadius: 12 },
  grow: { flex: 1 },
  groupList: { maxHeight: 264, backgroundColor: ink.a(0.05) },
  current: { backgroundColor: ink.a(0.08) },
  dot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
}));
