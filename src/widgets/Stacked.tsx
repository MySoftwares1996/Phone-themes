import { memo, useEffect, useState } from 'react';
import { Animated, StyleSheet, View, type GestureResponderHandlers } from 'react-native';

import { dragging } from '../design/dragging';
import { feel } from '../design/feel';
import { reduceMotion } from '../design/motionPrefs';
import { atPace } from '../design/pace';
import { motion } from '../design/tokens';
import { useKept } from '../settings/kept';
import { widgetRadius } from './widgetLayout';
import { inPlace, rightOne } from './stack';
import { holdStack } from './stackTouch';
import { useBattery, useNextEvent, useNowPlaying } from './useWidgetData';
import { WidgetView, type WidgetProps } from './widgets';

const GAP = 8;
/** Turned by hand, it stays so for a while, whatever the moment would bring. */
const STAYS_MS = 10 * 60_000;

/** A widget, or several in one place that a swipe up or down turns to. */
export const Stacked = memo(function Stacked(props: WidgetProps) {
  const all = inPlace(props.widget);
  return all.length < 2 ? <WidgetView {...props} /> : <Turns {...props} all={all} />;
});

/** Turns the place under the finger, outside React. */
class Turner {
  readonly y = new Animated.Value(0);
  readonly handlers: GestureResponderHandlers;
  private at = 0;
  private count = 1;
  private editing = false;
  /** When it was last turned by hand. */
  private turned = 0;
  private step = 0;
  private show: (at: number) => void = () => {};
  private moves: (on: boolean) => void = () => {};

  constructor() {
    this.handlers = dragging({
      onMoveShouldSetPanResponderCapture: (_, g) => !this.editing && Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx) * 1.2,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => this.moves(true),
      onPanResponderMove: (_, g) => {
        const end = (this.at === 0 && g.dy > 0) || (this.at === this.count - 1 && g.dy < 0);
        // Past the last one it only gives a little.
        this.y.setValue(-this.at * this.step + (end ? g.dy * 0.25 : Math.max(-this.step, Math.min(this.step, g.dy))));
      },
      onPanResponderRelease: (_, g) => {
        const by = Math.abs(g.dy) > this.step * 0.3 || Math.abs(g.vy) > 0.3 ? -Math.sign(g.dy) : 0;
        const to = Math.max(0, Math.min(this.count - 1, this.at + by));
        if (to !== this.at) feel('tick');
        this.turned = Date.now();
        this.go(to, g.vy);
      },
      onPanResponderTerminate: () => this.go(this.at),
    }).panHandlers;
  }

  hear(show: (at: number) => void, moves: (on: boolean) => void) {
    this.show = show;
    this.moves = moves;
  }

  /** Another size, or another number in the place: at once where it belongs. */
  fit(step: number, count: number, editing: boolean) {
    this.editing = editing;
    if (step === this.step && count === this.count) return;
    this.step = step;
    this.count = count;
    if (this.at > count - 1) this.show((this.at = count - 1));
    this.y.setValue(-this.at * step);
  }

  go(to: number, velocity = 0) {
    this.at = to;
    this.show(to);
    if (reduceMotion()) {
      this.y.setValue(-to * this.step);
      return this.moves(false);
    }
    this.moves(true);
    Animated.spring(this.y, { toValue: -to * this.step, velocity, overshootClamping: true, ...atPace(motion.sheet), useNativeDriver: true }).start(({ finished }) => finished && this.moves(false));
  }

  /** What the moment asks for. */
  readonly offer = (to: number) => {
    if (to !== this.at && to < this.count && Date.now() - this.turned > STAYS_MS) this.go(to);
  };
}

function Turns({ all, ...props }: WidgetProps & { all: WidgetProps['widget'][] }) {
  const { height, width, active, editing } = props;
  const [at, setAt] = useState(0);
  const [moving, setMoving] = useState(false);
  const [turner] = useState(() => new Turner());
  useEffect(() => {
    turner.hear(setAt, setMoving);
    turner.fit(height + GAP, all.length, !!editing);
  }, [turner, editing, height, all.length]);

  return (
    <View
      {...turner.handlers}
      onTouchStart={() => holdStack(!editing)}
      onTouchEnd={() => holdStack(false)}
      onTouchCancel={() => holdStack(false)}
      style={{ width, height, overflow: 'hidden', borderRadius: widgetRadius(height) }}
    >
      <Right all={all} active={active && !editing} onRight={turner.offer} />
      <Animated.View renderToHardwareTextureAndroid={moving} style={{ gap: GAP, transform: [{ translateY: turner.y }] }}>
        {all.map((w, i) => (
          <View key={w.id} style={{ height }} importantForAccessibility={i === at ? 'auto' : 'no-hide-descendants'} pointerEvents={i === at ? 'auto' : 'none'}>
            <WidgetView {...props} widget={w} active={active && i === at} />
          </View>
        ))}
      </Animated.View>
      <View pointerEvents="none" style={styles.dots}>
        {all.map((w, i) => (
          <View key={w.id} style={[styles.dot, i === at && styles.here]} />
        ))}
      </View>
    </View>
  );
}

/** Settings → Widgets → "Right one first": looks at the moment, only at what the place holds. */
function Right({ all, active, onRight }: { all: WidgetProps['widget'][]; active: boolean; onRight: (to: number) => void }) {
  return useKept('stackRight') === 'off' ? null : <Looks all={all} active={active} onRight={onRight} />;
}

function Looks({ all, active, onRight }: { all: WidgetProps['widget'][]; active: boolean; onRight: (to: number) => void }) {
  const types = all.map((w) => w.type);
  const has = (t: (typeof types)[number]) => active && types.includes(t);
  const { playing } = useNowPlaying(has('music'));
  const battery = useBattery(has('battery'));
  const { state } = useNextEvent(has('calendar'));
  const event = state.kind === 'ready' ? state.event : null;
  const [time, setTime] = useState(() => new Date());
  useEffect(() => {
    if (!active) return;
    const look = () => setTime(new Date());
    const first = setTimeout(look, 0);
    const again = setInterval(look, 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(again);
    };
  }, [active]);
  const to = rightOne(types, {
    hour: time.getHours(),
    playing: !!playing?.playing,
    battery: battery?.batteryLevel ?? null,
    charging: !!battery?.charging,
    eventIn: event && !event.allDay ? Math.max(0, event.begin - time.getTime()) / 60_000 : null,
  });
  useEffect(() => {
    if (active) onRight(to);
  }, [active, to, onRight]);
  return null;
}

const styles = StyleSheet.create({
  dots: { position: 'absolute', right: 4, top: 0, bottom: 0, justifyContent: 'center', gap: 4 },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.35)' },
  here: { backgroundColor: '#FFFFFF' },
});
