import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Animated, Image, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';

import { SoftPressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';
import { reduceMotion } from '../design/motionPrefs';
import { isNumber, keyOf, nameOf, senderName } from './logic';
import type { Who } from './native';
import { faceOf, GLIDE, GREY_FACE, useColors } from './theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];
export const Icon = ({ name, size = 23, color }: { name: IconName; size?: number; color: string }) => <Ionicons name={name} size={size} color={color} />;

/** A round (or, with words, a long) piece of glass to press. */
export function Glass({ icon, label, words, color, onPress, style, size = 46, children }: { icon?: IconName; label: string; words?: string; color?: string; onPress: () => void; style?: StyleProp<ViewStyle>; size?: number; children?: ReactNode }) {
  const c = useColors();
  return (
    <SoftPressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.glass, { minWidth: size, height: size, borderRadius: size / 2, backgroundColor: c.glass, boxShadow: c.rim }, !!words && { paddingHorizontal: 17 }, style]}>
      {icon ? <Icon name={icon} size={size * 0.5} color={color ?? c.ink} /> : null}
      {words ? <Text maxFontSizeMultiplier={1.2} style={[styles.words, { color: color ?? c.ink }]}>{words}</Text> : null}
      {children}
    </SoftPressable>
  );
}

const SERVICE: [RegExp, IconName][] = [[/BNK|BANK|BK$|UPI|CARD/i, 'business'], [/SHOP|KART|MART|AMZN|MYNTRA|MEESHO|SALE/i, 'pricetag'], [/COUR|DLVR|POST|EKART|BLUED/i, 'cube'], [/JIO|AIRTEL|VI|BSNL/i, 'cellular']];

/** Somebody's picture, or the first letter of the name in a colour of their own. */
export function Face({ who, size }: { who: Who[]; size: number }) {
  const [broken, setBroken] = useState(false);
  const one = who[0];
  const round = { width: size, height: size, borderRadius: size / 2 };
  if (who.length === 1 && one.photo && !broken) return <Image accessible={false} source={{ uri: one.photo }} onError={() => setBroken(true)} style={round} />;
  const known = !!one?.name;
  const service = !!one && !known && !isNumber(one.number);
  const sign: IconName | null = who.length > 1 ? 'people' : service ? (SERVICE.find(([like]) => like.test(senderName(one.number)))?.[1] ?? null) : known ? null : 'person';
  const colors = who.length > 1 || known || service ? faceOf(who.map((w) => keyOf(w.number)).join()) : GREY_FACE;
  return (
    <LinearGradient colors={colors} style={[round, styles.center]}>
      {sign ? <Icon name={sign} size={size * 0.5} color="#fff" /> : <Text accessible={false} allowFontScaling={false} style={{ color: '#fff', fontWeight: '600', fontSize: size * 0.4 }}>{[...nameOf(one)][0]?.toUpperCase()}</Text>}
    </LinearGradient>
  );
}

/** Comes up out of where it belongs as it is first drawn. */
export function Come({ children, from = 18, scale = 1, delay = 0, style, origin }: { children: ReactNode; from?: number; scale?: number; delay?: number; style?: StyleProp<ViewStyle>; origin?: string }) {
  const [v] = useState(() => new Animated.Value(reduceMotion() ? 1 : 0));
  useEffect(() => {
    const move = Animated.spring(v, { toValue: 1, delay, useNativeDriver: true, tension: 68, friction: 10 });
    move.start();
    return () => move.stop();
  }, [v, delay]);
  return (
    <Animated.View style={[style, origin ? { transformOrigin: origin } : null, { opacity: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [scale, 1] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** Lies over the whole app; a tap beside what is in it puts it away. */
export function Over({ children, onClose, dim }: { children: ReactNode; onClose: () => void; dim?: boolean }) {
  const c = useColors();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => Animated.timing(v, { toValue: 1, duration: 170, useNativeDriver: true }).start(), [v]);
  return (
    <Animated.View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { opacity: v, backgroundColor: dim ? 'rgba(0,0,0,0.38)' : c.veil, zIndex: 60 }]}>
      <SoftPressable accessibilityLabel="Close" onPress={onClose} style={StyleSheet.absoluteFill} />
      {children}
    </Animated.View>
  );
}

export type Choice = { icon: IconName; label: string; onPress: () => void; red?: boolean };
export function Menu({ items, style }: { items: Choice[]; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <View style={[styles.menu, { backgroundColor: c.pop }, style]}>
      {items.map((i) => (
        <SoftPressable key={i.label} accessibilityRole="button" onPress={i.onPress} style={styles.item}>
          <Icon name={i.icon} size={21} color={i.red ? c.red : c.ink} />
          <Text style={{ fontSize: 17, color: i.red ? c.red : c.ink }}>{i.label}</Text>
        </SoftPressable>
      ))}
    </View>
  );
}

/** A page's way in or out. The one under it moves along with the same one. */
export const glide = (v: Animated.Value, open: boolean) => Animated.timing(v, { toValue: open ? 1 : 0, duration: reduceMotion() ? 0 : open ? 480 : 400, easing: GLIDE, useNativeDriver: true });

/**
 * One page over another: comes in from the right, goes back to it. `there`: it lies there from the start.
 *
 * The way is told in dp: what Android moves by itself (`useNativeDriver`) takes no "100%", and the page would stay where it is.
 */
export function Slide({ open, there, onGone, children }: { open: boolean; there?: boolean; onGone: () => void; children: ReactNode }) {
  const { width } = useWindowDimensions();
  const [v] = useState(() => new Animated.Value(there || reduceMotion() ? 1 : 0));
  const [rests, setRests] = useState(!!there);
  const gone = useRef(onGone);
  useEffect(() => {
    gone.current = onGone;
  });
  useEffect(() => {
    const move = glide(v, open);
    move.start(({ finished }) => {
      if (!finished) return;
      if (open) setRests(true);
      else gone.current();
    });
    return () => move.stop();
  }, [v, open]);
  return (
    <Animated.View pointerEvents={open ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, styles.page, { zIndex: 30, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [width, 0] }) }] }]}>
      {/* One picture for as long as it moves: nothing of it is drawn anew on the way. */}
      <View collapsable={false} renderToHardwareTextureAndroid={!rests || !open} style={{ flex: 1 }}>{children}</View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  glass: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  words: { fontSize: 17, fontWeight: '500' },
  center: { alignItems: 'center', justifyContent: 'center' },
  page: { boxShadow: '-10px 0px 30px rgba(40,30,80,0.14)' },
  menu: { borderRadius: 24, paddingVertical: 7, paddingHorizontal: 8, minWidth: 212, boxShadow: '0px 6px 26px rgba(0,0,0,0.2)' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 13, height: 46, paddingHorizontal: 13 },
});
