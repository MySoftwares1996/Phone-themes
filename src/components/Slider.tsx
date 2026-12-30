import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  PanResponder,
  StyleSheet,
  View,
  type ColorValue,
  type GestureResponderHandlers,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { LinearGradient } from 'expo-linear-gradient';

import { feel } from '../design/feel';
import { Text } from '../design/systemFont';
import { useGive } from '../design/useGive';

type Orientation = 'horizontal' | 'vertical';

type Callbacks = {
  onChange: (value: number) => void;
  onEnd: () => void;
  /** The finger lies on it. */
  onGrip?: () => void;
  /** Touch and hold without moving. When given, a plain tap sets the value on release, not on touch. */
  onLongPress?: () => void;
};

/** How wide the slim one's knob is. */
const KNOB = 28;
const HOLD_MS = 420;
/** How far a finger may drift and still count as holding still. */
const STILL_PX = 8;
/** How far to the side counts as moving the slim one, before the page could take the finger for scrolling. */
const SIDEWAYS = 5;

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** The slider under the finger. */
let mine: SliderGesture | null = null;
/** A slider has the finger and keeps it: the page round it does not ask for it then. */
export const sliding = () => mine?.keeps() ?? false;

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
  /** The finger has not lain still: this is neither a tap nor a hold. */
  private strayed = false;
  /** The slim one stands on pages that scroll: only a sideways drag moves it, from where it is, and a tap does nothing. */
  private slim = false;
  private now = 0;
  private from = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.handlers = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => !this.keeps(),
      onShouldBlockNativeResponder: () => !this.slim,
      onPanResponderGrant: (e) => {
        mine = this;
        this.callbacks.onGrip?.();
        if (this.slim) {
          this.start = this.now;
          this.moved = false;
          this.held = false;
          return;
        }
        const { locationX, locationY } = e.nativeEvent;
        this.start = clamp(
          this.orientation === 'horizontal' ? locationX / this.width : 1 - locationY / this.height,
        );
        this.moved = false;
        this.held = false;
        this.strayed = false;
        clearTimeout(this.timer);
        if (this.callbacks.onLongPress) {
          // Wait to see whether this is a hold (opens the options) or a drag (changes the value).
          this.timer = setTimeout(() => {
            if (this.moved || this.strayed) return;
            this.held = true;
            this.callbacks.onLongPress?.();
          }, HOLD_MS);
        } else {
          this.callbacks.onChange(this.start);
        }
      },
      onPanResponderMove: (_, g) => {
        if (this.held) return;
        if (this.slim) {
          if (!this.moved) {
            if (Math.abs(g.dx) < SIDEWAYS || Math.abs(g.dx) < Math.abs(g.dy)) return;
            this.moved = true;
            // It goes on from where the finger was taken for a drag, not from where a busy phone first told of it: after a quick
            // pull that was a good way on, and the knob stayed behind by as much.
            this.from = Math.sign(g.dx) * SIDEWAYS;
          }
          this.callbacks.onChange(clamp(this.start + (g.dx - this.from) / Math.max(1, this.width - KNOB)));
          return;
        }
        if (this.callbacks.onLongPress && !this.moved) {
          if (Math.abs(g.dx) < STILL_PX && Math.abs(g.dy) < STILL_PX) return;
          this.strayed = true;
          clearTimeout(this.timer);
          // Only a drag along the bar moves it.
          if (Math.abs(this.orientation === 'horizontal' ? g.dx : g.dy) < STILL_PX) return;
          this.moved = true;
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

  /**
   * Keep the drag even if it wanders (don't let the sheet take it). An upright bar that has not been moved yet lets a swipe
   * across it go on to the page.
   */
  keeps() {
    return this.moved || !(this.slim || (this.orientation === 'vertical' && !!this.callbacks.onLongPress && !this.held));
  }

  /** Off the screen, or let go. */
  leave() {
    clearTimeout(this.timer);
    if (mine === this) mine = null;
  }

  private finish(released: boolean) {
    this.leave();
    // A quick tap: set the value where it was touched.
    if (released && this.callbacks.onLongPress && !this.moved && !this.held && !this.strayed) this.callbacks.onChange(this.start);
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

  setSlim(slim: boolean, now: number) {
    this.slim = slim;
    this.now = now;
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
  valueColor = '#FFFFFF',
  gloss,
  slim,
}: {
  value: number;
  onChange: (value: number) => void;
  onEnd?: () => void;
  /** Touch and hold without moving (optional). */
  onLongPress?: () => void;
  icon?: (shown: number) => ReactNode;
  /** While dragging, the value as a percentage at the far end of the track. */
  showValue?: boolean;
  /** The percentage's colour on the empty track. */
  valueColor?: ColorValue;
  /** Glass track with a lit edge and a glossy fill (the control centre). */
  gloss?: boolean;
  /** A thin line with a round knob on it, as in an iPhone's settings; the space around it takes the touch too. */
  slim?: boolean;
  accessibilityLabel: string;
  orientation?: Orientation;
  trackColor: ColorValue;
  fillColor: ColorValue;
  style?: StyleProp<ViewStyle>;
}) {
  const [gesture] = useState(() => new SliderGesture());
  const [dragValue, setDragValue] = useState<number | null>(null);
  const step = useRef(-1);
  // Under the finger it swells a little, as a soft thing does.
  const { scale, onPressIn, onPressOut } = useGive(slim ? 1.16 : 1.025);

  useEffect(() => {
    gesture.setCallbacks({
      onGrip: () => onPressIn(),
      onChange: (v) => {
        // A light tick at every tenth of the way, as the iPhone's sliders give.
        const tenth = Math.round(clamp(v) * 10);
        if (step.current !== -1 && tenth !== step.current) feel('tick');
        step.current = tenth;
        setDragValue(v);
        onChange(v);
      },
      onEnd: () => {
        step.current = -1;
        setDragValue(null);
        onPressOut();
        onEnd?.();
      },
      onLongPress,
    });
  }, [gesture, onChange, onEnd, onLongPress, onPressIn, onPressOut]);

  const shown = dragValue ?? clamp(value);
  const vertical = orientation === 'vertical';
  useEffect(() => gesture.setSlim(!!slim, shown), [gesture, slim, shown]);
  useEffect(() => () => gesture.leave(), [gesture]);

  return (
    <Animated.View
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
      style={slim ? [styles.slim, style] : [styles.track, { backgroundColor: trackColor }, style, { transform: [{ scale }] }]}
      {...gesture.handlers}
    >
      {slim && (
        <View pointerEvents="none" style={styles.way}>
          <View style={[styles.line, { backgroundColor: trackColor }]}>
            <View style={[styles.lineFill, { width: `${shown * 100}%`, backgroundColor: fillColor }]} />
          </View>
          <Animated.View style={[styles.knob, { left: `${shown * 100}%`, transform: [{ scale }] }]} />
        </View>
      )}
      {gloss && (
        <LinearGradient pointerEvents="none" colors={['rgba(255,255,255,0.14)', 'rgba(255,255,255,0.03)']} style={StyleSheet.absoluteFill} />
      )}
      {!slim && <View
        pointerEvents="none"
        style={[
          vertical ? styles.fillVertical : styles.fillHorizontal,
          vertical ? { height: `${shown * 100}%` } : { width: `${shown * 100}%` },
          { backgroundColor: fillColor },
          gloss && styles.fillEdge,
        ]}
      >
        {gloss && <LinearGradient colors={['#FFFFFF', '#E6EAF1']} style={StyleSheet.absoluteFill} />}
      </View>}
      {gloss && <View pointerEvents="none" style={styles.edge} />}
      {icon && (
        <View pointerEvents="none" style={vertical ? styles.iconVertical : styles.iconHorizontal}>
          {icon(shown)}
        </View>
      )}
      {showValue && dragValue != null && (
        <View pointerEvents="none" style={vertical ? styles.valueVertical : styles.valueHorizontal}>
          <Text style={[styles.value, { color: shown > (vertical ? 0.85 : 0.8) ? '#FFFFFF' : valueColor }]}>{Math.round(shown * 100)}%</Text>
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  track: { overflow: 'hidden' },
  slim: { height: 48, justifyContent: 'center' },
  // Half a knob in from each side, so that it stays on the line's ends.
  way: { marginHorizontal: KNOB / 2, height: KNOB, justifyContent: 'center' },
  line: { height: 6, borderRadius: 3, marginHorizontal: -KNOB / 2, overflow: 'hidden' },
  lineFill: { height: 6 },
  knob: { position: 'absolute', width: KNOB, height: KNOB, borderRadius: KNOB / 2, marginLeft: -KNOB / 2, backgroundColor: '#FFFFFF', boxShadow: '0px 2px 8px rgba(0,0,0,0.22), 0px 0px 1px rgba(0,0,0,0.2)' },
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
