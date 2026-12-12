import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { LauncherKit, type AppNotification, type InstalledApp } from '../../modules/launcher-kit';
import { clearRecentApps, getRecentList, removeRecentApp, usageAccessState } from '../recentApps';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { useTheme } from '../theme/ThemeContext';
import { Glass } from './Glass';
import { openApp, useAppIcon } from './InstalledAppIcon';

/**
 * The launcher's own Recent apps. Android keeps its Recents button and gesture
 * for itself, so this opens from the home screen menu. It lists the apps opened
 * from this launcher, newest first, and each card shows the app's latest
 * notification, since Android does not give launchers app screenshots.
 */
let isOpen = false;
const listeners = new Set<() => void>();
const set = (next: boolean) => {
  isOpen = next;
  listeners.forEach((l) => l());
};
export const openRecentApps = () => set(true);

function useOpen() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => isOpen,
  );
}

function latestNotifications(): Map<string, { count: number; latest: AppNotification }> {
  const out = new Map<string, { count: number; latest: AppNotification }>();
  try {
    if (!LauncherKit?.hasNotificationAccess()) return out;
    for (const n of LauncherKit.getNotifications()) {
      const prev = out.get(n.packageName);
      out.set(n.packageName, {
        count: (prev?.count ?? 0) + 1,
        latest: !prev || n.postTime > prev.latest.postTime ? n : prev.latest,
      });
    }
  } catch {
    // The notification listener is reconnecting: cards simply show no preview.
  }
  return out;
}

export function RecentApps({ apps }: { apps: InstalledApp[] }) {
  const open = useOpen();
  if (!open) return null;
  return <RecentsModal apps={apps} />;
}

function RecentsModal({ apps }: { apps: InstalledApp[] }) {
  const close = useCallback(() => set(false), []);
  const [list, setList] = useState(getRecentList);
  const usage = usageAccessState();
  const [notes] = useState(latestNotifications);
  const { width, height } = useWindowDimensions();

  useEffect(() => {
    const sub = LauncherKit?.addListener('onHomePress', close);
    return () => sub?.remove();
  }, [close]);

  const byPackage = useMemo(() => new Map(apps.map((a) => [a.packageName, a])), [apps]);
  const items = list.map((p) => byPackage.get(p)).filter((a): a is InstalledApp => !!a);

  const cardW = Math.min(width * 0.66, 320);
  const cardH = Math.min(height * 0.56, 520);
  const gap = 16;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <View style={styles.wrap}>
        <Pressable accessibilityLabel="Close recent apps" style={StyleSheet.absoluteFill} onPress={close} />
        {items.length === 0 ? (
          <View style={styles.empty} pointerEvents="none">
            <Ionicons name="time-outline" size={42} color="rgba(255,255,255,0.7)" />
            <Text style={styles.emptyTitle}>No recent apps</Text>
            <Text style={styles.emptyBody}>Apps you open from this home screen show up here.</Text>
          </View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={cardW + gap}
            decelerationRate="fast"
            contentContainerStyle={{ paddingHorizontal: (width - cardW) / 2, gap, alignItems: 'center' }}
            style={styles.scroll}
          >
            {items.map((app) => (
              <RecentCard
                key={app.packageName}
                app={app}
                width={cardW}
                height={cardH}
                note={notes.get(app.packageName)}
                onOpen={() => {
                  close();
                  openApp(app.packageName);
                }}
                onRemove={() => {
                  removeRecentApp(app.packageName);
                  setList(getRecentList());
                }}
              />
            ))}
          </ScrollView>
        )}
        {usage === 'needs-access' && (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              close();
              LauncherKit?.requestUsageAccess?.();
            }}
            style={({ pressed }) => [styles.usage, pressed && styles.pressed]}
          >
            <Text style={styles.usageText}>Also show apps opened outside the launcher →</Text>
            <Text style={styles.usageSub}>Turn on “Usage access”. It is only read on this phone.</Text>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={items.length ? 'Clear the list' : 'Close'}
          onPress={() => {
            if (items.length) clearRecentApps();
            close();
          }}
          style={({ pressed }) => [styles.clear, pressed && styles.pressed]}
        >
          <Glass radius={24} intensity={1} style={styles.clearGlass}>
            <Text style={styles.clearText}>{items.length ? 'Clear list' : 'Close'}</Text>
          </Glass>
        </Pressable>
      </View>
    </Modal>
  );
}

function RecentCard({
  app,
  width,
  height,
  note,
  onOpen,
  onRemove,
}: {
  app: InstalledApp;
  width: number;
  height: number;
  note?: { count: number; latest: AppNotification };
  onOpen: () => void;
  onRemove: () => void;
}) {
  const theme = useTheme();
  const { settings } = useLauncherSettings();
  const icon = useAppIcon(app.packageName, settings.iconStyle, theme.colors.iconForeground, theme.radius.icon / 56);
  const latest = note?.latest;
  return (
    <View style={{ width }}>
      <View style={styles.head}>
        {icon ? <Image source={{ uri: icon }} style={styles.headIcon} /> : <View style={styles.headIcon} />}
        <Text numberOfLines={1} style={styles.headTitle}>
          {app.label}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${app.label} from the list`}
          hitSlop={12}
          onPress={onRemove}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Ionicons name="close-circle" size={24} color="rgba(255,255,255,0.8)" />
        </Pressable>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${app.label}`}
        onPress={onOpen}
        style={({ pressed }) => pressed && styles.cardPressed}
      >
        <Glass radius={30} intensity={1.05} style={{ height, padding: 18, backgroundColor: 'rgba(22,28,44,0.82)', overflow: 'hidden' }}>
          <View style={styles.bigIconWrap}>
            {icon ? <Image source={{ uri: icon }} style={styles.bigIcon} /> : <View style={styles.bigIcon} />}
            {!!note && note.count > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{note.count > 99 ? '99+' : note.count}</Text>
              </View>
            )}
          </View>
          {latest ? (
            <View style={styles.preview}>
              <Text style={styles.previewLabel}>Latest notification</Text>
              {!!latest.title && (
                <Text numberOfLines={1} style={styles.previewTitle}>
                  {latest.title}
                </Text>
              )}
              {!!latest.text && (
                <Text numberOfLines={4} style={styles.previewText}>
                  {latest.text}
                </Text>
              )}
            </View>
          ) : (
            <Text style={styles.openHint}>Tap to open</Text>
          )}
        </Glass>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'center', backgroundColor: 'rgba(6,9,16,0.8)' },
  scroll: { flexGrow: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 6, marginBottom: 10 },
  headIcon: { width: 32, height: 32, borderRadius: 8 },
  headTitle: { flex: 1, color: '#FFFFFF', fontSize: 18, fontWeight: '600' },
  bigIconWrap: { alignSelf: 'center', marginTop: 30 },
  bigIcon: { width: 96, height: 96, borderRadius: 24 },
  badge: {
    position: 'absolute',
    top: -6,
    right: -8,
    minWidth: 26,
    height: 26,
    paddingHorizontal: 7,
    borderRadius: 13,
    backgroundColor: '#FF3B30',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  preview: { marginTop: 'auto', padding: 14, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.12)' },
  previewLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 11, fontWeight: '600', marginBottom: 4 },
  previewTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  previewText: { color: 'rgba(255,255,255,0.86)', fontSize: 14, marginTop: 3, lineHeight: 19 },
  openHint: { marginTop: 'auto', alignSelf: 'center', color: 'rgba(255,255,255,0.6)', fontSize: 14, paddingBottom: 6 },
  clear: { position: 'absolute', bottom: 56, alignSelf: 'center' },
  usage: { position: 'absolute', bottom: 124, left: 24, right: 24, alignItems: 'center' },
  usageText: { color: '#8AB4FF', fontSize: 14, fontWeight: '600', textAlign: 'center' },
  usageSub: { color: 'rgba(255,255,255,0.55)', fontSize: 12, marginTop: 2, textAlign: 'center' },
  clearGlass: { paddingHorizontal: 44, paddingVertical: 14 },
  clearText: { color: '#FFFFFF', fontSize: 18, fontWeight: '600' },
  empty: { alignItems: 'center', paddingHorizontal: 40, gap: 8 },
  emptyTitle: { color: '#FFFFFF', fontSize: 20, fontWeight: '700', marginTop: 8 },
  emptyBody: { color: 'rgba(255,255,255,0.7)', fontSize: 15, textAlign: 'center' },
  pressed: { opacity: 0.6 },
  cardPressed: { transform: [{ scale: 0.985 }] },
});
