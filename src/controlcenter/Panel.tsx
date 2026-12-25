import Ionicons from '@expo/vector-icons/Ionicons';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { Animated, Image, PanResponder, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { INK, PAGE, styles as ui } from '../components/help/ui';
import { slide } from '../design/slide';
import { Text } from '../design/systemFont';
import { space } from '../design/tokens';
import { useNotifications } from '../hooks/useNotifications';
import { Controls } from './Controls';
import { History } from './History';
import { controlCenter } from './native';
import { Now } from './Now';
import { useStepBack } from './useStepBack';

// The colours of the pictures the owner chose, one for each centre.
const BACKGROUNDS = {
  controls: require('../../assets/control-background.jpg') as number,
  notifications: require('../../assets/notification-background.jpg') as number,
};

export type PanelKind = 'notifications' | 'controls';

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
  const { width, height } = useWindowDimensions();
  const [anim] = useState(() => new Animated.Value(0));
  // Notifications: what is there now, or the history.
  const [history, setHistory] = useState(false);
  const leaveHistory = useCallback(() => setHistory(false), []);
  // Only while History is what is on show: a swipe to Control Center leaves it behind.
  useStepBack(history && kind === 'notifications', leaveHistory);
  const items = useNotifications(kind === 'notifications');
  useEffect(() => slide(anim, 1), [anim]);
  const glass = kind === 'controls' || !history;
  if (!controlCenter) return null;
  return (
    <Animated.View
      {...swipe.panHandlers}
      style={[
        StyleSheet.absoluteFill,
        {
          backgroundColor: glass ? '#13293C' : PAGE,
          opacity: anim,
          transform: [
            opened === 'notifications'
              ? { translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [-width, 0] }) }
              : { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-height * 0.12, 0] }) },
          ],
        },
      ]}
    >
      {glass ? (
        <>
          <StatusBar style="light" />
          <Image source={BACKGROUNDS[kind]} resizeMode="cover" style={[StyleSheet.absoluteFill, styles.background]} />
        </>
      ) : (
        <>
          <StatusBar style="dark" />
          <View style={[ui.header, styles.header, { paddingTop: insets.top + 10 }]}>
            <View style={styles.fill}>
              <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={styles.title}>
                History
              </Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Show current" onPress={() => setHistory(false)} style={ui.back}>
              <Ionicons name="notifications" size={20} color={INK} />
            </Pressable>
          </View>
        </>
      )}
      <ScrollView
        style={styles.fill}
        contentContainerStyle={[ui.content, glass && { paddingTop: insets.top + 10 }, { paddingBottom: insets.bottom + 32 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {kind === 'controls' ? (
          <Controls cc={controlCenter} onClose={onClose} />
        ) : history ? (
          <History cc={controlCenter} />
        ) : (
          <Now items={items} onOpened={onClose} onHistory={() => setHistory(true)} />
        )}
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { alignItems: 'flex-end', gap: space.sm },
  background: { width: '100%', height: '100%' },
  title: { color: INK, fontSize: 30, fontWeight: '800' },
});
