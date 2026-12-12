import { useEffect, useState, type ReactNode } from 'react';
import {
  PanResponder,
  StyleSheet,
  View,
  type GestureResponderHandlers,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { claimTouch } from '../hooks/usePanelSwitch';

type Orientation = 'horizontal' | 'vertical';

type Callbacks = {
  onChange: (value: number) => void;
  onEnd: () => void;
};

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** Drag state kept outside rendering so the gesture handlers stay stable. */
class SliderGesture {
  readonly handlers: GestureResponderHandlers;
  private width = 1;
  private height = 1;
  private orientation: Orientation = 'horizontal';
  private start = 0;
  private callbacks: Callbacks = { onChange: () => {}, onEnd: () => {} };

  constructor() {
    this.handlers = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      // Keep the drag even if it wanders (don't let the sheet take it).
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        claimTouch();
        const { locationX, locationY } = e.nativeEvent;
        this.start = clamp(
          this.orientation === 'horizontal' ? locationX / this.width : 1 - locationY / this.height,
        );
        this.callbacks.onChange(this.start);
      },
      onPanResponderMove: (_, g) =>
        this.callbacks.onChange(
          clamp(
            this.orientation === 'horizontal' ? this.start + g.dx / this.width : this.start - g.dy / this.height,
          ),
        ),
      onPanResponderRelease: () => this.callbacks.onEnd(),
      onPanResponderTerminate: () => this.callbacks.onEnd(),
    }).panHandlers;
  }

  setLayout(width: number, height: number, orientation: Orientation) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.orientation = orientation;
  }

  setCallbacks(callbacks: Callbacks) {
    this.callbacks = callbacks;
  }
}

/**
 * A slider (0..1) in the style of a phone control centre: the whole track is
 * the touch target and fills from the left (horizontal) or bottom (vertical).
 * `icon` gets the shown value so it can change with it.
 */
export function Slider({
  value,
  onChange,
  onEnd,
  icon,
  accessibilityLabel,
  orientation = 'horizontal',
  trackColor,
  fillColor,
  style,
}: {
  value: number;
  onChange: (value: number) => void;
  onEnd?: () => void;
  icon: (shown: number) => ReactNode;
  accessibilityLabel: string;
  orientation?: Orientation;
  trackColor: string;
  fillColor: string;
  style?: StyleProp<ViewStyle>;
}) {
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
  const vertical = orientation === 'vertical';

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
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        gesture.setLayout(width, height, orientation);
      }}
      style={[styles.track, { backgroundColor: trackColor }, style]}
      {...gesture.handlers}
    >
      <View
        pointerEvents="none"
        style={[
          vertical ? styles.fillVertical : styles.fillHorizontal,
          vertical ? { height: `${shown * 100}%` } : { width: `${shown * 100}%` },
          { backgroundColor: fillColor },
        ]}
      />
      <View pointerEvents="none" style={vertical ? styles.iconVertical : styles.iconHorizontal}>
        {icon(shown)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { overflow: 'hidden' },
  fillHorizontal: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  fillVertical: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  iconHorizontal: { position: 'absolute', left: 16, top: 0, bottom: 0, justifyContent: 'center' },
  iconVertical: { position: 'absolute', left: 0, right: 0, bottom: 18, alignItems: 'center' },
});
