import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useState, type ComponentProps } from 'react';
import { Image, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { InstalledApp } from '../../modules/launcher-kit';
import { useBackLayer } from '../backStack';
import { openDialer } from '../dialer/native';
import { PopIn } from '../design/PopIn';
import { SOFT_SCROLL } from '../design/softScroll';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';
import { launchIntent } from '../launch';
import { closeAllRecents, closeRecent, DIALER_ID, hideRecents, lockedRecents, recentPackages, toggleLocked } from '../recents';
import { CORNER } from '../settings/homeOptions';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { noted } from '../support/errorLog';
import { IconImage, openApp, useAppIcon } from './InstalledAppIcon';

function AppPicture({ app, size }: { app: InstalledApp; size: number }) {
  const corner = CORNER[useLauncherSettings().settings.iconShape];
  const icon = useAppIcon(app.packageName, corner);
  return icon ? <IconImage uri={icon} size={size} corner={corner} /> : <View style={{ width: size, height: size }} />;
}

function Choice({ icon, label, onPress }: { icon: ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.choice}>
      <Ionicons name={icon} size={22} color="#111" />
      <Text style={styles.choiceText}>{label}</Text>
    </Pressable>
  );
}

/** As many as a phone's own list keeps. */
const MOST = 20;

/** Recent apps as cards to swipe through, over the home screen's own background. */
export function Recents({ apps, colors, photo }: { apps: InstalledApp[]; colors: readonly [string, string, ...string[]]; photo?: string }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [listed, setListed] = useState(recentPackages);
  const [locked, setLocked] = useState(lockedRecents);
  const [at, setAt] = useState(0);
  const [menu, setMenu] = useState(false);
  useBackLayer(true, () => (menu ? setMenu(false) : hideRecents()));

  const known = [...apps, { packageName: DIALER_ID, label: 'Dialer' }];
  const shown = listed.flatMap((p) => known.find((a) => a.packageName === p) ?? []).slice(0, MOST);
  const index = Math.min(at, Math.max(0, shown.length - 1));
  const current = shown[index];
  const cardWidth = width * 0.62;
  const cardHeight = height * 0.55;
  const step = cardWidth + 16;
  const open = (app: InstalledApp) => {
    if (app.packageName !== DIALER_ID) return openApp(app.packageName, { onOpened: hideRecents });
    hideRecents();
    openDialer();
  };
  // Nothing left to show: back to the home screen, as the phone's own screen does.
  const stayOrLeave = () => {
    const left = recentPackages();
    setListed(left);
    if (!left.some((p) => known.some((a) => a.packageName === p))) hideRecents();
  };
  const choose = (action: () => void) => () => {
    setMenu(false);
    action();
  };
  const settingsScreen = (action: string, data?: string) => {
    hideRecents();
    launchIntent(action, data ? { data } : undefined).catch(noted('Recents'));
  };

  return (
    <View style={StyleSheet.absoluteFill}>
      <LinearGradient colors={colors} style={StyleSheet.absoluteFill} />
      {!!photo && <Image source={{ uri: photo }} resizeMode="cover" style={StyleSheet.absoluteFill} />}
      <Pressable accessibilityRole="button" accessibilityLabel="Back to home screen" onPress={hideRecents} style={[StyleSheet.absoluteFill, styles.dim]} />
      <View style={[styles.page, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]} pointerEvents="box-none">
        <View style={styles.top} pointerEvents="box-none">
          {shown.some((a) => !locked.includes(a.packageName)) && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close all"
              onPress={() => {
                closeAllRecents();
                stayOrLeave();
                setAt(0);
              }}
              style={styles.pill}
            >
              <Text style={styles.pillText}>Close all</Text>
            </Pressable>
          )}
        </View>
        {!current ? (
          // Lets touches through, so that a tap anywhere goes back.
          <View style={styles.empty} pointerEvents="none">
            <Text style={styles.emptyText}>No recent apps{'\n'}Tap anywhere to go back</Text>
          </View>
        ) : (
          <>
            <View style={styles.middle} pointerEvents="box-none">
            <View style={[styles.head, { width: cardWidth }]}>
              <AppPicture app={current} size={40} />
              <Text numberOfLines={1} style={styles.name}>
                {current.label}
              </Text>
              {locked.includes(current.packageName) && <Ionicons name="lock-closed" size={16} color="#fff" />}
              <Pressable accessibilityRole="button" accessibilityLabel="App options" onPress={() => setMenu(!menu)} hitSlop={12}>
                <Ionicons name="ellipsis-vertical" size={22} color="#fff" />
              </Pressable>
            </View>
            {/* A sideways list stretches to all the height going, which pushed Close off the screen: fix its height. */}
            <View style={{ height: cardHeight }}>
              <ScrollView
                style={{ flexGrow: 0, height: cardHeight }}
                {...SOFT_SCROLL}
                horizontal
                showsHorizontalScrollIndicator={false}
                snapToInterval={step}
                decelerationRate="fast"
                contentContainerStyle={{ paddingHorizontal: (width - cardWidth) / 2, gap: 16 }}
                scrollEventThrottle={32}
                onScroll={(e) => {
                  setMenu(false);
                  setAt(Math.max(0, Math.round(e.nativeEvent.contentOffset.x / step)));
                }}
              >
                {shown.map((app) => (
                  <Pressable
                    key={app.packageName}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${app.label}`}
                    onPress={() => open(app)}
                    style={[styles.card, { width: cardWidth, height: cardHeight }]}
                  >
                    <AppPicture app={app} size={96} />
                    <Text style={styles.cardName}>{app.label}</Text>
                    <Text style={styles.cardHint}>Tap to open</Text>
                  </Pressable>
                ))}
              </ScrollView>
              {menu && (
                <PopIn style={[styles.menu, { right: (width - cardWidth) / 2 }]}>
                  <Choice
                    icon={locked.includes(current.packageName) ? 'lock-open-outline' : 'lock-closed-outline'}
                    label={locked.includes(current.packageName) ? 'Unlock' : 'Lock'}
                    onPress={choose(() => {
                      toggleLocked(current.packageName);
                      setLocked(lockedRecents());
                    })}
                  />
                  {/* A cloned or work app has no page Android will open for us. */}
                  {!current.packageName.includes('@') && current.packageName !== DIALER_ID && (
                    <Choice icon="information-circle-outline" label="App info" onPress={choose(() => settingsScreen('android.settings.APPLICATION_DETAILS_SETTINGS', `package:${current.packageName}`))} />
                  )}
                  <Choice icon="list-outline" label="Manage" onPress={choose(() => settingsScreen('android.settings.APPLICATION_SETTINGS'))} />
                  {/* Takes this app off the list. It may keep running. */}
                  <Choice
                    icon="close-outline"
                    label="Close"
                    onPress={choose(() => {
                      closeRecent(current.packageName);
                      stayOrLeave();
                    })}
                  />
                </PopIn>
              )}
            </View>
            </View>
            {/* Holds the card in the middle of the screen. */}
            <View />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dim: { backgroundColor: 'rgba(0,0,0,0.3)' },
  page: { flex: 1, alignItems: 'center', justifyContent: 'space-between' },
  top: { alignSelf: 'stretch', alignItems: 'flex-end', paddingHorizontal: 16, minHeight: 40 },
  pill: { minHeight: 40, paddingHorizontal: 20, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.22)' },
  middle: { alignItems: 'center', alignSelf: 'stretch', gap: 16 },
  pillText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  empty: { flex: 1, justifyContent: 'center', paddingHorizontal: 40 },
  emptyText: { color: '#fff', fontSize: 16, lineHeight: 28, textAlign: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { flex: 1, color: '#fff', fontSize: 17, fontWeight: '600' },
  card: { borderRadius: 28, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: '#F4F2F7' },
  cardName: { color: '#111', fontSize: 18, fontWeight: '600', textAlign: 'center', paddingHorizontal: 16 },
  cardHint: { color: '#555', fontSize: 13 },
  menu: { position: 'absolute', top: 0, minWidth: 210, paddingVertical: 8, borderRadius: 24, backgroundColor: '#fff', elevation: 8 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 52, paddingHorizontal: 20 },
  choiceText: { color: '#111', fontSize: 16 },
});
