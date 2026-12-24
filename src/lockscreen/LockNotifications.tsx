import { useEffect, useState } from 'react';
import { Image, StyleSheet, View, type ViewStyle } from 'react-native';

import { LauncherKit, type AppNotification, type InstalledApp } from '../../modules/launcher-kit';
import { Text } from '../design/systemFont';
import { useAppIcon } from '../components/InstalledAppIcon';
import { useNotifications } from '../hooks/useNotifications';
import { noted } from '../support/errorLog';
import { SwipeRow } from './SwipeRow';

/** Clearing and opening need an APK with them (pending/notification-swipe.patch); older ones have neither. */
const actions = () =>
  LauncherKit as unknown as {
    supportsNotificationActions?(): boolean;
    dismissNotification?(key: string): boolean;
    openNotification?(key: string): boolean;
  } | null;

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
 * Every waiting notification, newest first: the app, the time and who it is from. The message itself stays hidden,
 * since anyone can see a locked phone. The editor passes `preview` to say where they will appear when none wait.
 */
export function LockNotifications({ preview, glass }: { preview: boolean; glass?: ViewStyle }) {
  const items = useNotifications(true).filter((n) => !n.secret);
  const nameOf = useAppNames();
  if (items.length === 0) {
    return preview ? (
      <View style={[styles.card, glass]}>
        <Text style={styles.more}>Your notifications appear here</Text>
      </View>
    ) : null;
  }
  return (
    <View style={styles.list}>
      {items.map((n) => {
        const card = <Card key={n.key} n={n} app={nameOf(n.packageName)} glass={glass} />;
        if (preview || !actions()?.supportsNotificationActions?.()) return card;
        return (
          <SwipeRow
            key={n.key}
            onClear={n.clearable === false ? undefined : () => !!actions()?.dismissNotification?.(n.key)}
            onOpen={() => actions()?.openNotification?.(n.key)}
          >
            {card}
          </SwipeRow>
        );
      })}
    </View>
  );
}

/** The time, with the day in front for one that has been waiting since an earlier day. */
export function postedAt(ms: number, now: Date) {
  const then = new Date(ms);
  const time = then.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return then.toDateString() === now.toDateString() ? time : `${then.toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${time}`;
}

function Card({ n, app, glass }: { n: AppNotification; app: string; glass?: ViewStyle }) {
  const time = postedAt(n.postTime, new Date());
  return (
    <View style={[styles.card, glass]}>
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
      </View>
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
  more: { color: 'rgba(255,255,255,0.75)', fontSize: 12 },
});
