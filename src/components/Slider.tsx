import { useEffect, useState, type ReactNode } from 'react';
import { PanResponder, StyleSheet, View, type GestureResponderHandlers } from 'react-native';

import { useTheme } from '../theme/ThemeContext';

type Callbacks = {
  onChange: (value: number) => void;
  onEnd: () => void;
};

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** Drag state kept outside rendering so the gesture handlers stay stable. */
class SliderGesture {
  readonly handlers: GestureResponderHandlers;
  private width = 1;
  private start = 0;
  private callbacks: Callbacks = { onChange: () => {}, onEnd: () => {} };

  constructor() {
    this.handlers = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      // Keep the drag even if it wanders vertically (don't close the sheet).
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        this.start = clamp(e.nativeEvent.locationX / this.width);
        this.callbacks.onChange(this.start);
      },
      onPanResponderMove: (_, g) => this.callbacks.onChange(clamp(this.start + g.dx / this.width)),
      onPanResponderRelease: () => this.callbacks.onEnd(),
      onPanResponderTerminate: () => this.callbacks.onEnd(),
    }).panHandlers;
  }

  setWidth(width: number) {
    this.width = Math.max(1, width);
  }

  setCallbacks(callbacks: Callbacks) {
    this.callbacks = callbacks;
  }
}

/** A large rounded slider (0..1) in the style of a phone control centre. */
export function Slider({
  value,
  onChange,
  onEnd,
  icon,
  accessibilityLabel,
}: {
  value: number;
  onChange: (value: number) => void;
  onEnd?: () => void;
  icon: ReactNode;
  accessibilityLabel: string;
}) {
  const theme = useTheme();
  const [gesture] = useState(() => new SliderGesture());
  const [dragValue, setDragValue] = useState<number | null>(null);

  useEffect(() => {
    gesture.setCallbacks({
      onChange: (v) => {
        setDragValue(v);
        onChange(v);
      },
      onEnd: () => {
        setDragValue(null);
        onEnd?.();
      },
    });
  }, [gesture, onChange, onEnd]);

  const shown = dragValue ?? clamp(value);

  return (
    <View
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(shown * 100) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        const step = e.nativeEvent.actionName === 'increment' ? 0.1 : -0.1;
        onChange(clamp(shown + step));
        onEnd?.();
      }}
      onLayout={(e) => gesture.setWidth(e.nativeEvent.layout.width)}
      style={[styles.track, { backgroundColor: theme.colors.iconBackground }]}
      {...gesture.handlers}
    >
      <View pointerEvents="none" style={[styles.fill, { width: `${shown * 100}%`, backgroundColor: theme.colors.accent }]} />
      <View pointerEvents="none" style={styles.icon}>
        {icon}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 52, borderRadius: 18, overflow: 'hidden', justifyContent: 'center' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  icon: { position: 'absolute', left: 16 },
});
