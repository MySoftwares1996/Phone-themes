import Ionicons from '@expo/vector-icons/Ionicons';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Animated, PanResponder, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit, type AppNotification } from '../../modules/launcher-kit';
import { Chips } from '../components/help/homeScreen';
import { Card, INK, PAGE, styles as ui } from '../components/help/ui';
import { slide } from '../design/slide';
import { Text, TextInput } from '../design/systemFont';
import { space } from '../design/tokens';
import { useNotifications } from '../hooks/useNotifications';
import { openAndroidPanel } from '../systemPanels';
import { Controls } from './Controls';
import { Entry } from './Entry';
import { History } from './History';
import { whenText } from './logic';
import { controlCenter } from './native';
import { Button, local, Note } from './parts';

export type PanelKind = 'notifications' | 'controls';

const TITLES: Record<PanelKind, string> = { notifications: 'Notification Center', controls: 'Control Center' };
/** A clearly sideways drag. A slider being dragged keeps the finger: it refuses to hand it over. */
export const isAcross = (dx: number, dy: number) => Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy) * 2;

export function swipedTo(now: PanelKind, dx: number): PanelKind {
  if (now === 'notifications' && dx > 60) return 'controls';
  if (now === 'controls' && dx < -60) return 'notifications';
  return now;
}

const TABS = ['now', 'history'] as const;
const TAB_NAMES = { now: 'Now', history: 'History' };

/** The sending app's own buttons, an answer typed here where it allows one, and snooze. */
function Actions({ n, onSnoozed }: { n: AppNotification; onSnoozed: () => void }) {
  const [replying, setReplying] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [result, setResult] = useState('');
  const cc = controlCenter;
  if (!cc?.notificationAction) return null;
  const press = (index: number, reply: string) => {
    const done = cc.notificationAction(n.key, index, reply);
    setResult(done ? (reply ? 'Sent' : '') : 'The app did not accept that.');
    if (done) {
      setReplying(null);
      setText('');
    }
  };
  return (
    <View style={local.block}>
      <View style={local.actions}>
        {(n.actions ?? []).map((a) => (
          <Button key={a.index} title={a.title} quiet onPress={() => (a.reply ? setReplying(a.index) : press(a.index, ''))} />
        ))}
        {n.clearable && <Button title="Snooze 1 hour" quiet onPress={() => cc.snoozeNotification(n.key, 60) && onSnoozed()} />}
      </View>
      {replying !== null && (
        <>
          <TextInput accessibilityLabel="Your reply" placeholder="Your reply" value={text} onChangeText={setText} style={local.field} />
          <Button title="Send" onPress={() => text.trim() && press(replying, text.trim())} />
        </>
      )}
      {result ? <Note>{result}</Note> : null}
    </View>
  );
}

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
            <Entry
              packageName={n.packageName}
              head={`${n.appName ?? n.packageName} · ${whenText(n.postTime, now)}`}
              title={n.title}
              text={n.text}
              onPress={() => {
                if (LauncherKit?.openNotification?.(n.key)) onOpened();
              }}
            />
            {n.clearable && (
              <Pressable accessibilityRole="button" accessibilityLabel={`Clear ${n.title}`} hitSlop={10} onPress={() => clear([n])}>
                <Ionicons name="close" size={20} color={INK} />
              </Pressable>
            )}
          </View>
          <Actions n={n} onSnoozed={() => setCleared((before) => [...before, id(n)])} />
        </Card>
      ))}
      {shown.some((n) => n.clearable) && <Button title="Clear all" quiet onPress={() => clear(shown.filter((n) => n.clearable))} />}
    </>
  );
}

/** The launcher's own Notification Center and Control Center, pulled down over the home screen. */
export function Panel({ kind: opened, onClose }: { kind: PanelKind; onClose: () => void }) {
  // A swipe across moves between the two: right from notifications to controls, left from controls back.
  const [kind, setKind] = useState(opened);
  const [from, setFrom] = useState(opened);
  if (opened !== from) {
    setFrom(opened);
    setKind(opened);
  }
  const [swipe] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => isAcross(g.dx, g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_, g) => setKind((now) => swipedTo(now, g.dx)),
    }),
  );
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [anim] = useState(() => new Animated.Value(0));
  const [tab, setTab] = useState<(typeof TABS)[number]>('now');
  useEffect(() => slide(anim, 1), [anim]);
  if (!controlCenter) return null;
  return (
    <Animated.View
      {...swipe.panHandlers}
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
});
