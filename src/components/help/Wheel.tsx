import { useMemo, useRef, useState } from 'react';
import { Animated, FlatList, Pressable, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { LauncherKit } from '../../../modules/launcher-kit';
import { Text } from '../../design/systemFont';
import { themed } from '../../pixel/md';
import { FILL, INK } from './ui';

const ROW = 40;
const FADE = [-2, -1, 0, 1, 2];

function Name({ i, y, name, onPress }: { i: number; y: Animated.Value; name: string; onPress: () => void }) {
  const look = useMemo(() => {
    const inputRange = FADE.map((d) => (i + d) * ROW);
    return {
      opacity: y.interpolate({ inputRange, outputRange: [0.18, 0.45, 1, 0.45, 0.18], extrapolate: 'clamp' }),
      transform: [{ scale: y.interpolate({ inputRange, outputRange: [0.86, 0.93, 1, 0.93, 0.86], extrapolate: 'clamp' }) }],
    };
  }, [i, y]);
  return (
    <Pressable onPress={onPress} importantForAccessibility="no">
      <Animated.View style={[styles.row, look]}>
        <Text numberOfLines={1} style={styles.name}>{name}</Text>
      </Animated.View>
    </Pressable>
  );
}

/** One wheel to turn, as on an iPhone: the name in the middle is the one chosen. */
export function Wheel({ label, count, at, show, onChange, wide }: {
  label: string;
  count: number;
  at: number;
  show: (i: number) => string;
  onChange: (i: number) => void;
  /** Takes the room of two. */
  wide?: boolean;
}) {
  const [y] = useState(() => new Animated.Value(at * ROW));
  const [start] = useState(at);
  const list = useRef<FlatList<number>>(null);
  const names = useMemo(() => Array.from({ length: count }, (_, i) => i), [count]);
  const choose = (i: number) => {
    const next = Math.min(count - 1, Math.max(0, i));
    if (next === at) return;
    LauncherKit?.haptic?.();
    onChange(next);
  };
  const goTo = (i: number) => {
    if (i < 0 || i >= count) return;
    list.current?.scrollToOffset({ offset: i * ROW, animated: true });
    choose(i);
  };
  const settled = (e: NativeSyntheticEvent<NativeScrollEvent>) => choose(Math.round(e.nativeEvent.contentOffset.y / ROW));
  return (
    <View
      style={[styles.wheel, wide && styles.wide]}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: show(at) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => goTo(at + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
    >
      <Animated.FlatList
        ref={list}
        data={names}
        keyExtractor={String}
        getItemLayout={(_, index) => ({ length: ROW, offset: ROW * index, index })}
        initialScrollIndex={start}
        initialNumToRender={7}
        windowSize={5}
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        overScrollMode="never"
        snapToInterval={ROW}
        decelerationRate="fast"
        contentContainerStyle={styles.ends}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y } } }], { useNativeDriver: true })}
        onScrollEndDrag={(e) => {
          // Let go right on a name: nothing rolls on, so nothing else says it has stopped.
          if (Math.abs(e.nativeEvent.contentOffset.y % ROW) < 1) settled(e);
        }}
        onMomentumScrollEnd={settled}
        renderItem={({ item }) => <Name i={item} y={y} name={show(item)} onPress={() => goTo(item)} />}
      />
    </View>
  );
}

/** Wheels side by side, with the light band across the middle. */
export function Wheels({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.wheels}>
      <View pointerEvents="none" style={styles.band} />
      {children}
    </View>
  );
}

const styles = themed(() => ({
  wheels: { flexDirection: 'row', height: ROW * 5, marginVertical: 8 },
  band: { position: 'absolute', left: 0, right: 0, top: ROW * 2, height: ROW, borderRadius: 14, backgroundColor: FILL },
  wheel: { flex: 1 },
  wide: { flex: 2.2 },
  ends: { paddingVertical: ROW * 2 },
  row: { height: ROW, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  name: { color: INK, fontSize: 19 },
}));
