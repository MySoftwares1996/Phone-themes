import { useEffect, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { reduceMotion } from '../design/motionPrefs';
import { Popup } from '../design/Popup';
import { RESTS_PART, soft } from '../design/soft';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';
import { space, type } from '../design/tokens';
import { ink, themed, useLightScheme } from '../pixel/md';
import type { Lifted } from '../takeOff';

const WIDTH = 256;
const GAP = 14;
const EDGE = 12;
/** A menu is at most this tall; a longer list scrolls. */
const TALLEST = 420;
/** Under the icon if there is this much room, else on the side that has more. */
const ENOUGH = 330;

/** Where a menu goes that belongs to what lies at `place`: under it or over it, never past the edges. */
export function besidePlace(place: Lifted['place'], window: { width: number; height: number }, insets: { top: number; bottom: number }) {
  const [x, y, w, h] = place;
  const under = window.height - insets.bottom - EDGE - (y + h + GAP);
  const over = y - GAP - insets.top - EDGE;
  const down = under >= ENOUGH || under >= over;
  const middle = x + w / 2;
  const left = Math.max(EDGE, Math.min(middle < window.width / 2 ? x - 6 : x + w + 6 - WIDTH, window.width - EDGE - WIDTH));
  return { down, left, width: WIDTH, edge: down ? y + h + GAP : window.height - (y - GAP), tallest: Math.max(120, Math.min(TALLEST, down ? under : over)), from: middle - left };
}

/** The menu of an icon, as on an iPhone: the icon stays in sight and comes up a little, its menu grows out beside it. */
export function Beside({ held, title, onClose, onBack, children }: { held: Lifted; title?: string; onClose: () => void; onBack?: () => void; children: ReactNode }) {
  useLightScheme(); // redraw when the light or dark scheme changes
  const at = besidePlace(held.place, useWindowDimensions(), useSafeAreaInsets());
  const [come] = useState(() => new Animated.Value(reduceMotion() ? 1 : 0));
  useEffect(() => {
    if (!reduceMotion()) Animated.spring(come, { ...soft(15), ...RESTS_PART, toValue: 1 }).start();
  }, [come]);
  const to = (parts: number[], values: number[]) => come.interpolate({ inputRange: parts, outputRange: values, extrapolate: 'clamp' });
  return (
    <Popup animationType="none" onRequestClose={onBack ?? onClose}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, { opacity: come }]} />
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      <Animated.View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        style={[styles.icon, { left: held.place[0], top: held.place[1], width: held.place[2], height: held.place[3], transform: [{ scale: to([0, 1], [1, 1.14]) }] }]}
      >
        {held.node}
      </Animated.View>
      <Animated.View
        style={[
          look.box,
          { left: at.left, width: at.width, maxHeight: at.tallest, transformOrigin: [at.from, at.down ? 0 : '100%', 0] },
          at.down ? { top: at.edge } : { bottom: at.edge },
          { opacity: to([0, 0.35], [0, 1]), transform: [{ scale: to([0, 0.88, 1], [0.35, 1.012, 1]) }] },
        ]}
      >
        {title ? (
          <Text numberOfLines={1} style={look.title}>
            {title}
          </Text>
        ) : null}
        {children}
      </Animated.View>
    </Popup>
  );
}

const styles = StyleSheet.create({
  scrim: { backgroundColor: 'rgba(4,6,14,0.34)' },
  icon: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
});

const look = themed(() => ({
  box: {
    position: 'absolute',
    overflow: 'hidden',
    borderRadius: 28,
    paddingVertical: space.xs,
    backgroundColor: ink.pick('rgba(250,250,253,0.97)', 'rgba(42,43,50,0.97)'),
    boxShadow: `0px 18px 44px rgba(0,0,0,0.3), inset 0px 1px 0px ${ink.pick('rgba(255,255,255,0.9)', 'rgba(255,255,255,0.22)')}`,
  },
  title: { color: ink.muted, ...type.button, fontSize: 13, paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.xs },
}));
