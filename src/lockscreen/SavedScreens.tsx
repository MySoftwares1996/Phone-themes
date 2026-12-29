import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState, type Ref } from 'react';
import { Animated, View, useWindowDimensions, type ScrollViewInstance, type ViewInstance } from 'react-native';

import { reduceMotion } from '../design/motionPrefs';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { SOFT_SCROLL } from '../design/softScroll';
import { Text } from '../design/systemFont';
import { ACCENT, CARD, DIM, INK, LIFT } from '../components/help/ui';
import { themed } from '../pixel/md';
import { tap } from './clockParts';
import { addScreen, chooseScreen, MAX_SCREENS } from './config';
import { Mini } from './LockEditor';
import { rereadLock, useScreens } from './useLock';

const SCALE = 0.42;
const GAP = 18;

/** Every lock screen made so far, side by side: the one in the middle is the one in use. A tap on it opens the editor. */
export function SavedScreens({ onEdit, small }: { onEdit: () => void; small?: Ref<ViewInstance> }) {
  const { width, height } = useWindowDimensions();
  const { screens, at } = useScreens();
  const list = useRef<ScrollViewInstance>(null);
  const card = { width: width * SCALE, height: height * SCALE };
  const step = card.width + GAP;
  const [x] = useState(() => new Animated.Value(at * step));
  const count = screens.length;
  // A new one, or one fewer: the row glides to the one in use.
  const seen = useRef(count);
  useEffect(() => {
    if (seen.current === count) return;
    seen.current = count;
    list.current?.scrollTo({ x: at * step, animated: !reduceMotion() });
  }, [count, at, step]);
  const use = (index: number) => {
    const i = Math.min(count - 1, Math.max(0, index));
    if (i === at) return;
    tap();
    chooseScreen(i);
    rereadLock();
  };
  const near = (i: number, off: number) => x.interpolate({ inputRange: [(i - 1) * step, i * step, (i + 1) * step], outputRange: [off, 1, off], extrapolate: 'clamp' });
  return (
    <View style={styles.all}>
      <Animated.ScrollView
        ref={list}
        {...SOFT_SCROLL}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ width, alignSelf: 'center' }}
        contentContainerStyle={{ paddingHorizontal: (width - card.width) / 2, paddingVertical: 6, gap: GAP }}
        contentOffset={{ x: at * step, y: 0 }}
        snapToInterval={step}
        decelerationRate="fast"
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x } } }], { useNativeDriver: true })}
        onMomentumScrollEnd={(e) => use(Math.round(e.nativeEvent.contentOffset.x / step))}
      >
        {screens.map((screen, i) => (
          <Animated.View key={i} style={{ transform: [{ scale: near(i, 0.92) }] }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Lock screen ${i + 1}`}
              accessibilityHint={i === at ? 'Opens the editor' : 'Puts it in use'}
              accessibilityState={{ selected: i === at }}
              onPress={() => {
                if (i === at) return onEdit();
                list.current?.scrollTo({ x: i * step, animated: !reduceMotion() });
                use(i);
              }}
            >
              <View ref={i === at ? small : undefined} collapsable={false}>
                <Mini lock={screen} scale={SCALE} />
              </View>
            </Pressable>
          </Animated.View>
        ))}
        {count < MAX_SCREENS && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="New lock screen"
            onPress={() => {
              tap();
              addScreen();
              rereadLock();
            }}
            style={[styles.new, card]}
          >
            <View style={styles.plus}>
              <Ionicons name="add" size={30} color={ACCENT} />
            </View>
            <Text style={styles.newText}>New</Text>
          </Pressable>
        )}
      </Animated.ScrollView>
      {count > 1 && (
        <View style={styles.dots} pointerEvents="none">
          {screens.map((_, i) => (
            <Animated.View key={i} style={[styles.dot, { opacity: near(i, 0.25) }]} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = themed(() => ({
  all: { gap: 12 },
  new: { borderRadius: 44 * SCALE, alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: CARD },
  plus: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: CARD, boxShadow: LIFT },
  newText: { color: DIM, fontSize: 15, fontWeight: '600' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: INK },
}));
