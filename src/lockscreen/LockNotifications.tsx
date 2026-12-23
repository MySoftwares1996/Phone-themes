import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { LauncherKit, type AppNotification, type InstalledApp } from '../../modules/launcher-kit';
import { Text } from '../design/systemFont';
import { useAppIcon } from '../components/InstalledAppIcon';
import { useNotifications } from '../hooks/useNotifications';
import { noted } from '../support/errorLog';
import type { Look } from './config';

/** The app names, read once: notifications carry only the package name. */
function useAppNames() {
  const [apps, setApps] = useState<InstalledApp[]>([]);
  useEffect(() => {
    LauncherKit?.getInstalledAppsAsync?.().then(setApps, noted('LockScreen'));
  }, []);
  return (packageName: string) => apps.find((a) => a.packageName === packageName)?.label ?? '';
}

function AppPicture({ packageName }: { packageName: string }) {
  const uri = useAppIcon(packageName, 0.5);
  return uri ? <Image source={{ uri }} style={styles.icon} /> : <View style={[styles.icon, styles.waiting]} />;
}

type Show = Look['alerts'];

function Card({ n, app, show, glass, onPress }: { n: AppNotification; app: string; show: Show; glass?: ViewStyle; onPress?: () => void }) {
  const time = new Date(n.postTime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress} style={[styles.card, glass]}>
      <AppPicture packageName={n.packageName} />
      <View style={styles.words}>
        <Text numberOfLines={1} style={styles.app}>
          {[app, time].filter(Boolean).join(' · ')}
        </Text>
        {show !== 'app' && !!n.title && (
          <Text numberOfLines={1} style={styles.title}>
            {n.title}
          </Text>
        )}
        {show === 'full' && !!n.text && (
          <Text numberOfLines={2} style={styles.body}>
            {n.text}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

/** Each app's notifications together, the app with the newest one first. */
export function byApp(items: AppNotification[]) {
  const groups = new Map<string, AppNotification[]>();
  for (const n of items) groups.set(n.packageName, [...(groups.get(n.packageName) ?? []), n]);
  return [...groups.values()];
}

/**
 * The waiting notifications, showing as much as the owner chose: the sender (title), the whole message, only the app,
 * or just how many. Shows the newest `max`; with `grouped`, one card for each app that opens on a tap. The editor
 * passes `preview` to say where they will appear when none wait.
 */
export function LockNotifications({
  show,
  max,
  preview,
  grouped,
  glass,
}: {
  show: Show;
  max: number;
  preview: boolean;
  grouped?: boolean;
  glass?: ViewStyle;
}) {
  const items = useNotifications(true);
  const nameOf = useAppNames();
  const [open, setOpen] = useState<string | null>(null);
  if (items.length === 0) {
    return preview ? (
      <View style={[styles.card, glass]}>
        <Text style={styles.more}>Your notifications appear here</Text>
      </View>
    ) : null;
  }
  if (show === 'count') {
    return (
      <View style={[styles.card, glass, styles.middle]}>
        <Text style={styles.title}>{items.length === 1 ? '1 notification' : `${items.length} notifications`}</Text>
      </View>
    );
  }
  const groups = grouped ? byApp(items) : items.map((n) => [n]);
  // An opened app takes the whole space, so the screen never grows past its bottom.
  const opened = grouped ? groups.find((g) => g.length > 1 && g[0].packageName === open) : undefined;
  const shown = opened ? [opened] : groups.slice(0, max);
  const left = items.length - shown.reduce((sum, g) => sum + (opened ? Math.min(g.length, max + 1) : g.length), 0);
  return (
    <View style={styles.list}>
      {shown.map((group) =>
        opened ? (
          group
            .slice(0, max + 1)
            .map((n) => <Card key={n.key} n={n} app={nameOf(n.packageName)} show={show} glass={glass} onPress={() => setOpen(null)} />)
        ) : (
          <View key={group[0].key}>
            <Card
              n={group[0]}
              app={[nameOf(group[0].packageName), group.length > 1 ? `${group.length} new` : ''].filter(Boolean).join(' · ')}
              show={show}
              glass={glass}
              onPress={group.length > 1 ? () => setOpen(group[0].packageName) : undefined}
            />
            {/* The edge of the cards underneath. */}
            {group.length > 1 && <View style={styles.under} />}
          </View>
        ),
      )}
      {left > 0 && <Text style={[styles.more, styles.centre]}>+{left} more</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8, alignSelf: 'stretch' },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 11, alignSelf: 'stretch' },
  middle: { justifyContent: 'center' },
  under: { height: 8, marginHorizontal: 14, borderBottomLeftRadius: 16, borderBottomRightRadius: 16, backgroundColor: 'rgba(255,255,255,0.08)' },
  icon: { width: 34, height: 34, borderRadius: 17 },
  waiting: { backgroundColor: 'rgba(255,255,255,0.15)' },
  words: { flex: 1 },
  app: { color: 'rgba(255,255,255,0.65)', fontSize: 11 },
  title: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  body: { color: 'rgba(255,255,255,0.85)', fontSize: 13 },
  more: { color: 'rgba(255,255,255,0.75)', fontSize: 12 },
  centre: { textAlign: 'center' },
});
