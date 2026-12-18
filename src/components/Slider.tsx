import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  PanResponder,
  StyleSheet,
  Text,
  View,
  type ColorValue,
  type GestureResponderHandlers,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { LinearGradient } from 'expo-linear-gradient';

import { claimTouch } from '../hooks/usePanelSwitch';
import { haptic } from '../haptics';

type Orientation = 'horizontal' | 'vertical';

type Callbacks = {
  onChange: (value: number) => void;
  onEnd: () => void;
  /** Touch and hold without moving. When given, a plain tap sets the value on release, not on touch. */
  onLongPress?: () => void;
};

const HOLD_MS = 420;
/** How far a finger may drift and still count as holding still. */
const STILL_PX = 8;

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** Drag state kept outside rendering so the gesture handlers stay stable. */
class SliderGesture {
  readonly handlers: GestureResponderHandlers;
  private width = 1;
  private height = 1;
  private orientation: Orientation = 'horizontal';
  private start = 0;
  private callbacks: Callbacks = { onChange: () => {}, onEnd: () => {} };
  private moved = false;
  private held = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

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
        this.moved = false;
        this.held = false;
        clearTimeout(this.timer);
        if (this.callbacks.onLongPress) {
          // Wait to see whether this is a hold (opens the options) or a drag (changes the value).
          this.timer = setTimeout(() => {
            if (this.moved) return;
            this.held = true;
            this.callbacks.onLongPress?.();
          }, HOLD_MS);
        } else {
          this.callbacks.onChange(this.start);
        }
      },
      onPanResponderMove: (_, g) => {
        // Again on every move: the panel's sideways-swipe check starts afresh when the touch starts (after the grant
        // above), and a drag to the right on the brightness bar also switched to the notification shade.
        claimTouch();
        if (this.held) return;
        if (this.callbacks.onLongPress && !this.moved) {
          if (Math.abs(g.dx) < STILL_PX && Math.abs(g.dy) < STILL_PX) return;
          this.moved = true;
          clearTimeout(this.timer);
        }
        this.callbacks.onChange(
          clamp(
            this.orientation === 'horizontal' ? this.start + g.dx / this.width : this.start - g.dy / this.height,
          ),
        );
      },
      onPanResponderRelease: () => this.finish(true),
      onPanResponderTerminate: () => this.finish(false),
    }).panHandlers;
  }

  private finish(released: boolean) {
    clearTimeout(this.timer);
    // A quick tap: set the value where it was touched.
    if (released && this.callbacks.onLongPress && !this.moved && !this.held) this.callbacks.onChange(this.start);
    this.callbacks.onEnd();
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
  onLongPress,
  icon,
  accessibilityLabel,
  orientation = 'horizontal',
  trackColor,
  fillColor,
  style,
  showValue,
  gloss,
}: {
  value: number;
  onChange: (value: number) => void;
  onEnd?: () => void;
  /** Touch and hold without moving (optional). */
  onLongPress?: () => void;
  icon: (shown: number) => ReactNode;
  /** While dragging, the value as a percentage at the far end of the track. */
  showValue?: boolean;
  /** Glass track with a lit edge and a glossy fill (the control centre). */
  gloss?: boolean;
  accessibilityLabel: string;
  orientation?: Orientation;
  trackColor: ColorValue;
  fillColor: ColorValue;
  style?: StyleProp<ViewStyle>;
}) {
  const [gesture] = useState(() => new SliderGesture());
  const [dragValue, setDragValue] = useState<number | null>(null);
  const step = useRef(-1);

  useEffect(() => {
    gesture.setCallbacks({
      onChange: (v) => {
        // A light tick at every tenth of the way, as the iPhone's sliders give.
        const tenth = Math.round(clamp(v) * 10);
        if (step.current !== -1 && tenth !== step.current) haptic('select');
        step.current = tenth;
        setDragValue(v);
        onChange(v);
      },
      onEnd: () => {
        step.current = -1;
        setDragValue(null);
        onEnd?.();
      },
      onLongPress,
    });
  }, [gesture, onChange, onEnd, onLongPress]);

  const shown = dragValue ?? clamp(value);
  const vertical = orientation === 'vertical';

  return (
    <View
      accessible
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
      {gloss && (
        <LinearGradient pointerEvents="none" colors={['rgba(255,255,255,0.14)', 'rgba(255,255,255,0.03)']} style={StyleSheet.absoluteFill} />
      )}
      <View
        pointerEvents="none"
        style={[
          vertical ? styles.fillVertical : styles.fillHorizontal,
          vertical ? { height: `${shown * 100}%` } : { width: `${shown * 100}%` },
          { backgroundColor: fillColor },
          gloss && styles.fillEdge,
        ]}
      >
        {gloss && <LinearGradient colors={['#FFFFFF', '#E6EAF1']} style={StyleSheet.absoluteFill} />}
      </View>
      {gloss && <View pointerEvents="none" style={styles.edge} />}
      <View pointerEvents="none" style={vertical ? styles.iconVertical : styles.iconHorizontal}>
        {icon(shown)}
      </View>
      {showValue && dragValue != null && (
        <View pointerEvents="none" style={vertical ? styles.valueVertical : styles.valueHorizontal}>
          <Text style={[styles.value, { color: shown > (vertical ? 0.85 : 0.8) ? '#1C1C1E' : '#FFFFFF' }]}>{Math.round(shown * 100)}%</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { overflow: 'hidden' },
  fillHorizontal: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  fillVertical: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  iconHorizontal: { position: 'absolute', left: 16, top: 0, bottom: 0, justifyContent: 'center' },
  iconVertical: { position: 'absolute', left: 0, right: 0, bottom: 18, alignItems: 'center' },
  valueVertical: { position: 'absolute', left: 0, right: 0, top: 14, alignItems: 'center' },
  valueHorizontal: { position: 'absolute', right: 16, top: 0, bottom: 0, justifyContent: 'center' },
  value: { fontSize: 14, fontWeight: '700' },
  fillEdge: { overflow: 'hidden', boxShadow: '0px -1px 0px rgba(255,255,255,0.9)' },
  edge: { position: 'absolute', top: 0, left: '22%', right: '22%', height: 1, backgroundColor: 'rgba(255,255,255,0.4)' },
});
