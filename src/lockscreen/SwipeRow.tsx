import { useEffect, useState, type ReactNode } from 'react';
import { Animated, PanResponder, StyleSheet, useWindowDimensions, View, type GestureResponderHandlers } from 'react-native';

import { Text } from '../design/systemFont';

const FAR = 90;

type Latest = { onClear?: () => boolean; onOpen: () => void; width: number };

/**
 * One responder for the card's whole life: a new one in the middle of a drag (a notification arriving, the minute
 * turning) forgets how far the finger has moved. It calls the newest handlers it has been given.
 */
class Swipe {
  private latest: Latest = { onOpen: () => {}, width: 0 };
  readonly handlers: GestureResponderHandlers;

  constructor(x: Animated.Value) {
    const back = () => Animated.spring(x, { toValue: 0, useNativeDriver: true }).start();
    this.handlers = PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > 2 * Math.abs(g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => x.setValue(g.dx < 0 && !this.latest.onClear ? g.dx * 0.15 : g.dx),
      onPanResponderTerminate: back,
      onPanResponderRelease: (_, g) => {
        if (g.dx < -FAR && this.latest.onClear?.()) {
          // The card leaves when the list updates; should Android keep the notification, it comes back.
          Animated.sequence([
            Animated.timing(x, { toValue: -this.latest.width, duration: 150, useNativeDriver: true }),
            Animated.timing(x, { toValue: 0, duration: 0, delay: 900, useNativeDriver: true }),
          ]).start();
          return;
        }
        if (g.dx > FAR) this.latest.onOpen();
        back();
      },
    }).panHandlers;
  }

  use(latest: Latest) {
    this.latest = latest;
  }
}

/**
 * A card swiped sideways: left clears it, right opens it. Only a mostly sideways drag counts, so a swipe up still
 * opens the phone. Without `onClear` (a notification Android will not clear) the card only gives a little to the left.
 */
export function SwipeRow({
  children,
  onClear,
  onOpen,
  onPress,
  clearLabel = 'Clear',
}: {
  children: ReactNode;
  onClear?: () => boolean;
  onOpen: () => void;
  /** What a double tap does with a screen reader; touch goes to the card itself. */
  onPress?: () => void;
  clearLabel?: string;
}) {
  const { width } = useWindowDimensions();
  const [x] = useState(() => new Animated.Value(0));
  const [gesture] = useState(() => new Swipe(x));
  useEffect(() => gesture.use({ onClear, onOpen, width }));
  const seen = (side: 1 | -1) => x.interpolate({ inputRange: side === 1 ? [0, 24] : [-24, 0], outputRange: side === 1 ? [0, 1] : [1, 0], extrapolate: 'clamp' });
  return (
    <View>
      <Animated.View style={[styles.behind, styles.open, { opacity: seen(1) }]}>
        <Text style={styles.word}>Open</Text>
      </Animated.View>
      {onClear && (
        <Animated.View style={[styles.behind, styles.clear, { opacity: seen(-1) }]}>
          <Text style={styles.word}>{clearLabel}</Text>
        </Animated.View>
      )}
      <Animated.View
        {...gesture.handlers}
        accessible
        accessibilityActions={[{ name: 'open', label: 'Open' }, ...(onClear ? [{ name: 'clear', label: clearLabel }] : [])]}
        onAccessibilityTap={onPress}
        onAccessibilityAction={(e) => (e.nativeEvent.actionName === 'clear' ? onClear?.() : onOpen())}
        style={{ transform: [{ translateX: x }] }}
      >
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  behind: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 20, justifyContent: 'center', paddingHorizontal: 22 },
  open: { backgroundColor: '#3B82F6', alignItems: 'flex-start' },
  clear: { backgroundColor: '#E5484D', alignItems: 'flex-end' },
  word: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
