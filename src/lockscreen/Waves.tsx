import { useEffect, useState, type ReactNode } from 'react';
import { Animated, AppState, Easing, StyleSheet } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';

import { sceneKind, scenePalette, type ScenePalette } from './config';
import { mix } from './mix';

/** The time a scene takes to go once round; its motion then starts again without a seam. */
const PASS_MS = 18000;

/** How far apart two crests are, in screen widths: the waves slide this far and start again. */
const PERIOD = 1.4;

/**
 * One wave line: a crest at 7% of the width, a trough at 85%, and the next crest a period on. Drawn wide enough to
 * slide one period without a seam, and closed along the foot of the screen.
 */
export function wavePath(w: number, h: number, crest: number, trough: number): string {
  const n = (v: number) => Math.round(v * 10) / 10;
  const top = n(h * crest);
  const low = n(h * trough);
  const start = n((0.07 - PERIOD) * w);
  let d = `M${start} ${top}`;
  for (let k = -1; k < 2; k++) {
    const x = (f: number) => n((k * PERIOD + f) * w);
    d += ` C${x(0.37)} ${top} ${x(0.55)} ${low} ${x(0.85)} ${low} C${x(1.13)} ${low} ${x(1.19)} ${top} ${x(1.47)} ${top}`;
  }
  return `${d} V${n(h)} H${start} Z`;
}

type Layer = 'back' | 'front' | 'all';
type Sized = { w: number; h: number; p: ScenePalette; t: Animated.Value };

let counter = 0;
/** A gradient id of its own, as several scenes can be drawn at once (the editor's pictures). */
const useGradientId = () => useState(() => `g${counter++}`)[0];

/** A soft round light that drifts a little and comes back to where it began. */
function Light({ t, x, y, size, color, opacity, dx, dy }: { t: Animated.Value; x: number; y: number; size: number; color: string; opacity: number; dx: number; dy: number }) {
  const id = useGradientId();
  const go = (by: number) => t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, by, 0] });
  return (
    <Animated.View pointerEvents="none" style={[styles.at, { left: x - size / 2, top: y - size / 2, width: size, height: size, transform: [{ translateX: go(dx) }, { translateY: go(dy) }] }]}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={opacity} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

/** Wave-shaped ground that slides one period and starts again; each layer is a crest, a trough and two colours. */
function Sliding({ t, w, h, layers, speed = 1 }: { t: Animated.Value; w: number; h: number; layers: { crest: number; trough: number; colors: readonly [string, string] }[]; speed?: number }) {
  const id = useGradientId();
  const width = w * (1 + PERIOD);
  return (
    <Animated.View pointerEvents="none" style={[styles.at, { left: 0, top: 0, width, height: h, transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, -w * PERIOD * speed] }) }] }]}>
      <Svg width={width} height={h} viewBox={`0 0 ${width} ${h}`}>
        <Defs>
          {layers.map((l, i) => (
            <LinearGradient key={i} id={`${id}-${i}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0.3" stopColor={l.colors[0]} />
              <Stop offset="0.9" stopColor={l.colors[1]} />
            </LinearGradient>
          ))}
        </Defs>
        {layers.map((l, i) => (
          <Path key={i} d={wavePath(w, h, l.crest, l.trough)} fill={`url(#${id}-${i})`} />
        ))}
      </Svg>
    </Animated.View>
  );
}

/** Mountain tops as a closed shape across the screen; `peaks` are heights (0 to 1 of the screen) evenly spread. */
function ridge(w: number, h: number, peaks: number[]): string {
  const step = w / (peaks.length - 1);
  let d = `M0 ${h} L0 ${Math.round(h * peaks[0])}`;
  peaks.forEach((v, i) => {
    if (i) d += ` L${Math.round(i * step)} ${Math.round(h * v)}`;
  });
  return `${d} L${w} ${h} Z`;
}

function Ground({ w, h, d, colors }: { w: number; h: number; d: string; colors: readonly [string, string] }) {
  const id = useGradientId();
  return (
    <Svg width={w} height={h} style={styles.at}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={colors[0]} />
          <Stop offset="1" stopColor={colors[1]} />
        </LinearGradient>
      </Defs>
      <Path d={d} fill={`url(#${id})`} />
    </Svg>
  );
}

/** Rings that grow from a point and fade, a third of a pass apart. */
function Rings({ t, x, y, size, color }: { t: Animated.Value; x: number; y: number; size: number; color: string }) {
  return (
    <>
      {[0, 1 / 3, 2 / 3].map((phase) => {
        const at = Animated.modulo(Animated.add(t, phase), 1);
        return (
          <Animated.View
            key={phase}
            pointerEvents="none"
            style={[
              styles.at,
              {
                left: x - size / 2,
                top: y - size / 2,
                width: size,
                height: size,
                borderRadius: size / 2,
                borderWidth: 2,
                borderColor: color,
                opacity: at.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.5, 0] }),
                transform: [{ scale: at.interpolate({ inputRange: [0, 1], outputRange: [0.15, 1] }) }],
              },
            ]}
          />
        );
      })}
    </>
  );
}

/** Stars at fixed places that dim and brighten slowly. */
const STARS: [number, number, number][] = [
  [0.12, 0.06, 1.6], [0.31, 0.13, 1.1], [0.52, 0.04, 1.4], [0.74, 0.1, 1.8], [0.9, 0.05, 1.2], [0.2, 0.26, 1.2], [0.63, 0.22, 1.0],
  [0.86, 0.3, 1.5], [0.08, 0.4, 1.1], [0.42, 0.34, 1.3], [0.7, 0.42, 1.0], [0.95, 0.5, 1.2], [0.27, 0.5, 1.0], [0.55, 0.12, 1.0],
];
function Stars({ t, w, h, color }: { t: Animated.Value; w: number; h: number; color: string }) {
  return (
    <>
      {[0, 1].map((group) => (
        <Animated.View
          key={group}
          pointerEvents="none"
          style={[styles.at, { left: 0, top: 0, width: w, height: h, opacity: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: group ? [0.45, 1, 0.45] : [1, 0.45, 1] }) }]}
        >
          <Svg width={w} height={h}>
            {STARS.filter((_, i) => i % 2 === group).map(([x, y, r], i) => (
              <Circle key={i} cx={x * w} cy={y * h} r={r} fill={color} />
            ))}
          </Svg>
        </Animated.View>
      ))}
    </>
  );
}

/** A planet's curve rising from the foot of the screen, glowing along its rim. */
function Planet({ w, h, p }: { w: number; h: number; p: ScenePalette }) {
  const id = useGradientId();
  const r = w * 1.25;
  return (
    <Svg width={w} height={h} style={styles.at}>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="0%" r="75%">
          <Stop offset="0" stopColor={p.glow[2]} stopOpacity={0.9} />
          <Stop offset="0.25" stopColor={p.far[0]} />
          <Stop offset="1" stopColor={p.near[0]} />
        </RadialGradient>
      </Defs>
      <Circle cx={w * 0.5} cy={h * 0.8 + r} r={r} fill={p.glow[1]} fillOpacity={0.35} />
      <Circle cx={w * 0.5} cy={h * 0.815 + r} r={r} fill={`url(#${id})`} stroke={p.rim} strokeOpacity={0.7} strokeWidth={1.5} />
    </Svg>
  );
}

/** What sits behind the clock and what passes in front of it (the depth effect), for each kind of scene. */
function parts(kind: ReturnType<typeof sceneKind>, { w, h, p, t }: Sized): { back: ReactNode; front: ReactNode } {
  const [g1, g2, g3] = p.glow;
  switch (kind) {
    case 'aurora':
      return {
        back: (
          <>
            <Light t={t} x={w * 0.3} y={h * 0.32} size={w * 1.3} color={g1} opacity={0.55} dx={w * 0.25} dy={h * 0.05} />
            <Light t={t} x={w * 0.75} y={h * 0.42} size={w * 1.1} color={g2} opacity={0.5} dx={-w * 0.3} dy={-h * 0.04} />
            <Light t={t} x={w * 0.5} y={h * 0.2} size={w * 0.9} color={g3} opacity={0.4} dx={w * 0.2} dy={h * 0.07} />
          </>
        ),
        front: (
          <Sliding
            t={t}
            w={w}
            h={h}
            layers={[
              { crest: 0.74, trough: 0.8, colors: p.far },
              { crest: 0.85, trough: 0.9, colors: p.near },
            ]}
          />
        ),
      };
    case 'bloom':
      return {
        back: (
          <>
            <Light t={t} x={w * 0.25} y={h * 0.3} size={w * 1.2} color={g1} opacity={0.7} dx={w * 0.3} dy={h * 0.08} />
            <Light t={t} x={w * 0.8} y={h * 0.5} size={w * 1.3} color={g2} opacity={0.6} dx={-w * 0.3} dy={-h * 0.06} />
            <Light t={t} x={w * 0.45} y={h * 0.78} size={w * 1.2} color={g3} opacity={0.55} dx={w * 0.2} dy={-h * 0.08} />
            <Svg width={w} height={h} style={styles.at}>
              <Circle cx={w * 0.5} cy={h * 1.02} r={w * 0.7} fill="none" stroke={p.rim} strokeOpacity={0.07} strokeWidth={2} />
              <Circle cx={w * 0.5} cy={h * 1.02} r={w * 0.95} fill="none" stroke={p.rim} strokeOpacity={0.05} strokeWidth={2} />
            </Svg>
          </>
        ),
        front: (
          // Only a soft dome at the foot: lines across the middle would run over the notifications.
          <Svg width={w} height={h} style={styles.at}>
            <Circle cx={w * 0.5} cy={h * 1.12} r={w * 0.62} fill={p.rim} fillOpacity={0.09} />
          </Svg>
        ),
      };
    case 'horizon':
      return {
        back: (
          <>
            <Stars t={t} w={w} h={h} color={p.rim} />
            <Light t={t} x={w * 0.5} y={h * 0.86} size={w * 1.7} color={g1} opacity={0.55} dx={0} dy={-h * 0.02} />
          </>
        ),
        front: <Planet w={w} h={h} p={p} />,
      };
    case 'peaks':
      return {
        back: <Light t={t} x={w * 0.5} y={h * 0.58} size={w * 1.4} color={g1} opacity={0.75} dx={0} dy={-h * 0.03} />,
        front: (
          <>
            <Ground w={w} h={h} d={ridge(w, h, [0.66, 0.6, 0.67, 0.58, 0.64, 0.59, 0.68])} colors={p.far} />
            <Light t={t} x={w * 0.5} y={h * 0.78} size={w * 1.6} color={g2} opacity={0.3} dx={w * 0.1} dy={0} />
            <Ground w={w} h={h} d={ridge(w, h, [0.8, 0.72, 0.79, 0.74, 0.82, 0.76])} colors={p.near} />
          </>
        ),
      };
    case 'dunes':
      return {
        back: <Light t={t} x={w * 0.72} y={h * 0.38} size={w * 1.2} color={g1} opacity={0.8} dx={-w * 0.04} dy={h * 0.02} />,
        front: (
          <Sliding
            t={t}
            w={w}
            h={h}
            speed={0.5}
            layers={[
              { crest: 0.6, trough: 0.7, colors: p.far },
              { crest: 0.74, trough: 0.83, colors: [p.far[1], p.near[0]] },
              { crest: 0.87, trough: 0.93, colors: p.near },
            ]}
          />
        ),
      };
    default: // ripples
      return {
        back: (
          <>
            <Light t={t} x={w * 0.5} y={h * 0.74} size={w * 1.6} color={g1} opacity={0.5} dx={0} dy={-h * 0.02} />
            <Rings t={t} x={w * 0.5} y={h * 0.74} size={w * 1.7} color={p.rim} />
          </>
        ),
        front: (
          <Sliding
            t={t}
            w={w}
            h={h}
            layers={[
              { crest: 0.8, trough: 0.86, colors: p.far },
              { crest: 0.9, trough: 0.95, colors: p.near },
            ]}
          />
        ),
      };
  }
}

/** The same colours under `dim` of black: what a dark sheet over the scene would make of them. */
export function dimmed(p: ScenePalette, dim: number): ScenePalette {
  if (dim <= 0) return p;
  const under = (c: string) => mix([c, '#000000'], dim);
  const [g1, g2, g3] = p.glow;
  return { ...p, glow: [under(g1), under(g2), under(g3)], far: [under(p.far[0]), under(p.far[1])], near: [under(p.near[0]), under(p.near[1])], rim: under(p.rim) };
}

/**
 * A wallpaper's scene, still or moving slowly. `back` is what the clock sits on; `front` passes over the clock's foot
 * (the depth effect); `all` is both, for a wallpaper without depth. `dim` darkens the scene alone, not the clock under it.
 */
export function Waves({ wallpaper, width, height, moving, layer = 'all', dim = 0 }: { wallpaper: { id: string; colors: readonly string[] }; width: number; height: number; moving: boolean; layer?: Layer; dim?: number }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!moving) return;
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: PASS_MS, easing: Easing.linear, useNativeDriver: true }));
    const run = (state: string) => (state === 'background' ? loop.stop() : loop.start());
    run(AppState.currentState ?? 'active');
    const sub = AppState.addEventListener('change', run);
    return () => {
      sub.remove();
      loop.stop();
    };
  }, [moving, t]);
  const { back, front } = parts(sceneKind(wallpaper.id), { w: width, h: height, p: dimmed(scenePalette(wallpaper.id, wallpaper.colors), dim), t });
  return (
    <>
      {layer !== 'front' && back}
      {layer !== 'back' && front}
    </>
  );
}

const styles = StyleSheet.create({ at: { position: 'absolute' } });
