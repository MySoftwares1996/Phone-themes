import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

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
 * since anyone can see a locked phone. `grouped` keeps each app's in one pile, opened by a tap. The editor passes
 * `preview` to say where they will appear when none wait.
 */
export function LockNotifications({ preview, grouped, glass }: { preview: boolean; grouped: boolean; glass?: ViewStyle }) {
  const items = useNotifications(true).filter((n) => !n.secret);
  const nameOf = useAppNames();
  const [opened, setOpened] = useState<string[]>([]);
  if (items.length === 0) {
    return preview ? (
      <View style={[styles.card, glass]}>
        <Text style={styles.more}>Your notifications appear here</Text>
      </View>
    ) : null;
  }
  const swipes = !preview && !!actions()?.supportsNotificationActions?.();
  const dismiss = (n: AppNotification) => n.clearable !== false && !!actions()?.dismissNotification?.(n.key);
  const open = (n: AppNotification) => actions()?.openNotification?.(n.key);
  const one = (n: AppNotification) => {
    const card = <Card key={n.key} n={n} app={nameOf(n.packageName)} glass={glass} />;
    if (!swipes) return card;
    return (
      <SwipeRow key={n.key} onClear={n.clearable === false ? undefined : () => dismiss(n)} onOpen={() => open(n)} onPress={() => open(n)}>
        <Pressable accessible={false} onPress={() => open(n)}>
          {card}
        </Pressable>
      </SwipeRow>
    );
  };
  // One pile for each app, in the order of its newest notification.
  const piles = new Map<string, AppNotification[]>();
  for (const n of items) {
    const key = grouped ? n.packageName : n.key;
    piles.set(key, [...(piles.get(key) ?? []), n]);
  }
  return (
    <View style={styles.list}>
      {[...piles].map(([key, pile]) => {
        if (pile.length === 1) return one(pile[0]);
        const app = nameOf(key);
        if (opened.includes(key)) {
          return (
            <View key={key} style={styles.list}>
              <Pressable accessibilityRole="button" onPress={() => setOpened(opened.filter((k) => k !== key))} style={styles.less}>
                <Text style={styles.lessText}>{[app, 'Show less'].filter(Boolean).join(' · ')}</Text>
              </Pressable>
              {pile.map(one)}
            </View>
          );
        }
        const expand = () => setOpened([...opened, key]);
        const card = (
          <Pressable key={key} accessible={!swipes} accessibilityRole="button" onPress={expand}>
            <Card n={{ ...pile[0], title: `${pile.length} notifications` }} app={app} glass={glass} count={pile.length} />
          </Pressable>
        );
        if (!swipes) return card;
        return (
          <SwipeRow
            key={key}
            onClear={pile.some((n) => n.clearable !== false) ? () => pile.map(dismiss).some(Boolean) : undefined}
            clearLabel="Clear all"
            onOpen={() => open(pile[0])}
            onPress={expand}
          >
            {card}
          </SwipeRow>
        );
      })}
      {swipes && items.some((n) => n.clearable !== false) && (
        <Pressable accessibilityRole="button" onPress={() => items.forEach(dismiss)} style={styles.all}>
          <Text style={styles.allText}>Clear all</Text>
        </Pressable>
      )}
    </View>
  );
}

/** The time, with the day in front for one that has been waiting since an earlier day. */
export function postedAt(ms: number, now: Date) {
  const then = new Date(ms);
  const time = then.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return then.toDateString() === now.toDateString() ? time : `${then.toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${time}`;
}

function Card({ n, app, glass, count }: { n: AppNotification; app: string; glass?: ViewStyle; count?: number }) {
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
      {!!count && <Text style={styles.count}>{count}</Text>}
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
  count: { minWidth: 26, textAlign: 'center', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 13, overflow: 'hidden', backgroundColor: '#FFFFFF', color: '#1E2247', fontSize: 12, fontWeight: '700' },
  all: { alignSelf: 'center', minHeight: 40, justifyContent: 'center', paddingHorizontal: 24, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.2)' },
  allText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  less: { minHeight: 36, justifyContent: 'center', alignSelf: 'center', paddingHorizontal: 14 },
  lessText: { color: 'rgba(255,255,255,0.8)', fontSize: 12, fontWeight: '700' },
});
