import { BlurTargetView, BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { createContext, useContext, useMemo, useRef, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { Glass } from '../components/Glass';
import { resolveWallpapers } from '../theme/wallpapers';

const BlurContext = createContext<RefObject<ComponentRef<typeof View> | null> | null>(null);

/** The home screen's wallpaper (gradient or photo) as the dialer's backdrop, read from the saved settings. */
function useWallpaper() {
  return useMemo(() => {
    let saved: Record<string, string> = {};
    try {
      const raw = LauncherKit?.getSetting('launcherSettings');
      if (raw) saved = JSON.parse(raw);
    } catch {
      saved = {};
    }
    return resolveWallpapers({
      homeWallpaper: saved.homeWallpaper ?? '',
      lockWallpaper: saved.lockWallpaper ?? 'same',
      homePhoto: saved.homePhoto ?? '',
      lockPhoto: saved.lockPhoto ?? '',
    });
  }, []);
}

/**
 * The crystal backdrop of the Phone app: the home wallpaper with soft coloured lights in it, so the frosted
 * glass panels on top have something to refract. The backdrop is the blur target for every GlassPane.
 */
export function DialerBackdrop({ children }: { children: ReactNode }) {
  const wp = useWallpaper();
  const target = useRef<ComponentRef<typeof View>>(null);
  const colors = (wp.home.length >= 2 ? wp.home : [...wp.home, '#0B1020']) as [string, string, ...string[]];
  return (
    <BlurContext.Provider value={target}>
      <View style={styles.fill}>
        <BlurTargetView ref={target} style={StyleSheet.absoluteFill}>
          <LinearGradient colors={colors} style={StyleSheet.absoluteFill} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} />
          {wp.homePhoto ? <Image source={{ uri: wp.homePhoto }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
          <View style={[styles.light, styles.lightA]} />
          <View style={[styles.light, styles.lightB]} />
          <View style={[styles.light, styles.lightC]} />
          <View style={[StyleSheet.absoluteFill, styles.scrim]} />
        </BlurTargetView>
        {children}
      </View>
    </BlurContext.Provider>
  );
}

/** A frosted glass panel: the backdrop blurred behind it, a clear sheen, a bright rim and a specular top edge. */
export function GlassPane({
  radius,
  intensity = 1,
  style,
  children,
}: {
  radius: number;
  intensity?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const target = useContext(BlurContext);
  return (
    <View style={[{ borderRadius: radius, overflow: 'hidden' }, style]}>
      {target ? (
        <BlurView
          blurTarget={target}
          blurMethod="dimezisBlurViewSdk31Plus"
          intensity={55}
          tint="dark"
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.fallback]} />
      )}
      <Glass radius={radius} intensity={intensity} style={StyleSheet.absoluteFill} />
      {children}
    </View>
  );
}

/** A round glass key or button. `tint` gives coloured glass (call, end call). */
export function GlassCircle({
  size,
  tint,
  pressed,
  children,
}: {
  size: number;
  tint?: string;
  pressed?: boolean;
  children?: ReactNode;
}) {
  return (
    <Glass radius={size / 2} tint={tint} intensity={pressed ? 2.4 : 1.5} style={{ width: size, height: size }}>
      <View style={styles.center}>{children}</View>
    </Glass>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000000' },
  scrim: { backgroundColor: 'rgba(5,8,20,0.22)' },
  fallback: { backgroundColor: 'rgba(30,36,56,0.6)' },
  // A tiny view with a huge soft shadow reads as a blurred light.
  light: { position: 'absolute', width: 6, height: 6, borderRadius: 3 },
  lightA: {
    top: 120,
    left: 30,
    backgroundColor: 'rgba(90,150,255,0.55)',
    boxShadow: [{ offsetX: 0, offsetY: 0, blurRadius: 220, spreadDistance: 120, color: 'rgba(90,150,255,0.55)' }],
  },
  lightB: {
    top: 430,
    right: 20,
    backgroundColor: 'rgba(190,110,255,0.42)',
    boxShadow: [{ offsetX: 0, offsetY: 0, blurRadius: 200, spreadDistance: 100, color: 'rgba(190,110,255,0.42)' }],
  },
  lightC: {
    bottom: 120,
    left: 60,
    backgroundColor: 'rgba(255,120,170,0.34)',
    boxShadow: [{ offsetX: 0, offsetY: 0, blurRadius: 200, spreadDistance: 90, color: 'rgba(255,120,170,0.34)' }],
  },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
