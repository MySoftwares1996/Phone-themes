import Ionicons from '@expo/vector-icons/Ionicons';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit, type AppNotification } from '../../modules/launcher-kit';
import { Chips } from '../components/help/homeScreen';
import { Card, INK, PAGE, styles as ui } from '../components/help/ui';
import { slide } from '../design/slide';
import { Text } from '../design/systemFont';
import { space } from '../design/tokens';
import { useNotifications } from '../hooks/useNotifications';
import { openAndroidPanel } from '../systemPanels';
import { Controls } from './Controls';
import { History } from './History';
import { whenText } from './logic';
import { controlCenter } from './native';
import { Button, local, Note } from './parts';

export type PanelKind = 'notifications' | 'controls';

const TITLES: Record<PanelKind, string> = { notifications: 'Notification Center', controls: 'Control Center' };
const TABS = ['now', 'history'] as const;
const TAB_NAMES = { now: 'Now', history: 'History' };

/** What is on the phone at this moment: tap to open, or clear. */
function Now({ onOpened }: { onOpened: () => void }) {
  const items = useNotifications(true);
  const [access, setAccess] = useState(() => !!LauncherKit?.hasNotificationAccess());
  const [now, setNow] = useState(() => Date.now());
  // Cleared here: gone at once, without waiting for the phone to say so.
  const [cleared, setCleared] = useState<string[]>([]);
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
      setAccess(!!LauncherKit?.hasNotificationAccess());
    }, 2000);
    return () => clearInterval(timer);
  }, []);

  const id = (n: AppNotification) => `${n.key} ${n.postTime}`;
  const shown = items.filter((n) => !cleared.includes(id(n)));
  const clear = (list: AppNotification[]) => {
    list.forEach((n) => LauncherKit?.dismissNotification?.(n.key));
    setCleared((before) => [...before, ...list.map(id)]);
  };

  if (!access) {
    return (
      <Card>
        <View style={local.block}>
          <Text style={local.text}>To show your notifications here, turn on “Phone Themes widgets” in Android’s Notification access.</Text>
          <Button title="Open notification access" onPress={() => void LauncherKit?.requestNotificationAccess()} />
        </View>
      </Card>
    );
  }
  return (
    <>
      {shown.length === 0 && <Note>No notifications.</Note>}
      {shown.map((n) => (
        <Card key={id(n)}>
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              style={[local.block, styles.fill]}
              onPress={() => {
                if (LauncherKit?.openNotification?.(n.key)) onOpened();
              }}
            >
              <Text style={local.text} numberOfLines={1}>{`${n.appName ?? n.packageName} · ${whenText(n.postTime, now)}`}</Text>
              {n.title ? <Text style={[local.text, styles.title]} numberOfLines={1}>{n.title}</Text> : null}
              {n.text ? <Text style={local.text} numberOfLines={3}>{n.text}</Text> : null}
            </Pressable>
            {n.clearable && (
              <Pressable accessibilityRole="button" accessibilityLabel={`Clear ${n.title}`} hitSlop={10} onPress={() => clear([n])}>
                <Ionicons name="close" size={20} color={INK} />
              </Pressable>
            )}
          </View>
        </Card>
      ))}
      {shown.some((n) => n.clearable) && <Button title="Clear all" quiet onPress={() => clear(shown.filter((n) => n.clearable))} />}
    </>
  );
}

/** The launcher's own Notification Center and Control Center, pulled down over the home screen. */
export function Panel({ kind, onClose }: { kind: PanelKind; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [anim] = useState(() => new Animated.Value(0));
  const [tab, setTab] = useState<(typeof TABS)[number]>('now');
  useEffect(() => slide(anim, 1), [anim]);
  if (!controlCenter) return null;
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: PAGE, opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-height * 0.12, 0] }) }] },
      ]}
    >
      <StatusBar style="dark" />
      <View style={[ui.header, { paddingTop: insets.top + 10 }]}>
        <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={ui.title}>
          {TITLES[kind]}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={ui.back}>
          <Ionicons name="close" size={22} color={INK} />
        </Pressable>
      </View>
      <ScrollView
        style={styles.fill}
        contentContainerStyle={[ui.content, { paddingBottom: insets.bottom + 32 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {kind === 'controls' ? (
          <Controls cc={controlCenter} />
        ) : (
          <>
            <Chips options={TABS} value={tab} onChange={setTab} label={(t) => TAB_NAMES[t]} />
            {tab === 'now' ? <Now onOpened={onClose} /> : <History cc={controlCenter} />}
          </>
        )}
        <Button title="Android’s own panel" quiet onPress={() => openAndroidPanel(kind === 'controls')} />
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { fontWeight: '700' },
});
