import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { LauncherKit, type InstalledApp } from '../../modules/launcher-kit';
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

/**
 * The waiting notifications in full (the owner's choice: title and text show without unlocking). Shows the newest
 * `max`; the editor passes `preview` to say where they will appear when none wait.
 */
export function LockNotifications({ max, preview }: { max: number; preview: boolean }) {
  const items = useNotifications(true);
  const nameOf = useAppNames();
  if (items.length === 0) {
    return preview ? (
      <View style={styles.card}>
        <Text style={styles.more}>Your notifications appear here</Text>
      </View>
    ) : null;
  }
  return (
    <View style={styles.list}>
      {items.slice(0, max).map((n) => (
        <View key={n.key} style={styles.card}>
          <AppPicture packageName={n.packageName} />
          <View style={styles.words}>
            <Text numberOfLines={1} style={styles.app}>
              {[nameOf(n.packageName), new Date(n.postTime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })]
                .filter(Boolean)
                .join(' · ')}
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
        </View>
      ))}
      {items.length > max && <Text style={[styles.more, styles.centre]}>+{items.length - max} more</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8, alignSelf: 'stretch' },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 11, alignSelf: 'stretch' },
  icon: { width: 34, height: 34, borderRadius: 17 },
  waiting: { backgroundColor: 'rgba(255,255,255,0.15)' },
  words: { flex: 1 },
  app: { color: 'rgba(255,255,255,0.65)', fontSize: 11 },
  title: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  body: { color: 'rgba(255,255,255,0.85)', fontSize: 13 },
  more: { color: 'rgba(255,255,255,0.75)', fontSize: 12 },
  centre: { textAlign: 'center' },
});
