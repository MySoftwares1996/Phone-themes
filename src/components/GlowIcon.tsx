import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { LauncherKit, type IconStyle } from '../../modules/launcher-kit';
import { noted } from '../support/errorLog';

/** The Glow icon style needs the phone to tell us each app's main color (newer builds of the app only). */
export const glowSupported = () => typeof LauncherKit?.getAppColorAsync === 'function';

/** What is drawn for a chosen style: Glow quietly becomes Glass on an app build that cannot read icon colors. */
export const shownStyle = (style: IconStyle): IconStyle => (style === 'glow' && !glowSupported() ? 'glass' : style);

const KEY = 'appColors';
const NEUTRAL = '#8E8E93';
let colors: Record<string, string> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | undefined;

function load(): Record<string, string> {
  if (colors) return colors;
  try {
    const raw = LauncherKit?.getSetting(KEY);
    colors = raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    colors = {};
  }
  return colors;
}

function remember(pkg: string, color: string) {
  const all = load();
  all[pkg] = color;
  // Saved once things settle, so a long app list is one write, not hundreds.
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => LauncherKit?.setSetting(KEY, JSON.stringify(all)), 1500);
}

/**
 * An app's main color, worked out on the phone from its own icon the first time it is seen (so a newly
 * installed app gets its glow by itself) and remembered after that. Grey until it is known.
 */
export function useAppColor(packageName: string, enabled: boolean): string {
  const [, bump] = useState(0);
  const known = load()[packageName];
  useEffect(() => {
    if (!enabled || known || !LauncherKit?.getAppColorAsync) return;
    let alive = true;
    LauncherKit.getAppColorAsync(packageName)
      .then((c) => {
        if (!c) return;
        remember(packageName, c);
        if (alive) bump((n) => n + 1);
      })
      .catch(noted('GlowIcon'));
    return () => {
      alive = false;
    };
  }, [packageName, enabled, known]);
  return known ?? NEUTRAL;
}

function rgba(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/**
 * The iOS 27 "glow" icon: a glass tile tinted with the app's color, a bright rim and a soft halo
 * of the same color around it. The app's glyph goes on top.
 */
export function GlowTile({
  size,
  radius,
  color,
  children,
}: {
  size: number;
  radius: number;
  color: string;
  children?: ReactNode;
}) {
  return (
    <View
      style={[
        styles.center,
        {
          width: size,
          height: size,
          borderRadius: radius,
          boxShadow: [
            { offsetX: 0, offsetY: 0, blurRadius: size * 0.55, spreadDistance: size * 0.02, color: rgba(color, 0.8) },
          ],
        },
      ]}
    >
      <View style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}>
        <LinearGradient
          colors={[rgba(color, 0.72), rgba(color, 0.42)]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <LinearGradient
          colors={['rgba(255,255,255,0.32)', 'rgba(255,255,255,0)']}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 0.55 }}
          style={StyleSheet.absoluteFill}
        />
      </View>
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { borderRadius: radius, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.45)' },
        ]}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
});
