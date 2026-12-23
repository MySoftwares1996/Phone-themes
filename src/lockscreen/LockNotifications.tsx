import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { LauncherKit, type AppNotification, type InstalledApp } from '../../modules/launcher-kit';
import { Text } from '../design/systemFont';
import { useAppIcon } from '../components/InstalledAppIcon';
import { useNotifications } from '../hooks/useNotifications';
import { noted } from '../support/errorLog';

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

function Card({ n, app, glass, onPress }: { n: AppNotification; app: string; glass?: boolean; onPress?: () => void }) {
  const time = new Date(n.postTime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress} style={[styles.card, glass && styles.glass]}>
      <AppPicture packageName={n.packageName} />
      <View style={styles.words}>
        <Text numberOfLines={1} style={styles.app}>
          {[app, time].filter(Boolean).join(' · ')}
        </Text>
        {!!n.title && (
          <Text numberOfLines={1} style={styles.title}>
            {n.title}
          </Text>
        )}
        {!!n.text && (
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
 * The waiting notifications in full (the owner's choice: title and text show without unlocking). Shows the newest
 * `max`; with `grouped`, one card for each app that opens into its notifications on a tap. The editor passes
 * `preview` to say where they will appear when none wait.
 */
export function LockNotifications({ max, preview, grouped }: { max: number; preview: boolean; grouped?: boolean }) {
  const items = useNotifications(true);
  const nameOf = useAppNames();
  const [open, setOpen] = useState<string | null>(null);
  if (items.length === 0) {
    return preview ? (
      <View style={[styles.card, grouped && styles.glass]}>
        <Text style={styles.more}>Your notifications appear here</Text>
      </View>
    ) : null;
  }
  const groups = grouped ? byApp(items) : items.map((n) => [n]);
  // An opened app takes the whole space, so the screen never grows past its bottom.
  const opened = grouped ? groups.find((g) => g.length > 1 && g[0].packageName === open) : undefined;
  const shown = opened ? [opened] : groups.slice(0, max);
  const left = items.length - shown.reduce((sum, g) => sum + (opened ? Math.min(g.length, max + 1) : grouped ? g.length : 1), 0);
  return (
    <View style={styles.list}>
      {shown.map((group) =>
        opened ? (
          group.slice(0, max + 1).map((n) => <Card key={n.key} n={n} app={nameOf(n.packageName)} glass onPress={() => setOpen(null)} />)
        ) : (
          <View key={group[0].key}>
            <Card
              n={group[0]}
              app={[nameOf(group[0].packageName), group.length > 1 ? `${group.length} new` : ''].filter(Boolean).join(' · ')}
              glass={grouped}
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
  glass: { backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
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
