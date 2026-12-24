import React, {memo, useState} from 'react';
import {
  Dimensions, LayoutChangeEvent, StyleProp, StyleSheet, View, ViewProps, ViewStyle, processColor,
} from 'react-native';
import Svg, {Circle, Defs, LinearGradient, RadialGradient, Rect, Stop} from 'react-native-svg';
import {Blob, Palette, useTheme} from '../theme';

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

/** A colour made nearly solid, so what is behind does not read through (there is no live blur). */
function frost(color: string, least: number): string {
  const c = processColor(color);
  if (typeof c !== 'number') return color;
  const alpha = Math.max(least, ((c >>> 24) & 0xff) / 255);
  return `rgba(${(c >>> 16) & 0xff},${(c >>> 8) & 0xff},${c & 0xff},${alpha})`;
}

/** A colour laid over everything behind this view. */
export function Blur({tint, style}: {tint: string; amount?: number; style?: StyleProp<ViewStyle>}) {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, {backgroundColor: frost(tint, 0.5)}, style]} />;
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

/** The soft colour glows behind every screen (light or dark set from the theme). */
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

/** Vertical (or diagonal) gradient that fills its parent; give the parent overflow hidden + radius. */
export const Grad = memo(function Grad({from, to, diagonal}: {from: string; to: string; diagonal?: boolean}) {
  return (
    <Svg pointerEvents="none" width="100%" height="100%" style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id="g" x1="0" y1="0" x2={diagonal ? '1' : '0'} y2="1">
          {stop('0', from)}
          {stop('1', to)}
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#g)" />
    </Svg>
  );
});

/** The glass look: a light-to-clear gradient with a bright rim along the top-left edge. */
const GlassSkin = memo(function GlassSkin({t, w, h, radius, fill}: {t: Palette; w: number; h: number; radius: number; fill: boolean}) {
  const r = Math.min(radius, h / 2, w / 2);
  return (
    <Svg pointerEvents="none" width={w} height={h} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id="f" x1="0" y1="0" x2="0.55" y2="1">
          {stop('0', t.glassTop)}
          {stop('1', t.glassBottom)}
        </LinearGradient>
        <LinearGradient id="r" x1="0" y1="0" x2="0.8" y2="1">
          {stop('0', t.rim)}
          {stop('0.34', t.rimSoft)}
          {stop('0.6', t.rimSoft, 0.3)}
          {stop('1', t.rim, 0.55)}
        </LinearGradient>
      </Defs>
      {fill ? <Rect x={0} y={0} width={w} height={h} rx={r} fill="url(#f)" /> : null}
      <Rect x={0.6} y={0.6} width={Math.max(0, w - 1.2)} height={Math.max(0, h - 1.2)} rx={Math.max(0, r - 0.6)} fill="none" stroke="url(#r)" strokeWidth={1.2} />
    </Svg>
  );
});

/**
 * A glass surface. `blur` makes it a nearly solid frosted colour: use it where detailed content scrolls
 * behind (the tab bar, headers); over the aurora alone the gradient is enough.
 */
export function Glass({
  children, style, radius = 24, blur, tint, fill = true, onLayout, ...rest
}: ViewProps & {children?: React.ReactNode; style?: StyleProp<ViewStyle>; radius?: number; blur?: boolean; tint?: string; fill?: boolean}) {
  const t = useTheme();
  const [size, setSize] = useState<{w: number; h: number} | null>(null);
  const layout = (e: LayoutChangeEvent) => {
    const {width, height} = e.nativeEvent.layout;
    setSize(s => (s && Math.abs(s.w - width) < 0.5 && Math.abs(s.h - height) < 0.5 ? s : {w: width, h: height}));
    onLayout?.(e);
  };
  const skin = size ? <GlassSkin t={t} w={size.w} h={size.h} radius={radius} fill={fill} /> : null;
  return (
    <View
      {...rest}
      onLayout={layout}
      style={[{borderRadius: radius, overflow: 'hidden'}, blur ? {backgroundColor: frost(tint ?? t.blurTint, 0.94)} : null, style]}>
      {skin}
      {children}
    </View>
  );
}

/** Four soft colour glows over a diagonal base: the poster look for contacts and the call screen. */
export const Mesh = memo(function Mesh({colors, w, h, lite}: {colors: string[]; w: number; h: number; lite?: boolean}) {
  const c = colors;
  const spots: [string, string, string, string, string][] = lite
    ? [['30%', '25%', '70%', '70%', c[0]], ['80%', '85%', '75%', '75%', c[2]]]
    : [
        ['18%', '18%', '55%', '45%', c[0]],
        ['88%', '22%', '50%', '55%', c[1]],
        ['75%', '85%', '65%', '55%', c[2]],
        ['15%', '90%', '60%', '60%', c[3]],
      ];
  return (
    <Svg pointerEvents="none" width={w} height={h} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id="mb" x1="0" y1="0" x2="0.6" y2="1">
          {stop('0', c[1])}
          {stop('1', c[4])}
        </LinearGradient>
        {spots.map(([cx, cy, rx, ry, col], i) => (
          <RadialGradient key={i} id={`m${i}`} cx={cx} cy={cy} rx={rx} ry={ry} fx={cx} fy={cy}>
            {stop('0', col, 1)}
            {stop('1', col, 0)}
          </RadialGradient>
        ))}
      </Defs>
      <Rect width={w} height={h} fill="url(#mb)" />
      {spots.map((_, i) => (
        <Rect key={i} width={w} height={h} fill={`url(#m${i})`} />
      ))}
    </Svg>
  );
});

/** A view filled with a mesh gradient (sized from its own layout). */
export function Poster({colors, style, children, lite, shade}: {colors: string[]; style?: StyleProp<ViewStyle>; children?: React.ReactNode; lite?: boolean; shade?: number}) {
  const [size, setSize] = useState<{w: number; h: number} | null>(null);
  return (
    <View
      style={[{overflow: 'hidden'}, style]}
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

/** Soft coloured glow under a button (the green call key, the red end key). */
export const Glow = memo(function Glow({color, size, opacity = 0.55}: {color: string; size: number; opacity?: number}) {
  const s = size * 1.9;
  return (
    <View pointerEvents="none" style={{position: 'absolute', width: s, height: s, left: (size - s) / 2, top: (size - s) / 2 + size * 0.12}}>
      <Svg width={s} height={s}>
        <Defs>
          <RadialGradient id="gl" cx="50%" cy="50%" r="50%">
            {stop('0.35', color, opacity)}
            {stop('1', color, 0)}
          </RadialGradient>
        </Defs>
        <Circle cx={s / 2} cy={s / 2} r={s / 2} fill="url(#gl)" />
      </Svg>
    </View>
  );
});
