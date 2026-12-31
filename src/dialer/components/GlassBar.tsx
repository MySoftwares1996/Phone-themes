import React, {createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import { Animated, Easing, Keyboard, NativeScrollEvent, NativeSyntheticEvent, View } from 'react-native';
import { reduceMotion } from '../../design/motionPrefs';
import { SoftPressable as Pressable } from '../../design/SoftPressable';
import {Text} from '../../design/systemFont';
import {Palette, useTheme} from '../theme';
import {Icon, IconName} from './Icon';
import {Tap} from './Tap';
import {Glass, Grad} from './glass';

/** Bottom padding for scrolling screens so their last row can scroll clear of the floating bar. */
export const BAR_SPACE = 132; // the floating bar plus room, so the last row can scroll clear of it

const FULL_H = 66;
const MINI_H = 52;
const SIDE = 14;
const BOTTOM = 14;

/** What each tab screen gets from the bar: a scroll listener, and a counter that asks it to open its search. */
interface BarCtx {
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  searchSeq: number;
}
const BarContext = createContext<BarCtx>({searchSeq: 0});
export const useBar = () => useContext(BarContext);

export interface BarTab {
  id: number;
  icon: IconName;
  activeIcon?: IconName;
  label: string;
  /** The screen has a search field the mini bar's search button can open. */
  search?: boolean;
}

/**
 * Floating glass tab bar that shrinks to a small pill (current tab + search) while you scroll down a list,
 * and comes back when you scroll up, reach the top, tap the pill, or switch tabs.
 * All motion runs on the native driver. Children are the tab screens; wrap each in <BarScope id=…>.
 */
export function useGlassBar(tabs: BarTab[], current: number, onSelect: (id: number) => void) {
  const t = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const [search, setSearch] = useState({tab: -1, seq: 0});
  const anim = useRef(new Animated.Value(0)).current; // 0 = full bar, 1 = mini pill
  const collapsedRef = useRef(false);
  const lastY = useRef<Record<number, number>>({});

  const setMode = useCallback(
    (c: boolean) => {
      if (collapsedRef.current === c) return;
      collapsedRef.current = c;
      setCollapsed(c);
      Animated.spring(anim, {toValue: c ? 1 : 0, useNativeDriver: true, speed: 18, bounciness: c ? 0 : 5}).start();
    },
    [anim],
  );

  // The bar would ride up on top of the keyboard: hide it while typing.
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // Switching tabs always shows the full bar.
  useEffect(() => setMode(false), [current, setMode]);

  const scrollFor = useMemo(() => {
    const map: Record<number, (e: NativeSyntheticEvent<NativeScrollEvent>) => void> = {};
    for (const tab of tabs) {
      map[tab.id] = e => {
        const y = e.nativeEvent.contentOffset.y;
        const dy = y - (lastY.current[tab.id] ?? 0);
        lastY.current[tab.id] = y;
        if (y < 40) setMode(false);
        else if (dy > 6) setMode(true);
        else if (dy < -12) setMode(false);
      };
    }
    return map;
    // tabs is a module constant; ids never change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setMode]);

  // One stable context value per tab, so a bar re-render never re-renders the list inside it.
  const values = useMemo(() => {
    const map: Record<number, BarCtx> = {};
    for (const tab of tabs) map[tab.id] = {onScroll: scrollFor[tab.id], searchSeq: search.tab === tab.id ? search.seq : 0};
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollFor, search]);
  const scope = useCallback((id: number, child: React.ReactNode) => <BarContext.Provider value={values[id]}>{child}</BarContext.Provider>, [values]);

  const cur = tabs.find(x => x.id === current) ?? tabs[0];
  const openSearch = () => {
    setMode(false);
    setSearch(s => ({tab: current, seq: s.seq + 1}));
  };

  const bar = keyboard ? null : (
    <View pointerEvents="box-none" style={{position: 'absolute', left: 0, right: 0, bottom: 0, height: FULL_H + BOTTOM + 8}}>
      {/* The rows under the bar fade into the page: below it they stood half cut at the screen's edge. */}
      <View pointerEvents="none" style={{position: 'absolute', left: 0, right: 0, bottom: 0, height: BOTTOM + 30}}>
        <Grad from={`${t.bg}00`} to={t.bg} />
      </View>
      <Animated.View
        pointerEvents={collapsed ? 'none' : 'auto'}
        importantForAccessibility={collapsed ? 'no-hide-descendants' : 'auto'}
        style={{
          position: 'absolute', left: SIDE, right: SIDE, bottom: BOTTOM,
          opacity: anim.interpolate({inputRange: [0, 0.6], outputRange: [1, 0], extrapolate: 'clamp'}),
          transform: [
            {translateY: anim.interpolate({inputRange: [0, 1], outputRange: [0, 18]})},
            {scale: anim.interpolate({inputRange: [0, 1], outputRange: [1, 0.9]})},
          ],
        }}>
        <FullBar t={t} tabs={tabs} current={current} onSelect={onSelect} />
      </Animated.View>

      <Animated.View
        pointerEvents={collapsed ? 'box-none' : 'none'}
        importantForAccessibility={collapsed ? 'auto' : 'no-hide-descendants'}
        style={{
          position: 'absolute', left: SIDE, right: SIDE, bottom: BOTTOM + (FULL_H - MINI_H) / 2, height: MINI_H,
          flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
          opacity: anim.interpolate({inputRange: [0.4, 1], outputRange: [0, 1], extrapolate: 'clamp'}),
          transform: [{scale: anim.interpolate({inputRange: [0, 1], outputRange: [0.85, 1]})}],
        }}>
        <Tap onPress={() => setMode(false)} accessibilityRole="button" accessibilityLabel={`Show tabs (now on ${cur.label})`} scaleTo={0.92}>
          <Glass blur radius={MINI_H / 2} style={{height: MINI_H, flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingRight: 18}}>
            <Icon name={cur.activeIcon ?? cur.icon} size={22} color={t.primary} />
            <Text style={{color: t.primary, fontSize: 15, fontWeight: '700', marginLeft: 8}}>{cur.label}</Text>
          </Glass>
        </Tap>
        {cur.search ? (
          <Tap onPress={openSearch} accessibilityRole="button" accessibilityLabel={`Search ${cur.label.toLowerCase()}`} scaleTo={0.9}>
            <Glass blur radius={MINI_H / 2} style={{width: MINI_H, height: MINI_H, alignItems: 'center', justifyContent: 'center'}}>
              <Icon name="search" size={22} color={t.text} />
            </Glass>
          </Tap>
        ) : null}
      </Animated.View>
    </View>
  );

  return {bar, scope};
}

/** The full bar: icons, and the chosen tab grown into a pill with its name. */
const FullBar = memo(function FullBar({t, tabs, current, onSelect}: {t: Palette; tabs: BarTab[]; current: number; onSelect: (id: number) => void}) {
  return (
    <Glass blur radius={FULL_H / 2} style={{height: FULL_H, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6}}>
      {tabs.map(tab => (
        <PillTab key={tab.id} t={t} tab={tab} on={tab.id === current} onSelect={onSelect} />
      ))}
    </Glass>
  );
});

/** How much wider the chosen tab is than each of the others. */
const GROWN = 2.4;

function PillTab({t, tab, on, onSelect}: {t: Palette; tab: BarTab; on: boolean; onSelect: (id: number) => void}) {
  const [v] = useState(() => new Animated.Value(on ? 1 : 0));
  useEffect(() => {
    // Width cannot move on the native driver; four small views are light work for the other one.
    if (reduceMotion()) return v.setValue(on ? 1 : 0);
    Animated.timing(v, {toValue: on ? 1 : 0, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: false}).start();
  }, [on, v]);
  return (
    <Animated.View style={{flexGrow: v.interpolate({inputRange: [0, 1], outputRange: [1, GROWN]}), flexBasis: 0}}>
      <Pressable
        accessibilityRole="tab"
        accessibilityLabel={tab.label}
        accessibilityState={{selected: on}}
        onPress={() => onSelect(tab.id)}
        style={{height: FULL_H - 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6}}>
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute', left: 2, right: 2, top: 0, bottom: 0, borderRadius: (FULL_H - 14) / 2, opacity: v,
            backgroundColor: t.dark ? 'rgba(255,255,255,0.16)' : 'rgba(10,124,255,0.14)',
          }}
        />
        <Icon name={on ? tab.activeIcon ?? tab.icon : tab.icon} size={24} color={on ? t.primary : t.text} />
        {on ? (
          <Animated.View style={{opacity: v, flexShrink: 1, marginLeft: 6}}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={{fontSize: 14, fontWeight: '700', color: t.primary}}>
              {tab.label}
            </Text>
          </Animated.View>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}
