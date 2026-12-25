import Ionicons from '@expo/vector-icons/Ionicons';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Animated, PanResponder, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { INK, PAGE, styles as ui } from '../components/help/ui';
import { slide } from '../design/slide';
import { Text } from '../design/systemFont';
import { space } from '../design/tokens';
import { useMinute } from '../hooks/useMinute';
import { useNotifications } from '../hooks/useNotifications';
import { openAndroidPanel } from '../systemPanels';
import { Controls } from './Controls';
import { History } from './History';
import { controlCenter } from './native';
import { Now } from './Now';
import { Button } from './parts';

export type PanelKind = 'notifications' | 'controls';

const TITLES: Record<PanelKind, string> = { notifications: 'Notifications', controls: 'Controls' };
/** A clearly sideways drag. A slider being dragged keeps the finger: it refuses to hand it over. */
export const isAcross = (dx: number, dy: number) => Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy) * 2;

export function swipedTo(now: PanelKind, dx: number): PanelKind {
  if (now === 'notifications' && dx > 60) return 'controls';
  if (now === 'controls' && dx < -60) return 'notifications';
  return now;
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
  // Notifications: what is there now, or the history. Controls: the search.
  const [history, setHistory] = useState(false);
  const [searching, setSearching] = useState(false);
  const items = useNotifications(kind === 'notifications');
  // How many the list shows: without those cleared from it.
  const [count, setCount] = useState<number | null>(null);
  const now = useMinute();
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
      <View style={[ui.header, styles.header, { paddingTop: insets.top + 10 }]}>
        <View style={styles.fill}>
          <Text style={styles.small}>
            {kind === 'controls' ? new Date(now).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }) : `${count ?? items.length} new`}
          </Text>
          <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={styles.title}>
            {TITLES[kind]}
          </Text>
        </View>
        {kind === 'controls' ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Search" onPress={() => setSearching(!searching)} style={ui.back}>
            <Ionicons name="search" size={20} color={INK} />
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel={history ? 'Show current' : 'Show history'} onPress={() => setHistory(!history)} style={ui.back}>
            <Ionicons name={history ? 'notifications' : 'time'} size={20} color={INK} />
          </Pressable>
        )}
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
          <Controls cc={controlCenter} searching={searching} onSearched={() => setSearching(false)} onClose={onClose} />
        ) : history ? (
          <History cc={controlCenter} />
        ) : (
          <Now items={items} onOpened={onClose} onCount={setCount} />
        )}
        <Button title="Android’s own panel" quiet onPress={() => openAndroidPanel(kind === 'controls')} />
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { alignItems: 'flex-end', gap: space.sm },
  small: { color: '#6B6B70', fontSize: 12 },
  title: { color: INK, fontSize: 30, fontWeight: '800' },
});
