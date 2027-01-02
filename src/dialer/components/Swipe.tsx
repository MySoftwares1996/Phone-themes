import React, {useEffect, useRef, useState} from 'react';
import { Animated, View, useWindowDimensions } from 'react-native';
import { dragging } from '../../design/dragging';
import { feel } from '../../design/feel';
import { SoftPressable as Pressable } from '../../design/SoftPressable';
import {Text} from '../../design/systemFont';
import {Icon, IconName} from './Icon';

export interface SwipeAction {
  /** A sign of the phone app's own set, or drawn by whoever asks. */
  icon: IconName | React.ReactElement;
  label: string;
  color: string;
  onPress: () => void;
}

const BUTTON = 78;
/** How tall a round button is. */
const PILL = 54;

// Only one row stays open at a time, like iOS Mail.
let openRow: {close: () => void} | null = null;

/**
 * Swipe a row right for its main action, left to reveal buttons. The main action needs a deliberate swipe (about
 * 40% of the row) and runs once the row has slid open. A mostly vertical drag is left to the list to scroll.
 */
export function SwipeRow({
  children, enabled = true, start, end, radius = 0, round = false,
}: {
  children: React.ReactNode; enabled?: boolean; start?: SwipeAction; end?: SwipeAction[]; radius?: number;
  /** The buttons as pills of their own, without words. */
  round?: boolean;
}) {
  const {width} = useWindowDimensions();
  const x = useRef(new Animated.Value(0)).current;
  const rest = useRef(0); // where the row sits when no finger is on it: 0, or minus the buttons' width
  // The action icons are SVGs: build them only while a swipe is under way, so idle rows stay cheap to scroll.
  const [armed, setArmed] = useState(false);
  const endWidth = end ? end.length * BUTTON : 0;
  const latest = useRef({start, endWidth, width});
  latest.current = {start, endWidth, width};

  const row = useRef<{settle: (to: number, then?: () => void) => void; close: () => void} | null>(null);
  if (!row.current) {
    const me = {
      settle: (to: number, then?: () => void) => {
        rest.current = to;
        Animated.spring(x, {toValue: to, useNativeDriver: true, speed: 18, bounciness: 0}).start(({finished}) => {
          if (finished && to === 0) setArmed(false);
          if (finished) then?.();
        });
      },
      close: () => me.settle(0),
    };
    row.current = me;
  }

  // Forget this row if it goes away while open (deleted, filtered out, list re-rendered).
  useEffect(() => () => {
    if (openRow === row.current) openRow = null;
  }, []);

  const pan = useRef(
    (() => {
      const at = (dx: number) => {
        const {start: s, endWidth: w, width: full} = latest.current;
        return Math.max(-w, Math.min(s ? full : 0, rest.current + dx));
      };
      // Past this the main action is meant; short of it the row springs back.
      const threshold = () => Math.max(110, (latest.current.width - 32) * 0.4);
      const sideways = (dx: number, dy: number) => Math.abs(dx) > 18 && Math.abs(dx) > Math.abs(dy) * 1.5;
      const release = (dx: number) => {
        const me = row.current!;
        const to = at(dx);
        const {start: s, endWidth: w, width: full} = latest.current;
        if (s && to >= threshold()) {
          Animated.timing(x, {toValue: full, duration: 130, useNativeDriver: true}).start(() => {
            s.onPress();
            me.close();
          });
        } else if (w > 0 && (rest.current < 0 ? to < -w + 48 : to < -48)) {
          me.settle(-w);
        } else {
          me.close();
        }
      };
      return dragging({
        // Capture: the row's own buttons must not keep a finger that is clearly swiping.
        onMoveShouldSetPanResponderCapture: (_e, g) => sideways(g.dx, g.dy),
        onPanResponderGrant: () => {
          setArmed(true);
          if (openRow && openRow !== row.current) openRow.close();
          openRow = row.current;
        },
        onPanResponderMove: (_e, g) => x.setValue(at(g.dx)),
        onPanResponderRelease: (_e, g) => {
          if (latest.current.start && at(g.dx) >= threshold()) feel('past');
          release(g.dx);
        },
        onPanResponderTerminate: () => row.current!.close(),
        onPanResponderTerminationRequest: () => false,
      });
    })(),
  ).current;

  if (!enabled) return <>{children}</>;
  return (
    <View style={{borderRadius: radius, overflow: 'hidden'}}>
      {armed && start && round ? (
        // A drop that follows the row: round at both ends, and as long as the way the finger has gone.
        <View pointerEvents="none" style={{position: 'absolute', top: 0, bottom: 0, left: 12, right: 12, justifyContent: 'center'}}>
          <View style={{height: PILL, borderRadius: PILL / 2, overflow: 'hidden', justifyContent: 'center'}}>
            <Animated.View style={{position: 'absolute', top: 0, bottom: 0, left: 0, width: width - 24, borderRadius: PILL / 2, backgroundColor: start.color, transform: [{translateX: x.interpolate({inputRange: [0, width], outputRange: [-width, 0]})}]}} />
            <Animated.View style={{width: 68, alignItems: 'center', opacity: x.interpolate({inputRange: [30, 76], outputRange: [0, 1], extrapolate: 'clamp'}), transform: [{scale: x.interpolate({inputRange: [30, 84, 160], outputRange: [0.5, 1, 1.15], extrapolate: 'clamp'})}]}}>
              {typeof start.icon === 'string' ? <Icon name={start.icon} size={24} color="#fff" /> : start.icon}
            </Animated.View>
          </View>
        </View>
      ) : armed && start ? (
        <Animated.View
          style={{
            position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: start.color, justifyContent: 'center', paddingLeft: 26,
            opacity: x.interpolate({inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp'}),
          }}>
          <Animated.View style={{flexDirection: 'row', alignItems: 'center', transform: [{scale: x.interpolate({inputRange: [0, 90, 160], outputRange: [0.6, 1, 1.12], extrapolate: 'clamp'})}]}}>
            {typeof start.icon === 'string' ? <Icon name={start.icon} size={24} color="#fff" /> : start.icon}
            <Text style={{color: '#fff', fontWeight: '700', fontSize: 15, marginLeft: 8}}>{start.label}</Text>
          </Animated.View>
        </Animated.View>
      ) : null}
      {armed && end && end.length ? (
        <Animated.View
          style={{
            position: 'absolute', top: 0, bottom: 0, right: 0, width: endWidth, flexDirection: 'row',
            opacity: x.interpolate({inputRange: [-1, 0], outputRange: [1, 0], extrapolate: 'clamp'}),
          }}>
          {end.map(a => (
            <Pressable
              key={a.label}
              accessibilityRole="button"
              accessibilityLabel={a.label}
              onPress={() => {
                row.current!.close();
                a.onPress();
              }}
              style={[{flex: 1, backgroundColor: a.color, alignItems: 'center', justifyContent: 'center', borderRadius: 0}, round && {marginHorizontal: 5, borderRadius: PILL / 2, height: PILL, alignSelf: 'center'}]}>
              {typeof a.icon === 'string' ? <Icon name={a.icon} size={round ? 24 : 22} color="#fff" /> : a.icon}
              {round ? null : <Text style={{color: '#fff', fontSize: 13, fontWeight: '600', marginTop: 3}}>{a.label}</Text>}
            </Pressable>
          ))}
        </Animated.View>
      ) : null}
      <Animated.View {...pan.panHandlers} style={{transform: [{translateX: x}]}}>
        {children}
      </Animated.View>
    </View>
  );
}
