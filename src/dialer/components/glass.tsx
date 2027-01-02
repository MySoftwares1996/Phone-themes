import {BlurTargetView} from 'expo-blur';
import React, {ComponentRef, RefObject, createContext, memo, useContext, useState} from 'react';
import {Dimensions, LayoutChangeEvent, StyleProp, StyleSheet, View, ViewProps, ViewStyle, processColor} from 'react-native';
import Svg, {Circle, Defs, LinearGradient, RadialGradient, Rect, Stop} from 'react-native-svg';
import {Frost} from '../../design/Frost';
import {usePowerSave} from '../../hooks/powerSave';
import {Blob, useTheme} from '../theme';

/**
 * react-native-svg throws away a stop colour's own transparency (it uses stopOpacity alone), so an
 * rgba stop would be drawn solid. This splits the colour's alpha out into stopOpacity.
 */
function stop(offset: string, color: string, opacity = 1) {
  const c = processColor(color);
  if (typeof c !== 'number') return <Stop offset={offset} stopColor={color} stopOpacity={opacity} />;
  const alpha = ((c >>> 24) & 0xff) / 255;
  const rgb = `#${(c & 0xffffff).toString(16).padStart(6, '0')}`;
  return <Stop offset={offset} stopColor={rgb} stopOpacity={alpha * opacity} />;
}

/** A colour laid over everything behind this view. */
export function Blur({tint, style}: {tint: string; amount?: number; style?: StyleProp<ViewStyle>}) {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, {backgroundColor: tint}, style]} />;
}

/** Fills its parent; sized from its own layout (window height on Android leaves out the system bars). */
function useFill() {
  const screen = Dimensions.get('screen');
  const [size, setSize] = useState({width: screen.width, height: screen.height});
  const onLayout = (e: LayoutChangeEvent) => {
    const {width, height} = e.nativeEvent.layout;
    if (width > 0 && height > 0) setSize(s => (Math.abs(s.width - width) < 0.5 && Math.abs(s.height - height) < 0.5 ? s : {width, height}));
  };
  return {...size, onLayout};
}

/** Soft colour glows behind a screen; without any, its plain colour. */
export const Aurora = memo(function Aurora({blobs, base}: {blobs?: Blob[]; base?: string}) {
  const t = useTheme();
  const {width, height, onLayout} = useFill();
  const list = blobs ?? t.aurora;
  const sx = width / 420;
  const sy = height / 920;
  const k = Math.max(sx, sy);
  // The clean look has no glows: a plain colour is far cheaper than a full-screen SVG.
  if (list.length === 0) return <View pointerEvents="none" style={[StyleSheet.absoluteFill, {backgroundColor: base ?? t.bg}]} />;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={onLayout}>
      <Svg width={width} height={height}>
        <Defs>
          {list.map(([, , , c, o], i) => (
            <RadialGradient key={i} id={`au${i}`} cx="50%" cy="50%" r="50%">
              {stop('0', c, o ?? 0.75)}
              {stop('0.45', c, (o ?? 0.75) * 0.6)}
              {stop('1', c, 0)}
            </RadialGradient>
          ))}
        </Defs>
        <Rect width={width} height={height} fill={base ?? t.bg} />
        {list.map(([x, y, r], i) => (
          <Circle key={i} cx={(x + r / 2) * sx} cy={(y + r / 2) * sy} r={(r / 2 + 80) * k} fill={`url(#au${i})`} />
        ))}
      </Svg>
    </View>
  );
});

/** Vertical (or diagonal) gradient that fills its parent; give the parent overflow hidden + radius. `mid`: a third colour between the two. */
export const Grad = memo(function Grad({from, to, mid, diagonal}: {from: string; to: string; mid?: string; diagonal?: boolean}) {
  return (
    <Svg pointerEvents="none" width="100%" height="100%" style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id="g" x1="0" y1="0" x2={diagonal ? '1' : '0'} y2="1">
          {stop('0', from)}
          {mid ? stop('0.5', mid) : <></>}
          {stop('1', to)}
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#g)" />
    </Svg>
  );
});

/** A card: rows of a list, a box on the page. `blur`: one that floats over other things, with a rim and a shadow. */
export function Glass({
  children, style, radius = 26, blur, ...rest
}: ViewProps & {children?: React.ReactNode; style?: StyleProp<ViewStyle>; radius?: number; blur?: boolean}) {
  const t = useTheme();
  return (
    <View {...rest} style={[{borderRadius: radius, overflow: 'hidden', backgroundColor: blur ? t.glassPlain : t.glassTop}, blur ? {boxShadow: t.lift} : null, style]}>
      {children}
    </View>
  );
}

type Target = RefObject<ComponentRef<typeof View> | null>;
const Behind = createContext<Target | undefined>(undefined);

/** The page that floating glass blurs. What floats over it is given as `over`: inside the page it would have to blur itself. */
export function Page({children, over, style}: {children: React.ReactNode; over?: React.ReactNode; style?: StyleProp<ViewStyle>}) {
  const [target] = useState<Target>(() => ({current: null}));
  return (
    <View style={[{flex: 1}, style]}>
      <BlurTargetView ref={target} style={{flex: 1}}>{children}</BlurTargetView>
      <Behind.Provider value={target}>{over}</Behind.Provider>
    </View>
  );
}

/**
 * Liquid glass: what lies behind it shows through, blurred, under a bright rim and over a soft shadow. Where there is no page
 * to blur, and while the phone saves power, it is nearly solid.
 */
export function Floating({children, style, radius = 31, ...rest}: ViewProps & {children?: React.ReactNode; style?: StyleProp<ViewStyle>; radius?: number}) {
  const t = useTheme();
  const behind = useContext(Behind);
  const saving = usePowerSave();
  const live = !!behind && !saving;
  return (
    <View {...rest} style={[{borderRadius: radius}, style]}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, {borderRadius: radius, overflow: 'hidden', backgroundColor: live ? 'transparent' : t.glassPlain}]}>
        {live ? <Frost blurTarget={behind} blurMethod="dimezisBlurViewSdk31Plus" intensity={50} tint={t.dark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} /> : null}
        {live ? <View style={[StyleSheet.absoluteFill, {backgroundColor: t.glass}]} /> : null}
      </View>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, {borderRadius: radius, boxShadow: t.lift}]} />
      {children}
    </View>
  );
}

/** Soft colours over a two-colour base: the picture of a person who has none. */
export const Mesh = memo(function Mesh({colors, w, h, lite}: {colors: string[]; w: number; h: number; lite?: boolean}) {
  const c = colors;
  // A small round one is light above and deep below, and nothing else.
  const spots: [string, string, string, string, string][] = lite
    ? []
    : [
        ['18%', '14%', '60%', '46%', c[0]],
        ['92%', '30%', '52%', '50%', c[2]],
        ['20%', '88%', '66%', '44%', c[3]],
      ];
  return (
    <Svg pointerEvents="none" width={w} height={h} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id="mb" x1="0" y1="0" x2={lite ? '0' : '0.5'} y2="1">
          {stop('0', lite ? c[0] : c[1])}
          {lite ? stop('0.55', c[1]) : <></>}
          {stop('1', c[4], lite ? 0.92 : 1)}
        </LinearGradient>
        {spots.map(([cx, cy, rx, ry, col], i) => (
          <RadialGradient key={i} id={`m${i}`} cx={cx} cy={cy} rx={rx} ry={ry} fx={cx} fy={cy}>
            {stop('0', col, 0.85)}
            {stop('1', col, 0)}
          </RadialGradient>
        ))}
      </Defs>
      {lite ? <Rect width={w} height={h} fill={c[1]} /> : null}
      <Rect width={w} height={h} fill="url(#mb)" />
      {spots.map((_, i) => (
        <Rect key={i} width={w} height={h} fill={`url(#m${i})`} />
      ))}
    </Svg>
  );
});

/** A view filled with a person's colours (sized from its own layout). */
export function Poster({colors, style, children, lite, shade}: {colors: string[]; style?: StyleProp<ViewStyle>; children?: React.ReactNode; lite?: boolean; shade?: number}) {
  const [size, setSize] = useState<{w: number; h: number} | null>(null);
  return (
    <View
      style={[{overflow: 'hidden', backgroundColor: colors[1]}, style]}
      onLayout={e => {
        const {width, height} = e.nativeEvent.layout;
        setSize(s => (s && Math.abs(s.w - width) < 0.5 && Math.abs(s.h - height) < 0.5 ? s : {w: width, h: height}));
      }}>
      {size ? <Mesh colors={colors} w={size.w} h={size.h} lite={lite} /> : null}
      {shade ? <Grad from="rgba(0,0,0,0)" to={`rgba(0,0,0,${shade})`} /> : null}
      {children}
    </View>
  );
}
