import React, {createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {Animated, Keyboard, NativeScrollEvent, NativeSyntheticEvent, StyleSheet, View} from 'react-native';
import {Fading} from '../../design/Fading';
import {reduceMotion} from '../../design/motionPrefs';
import {RESTS_PART, soft} from '../../design/soft';
import {SoftPressable as Pressable} from '../../design/SoftPressable';
import {Text} from '../../design/systemFont';
import {useTheme} from '../theme';
import {Icon, IconName} from './Icon';
import {Tap} from './Tap';
import {Floating, Grad} from './glass';
import {Badge} from './ui';
import {useFoot} from './insets';

/** The bar over the foot of a page, and how far it stands from the sides and the edge. */
export const BAR_H = 62;
export const BAR_SIDE = 20;
export const BAR_FOOT = 10;
/** Room under the last row of a page, so that it can be scrolled clear of the bar. */
export const useBarSpace = () => useFoot() + BAR_H + BAR_FOOT + 30;
const LENS = BAR_H - 8;

type Scrolled = NativeSyntheticEvent<NativeScrollEvent>;
/** What each page gets from the bar. */
interface BarCtx {
  onScroll?: (e: Scrolled) => void;
  /** The page has buttons of its own at its foot for a while. */
  hide: (on: boolean) => void;
  /** Counts how often this page's own sign was tapped while it was open: it goes to its top. */
  topSeq: number;
}
const BarContext = createContext<BarCtx>({hide: () => {}, topSeq: 0});
export const useBar = () => useContext(BarContext);

export interface BarTab {
  id: number;
  icon: IconName;
  label: string;
  badge?: number;
}

/**
 * Floating glass bar: the pages on one glass, with a lens that glides to the chosen one, and the search on a round glass of its
 * own. While a list is scrolled down, the pages draw together into one round glass with the sign of this page; scrolled up, at
 * the top, or tapped, they are all there again.
 */
export function useGlassBar(tabs: BarTab[], current: number, onSelect: (id: number) => void, onSearch: () => void) {
  const t = useTheme();
  const foot = useFoot() + BAR_FOOT;
  const [small, setSmall] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [tops, setTops] = useState<Record<number, number>>({});
  const [anim] = useState(() => new Animated.Value(0)); // 0 = all pages, 1 = one round glass
  const smallNow = useRef(false);
  const lastY = useRef<Record<number, number>>({});

  const draw = useCallback(
    (to: boolean) => {
      if (smallNow.current === to) return;
      smallNow.current = to;
      setSmall(to);
      if (reduceMotion()) anim.setValue(to ? 1 : 0);
      else Animated.spring(anim, {...soft(15), ...RESTS_PART, toValue: to ? 1 : 0}).start();
    },
    [anim],
  );

  // The bar would ride up on top of the keyboard: gone while typing.
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // Another page always shows them all.
  useEffect(() => draw(false), [current, draw]);

  // One stable value per page, so a bar drawn again never draws the list under it again.
  const ids = tabs.map(tab => tab.id).join();
  const values = useMemo(() => {
    const map: Record<number, BarCtx> = {};
    for (const id of ids.split(',').map(Number)) {
      map[id] = {
        hide: setHidden,
        topSeq: tops[id] ?? 0,
        onScroll: e => {
          const y = e.nativeEvent.contentOffset.y;
          const dy = y - (lastY.current[id] ?? 0);
          lastY.current[id] = y;
          if (y < 40) draw(false);
          else if (dy > 6) draw(true);
          else if (dy < -12) draw(false);
        },
      };
    }
    return map;
  }, [ids, draw, tops]);
  const scope = useCallback((id: number, child: React.ReactNode) => <BarContext.Provider value={values[id]}>{child}</BarContext.Provider>, [values]);

  const pick = useCallback((id: number) => (id === current ? setTops(s => ({...s, [id]: (s[id] ?? 0) + 1})) : onSelect(id)), [current, onSelect]);
  const cur = tabs.find(x => x.id === current) ?? tabs[0];
  const to = (values_: [number, number]) => anim.interpolate({inputRange: [0, 1], outputRange: values_});
  const bar = keyboard ? null : (
    <Fading shown={!hidden} style={{position: 'absolute', left: 0, right: 0, bottom: 0, height: BAR_H + foot + 26}}>
      {/* The rows under the bar fade into the page: below it they stood half cut at the screen's edge. */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Grad from={`${t.bg}00`} mid={`${t.bg}80`} to={t.bg} />
      </View>
      <Animated.View
        pointerEvents={small ? 'none' : 'auto'}
        importantForAccessibility={small ? 'no-hide-descendants' : 'auto'}
        style={{
          position: 'absolute', left: BAR_SIDE, right: BAR_SIDE + BAR_H + 10, bottom: foot, transformOrigin: 'left',
          opacity: anim.interpolate({inputRange: [0, 0.5], outputRange: [1, 0], extrapolate: 'clamp'}), transform: [{scaleX: to([1, 0.4])}, {scaleY: to([1, 0.92])}],
        }}>
        <Pages tabs={tabs} current={current} onSelect={pick} />
      </Animated.View>
      <Animated.View
        pointerEvents={small ? 'auto' : 'none'}
        importantForAccessibility={small ? 'auto' : 'no-hide-descendants'}
        style={{
          position: 'absolute', left: BAR_SIDE, bottom: foot,
          opacity: anim.interpolate({inputRange: [0.35, 0.8], outputRange: [0, 1], extrapolate: 'clamp'}), transform: [{scale: to([1.25, 1])}],
        }}>
        <Tap onPress={() => draw(false)} accessibilityRole="button" accessibilityLabel={`Show tabs (now on ${cur.label})`} scaleTo={0.92}>
          <Floating radius={BAR_H / 2} style={{width: BAR_H, height: BAR_H, alignItems: 'center', justifyContent: 'center'}}>
            <Icon name={cur.icon} size={26} color={t.primary} />
          </Floating>
        </Tap>
      </Animated.View>
      <View style={{position: 'absolute', right: BAR_SIDE, bottom: foot}}>
        <Tap onPress={onSearch} accessibilityRole="button" accessibilityLabel="Search" scaleTo={0.9}>
          <Floating radius={BAR_H / 2} style={{width: BAR_H, height: BAR_H, alignItems: 'center', justifyContent: 'center'}}>
            <Icon name="search" size={25} color={t.text} strokeWidth={2.3} />
          </Floating>
        </Tap>
      </View>
    </Fading>
  );

  return {bar, scope};
}

/** All pages side by side. The lens behind the chosen one grows longer on its way, as a drop does. */
const Pages = memo(function Pages({tabs, current, onSelect}: {tabs: BarTab[]; current: number; onSelect: (id: number) => void}) {
  const t = useTheme();
  const at = Math.max(0, tabs.findIndex(tab => tab.id === current));
  const [width, setWidth] = useState(0);
  const [lens] = useState(() => {
    const [head, tail] = [new Animated.Value(at), new Animated.Value(at)];
    return {head, tail, stretch: Animated.subtract(head, tail).interpolate({inputRange: [-1, 0, 1], outputRange: [1.34, 1, 1.34], extrapolate: 'clamp'})};
  });
  useEffect(() => {
    if (reduceMotion()) return [lens.head, lens.tail].forEach(v => v.setValue(at));
    Animated.parallel([
      Animated.spring(lens.head, {...soft(17), ...RESTS_PART, toValue: at}),
      Animated.spring(lens.tail, {...soft(12), ...RESTS_PART, toValue: at}),
    ]).start();
  }, [at, lens]);
  const cell = width > 0 ? (width - 8) / tabs.length : 0;
  const end = Math.max(1, tabs.length - 1);
  return (
    <Floating radius={BAR_H / 2} onLayout={e => setWidth(e.nativeEvent.layout.width)} style={{height: BAR_H, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4}}>
      {cell ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute', left: 4, top: 4, width: cell, height: LENS, borderRadius: LENS / 2, backgroundColor: t.dark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.075)',
            transform: [{translateX: lens.head.interpolate({inputRange: [0, end], outputRange: [0, cell * end]})}, {scaleX: lens.stretch}],
          }}
        />
      ) : null}
      {tabs.map(tab => {
        const on = tab.id === current;
        const color = on ? t.primary : t.text;
        return (
          <Pressable
            key={tab.id}
            accessibilityRole="tab"
            accessibilityLabel={tab.badge ? `${tab.label}, ${tab.badge} missed` : tab.label}
            accessibilityState={{selected: on}}
            onPress={() => onSelect(tab.id)}
            style={{flex: 1, height: LENS, alignItems: 'center', justifyContent: 'center'}}>
            <Icon name={tab.icon} size={25} color={color} />
            <Text numberOfLines={1} style={{color, fontSize: 11, lineHeight: 14, fontWeight: '600', marginTop: 2}}>{tab.label}</Text>
            {tab.badge ? <View style={{position: 'absolute', top: 2, left: '50%', marginLeft: 8}}><Badge count={tab.badge} /></View> : null}
          </Pressable>
        );
      })}
    </Floating>
  );
});
