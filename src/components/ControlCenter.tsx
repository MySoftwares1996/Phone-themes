import Ionicons from '@expo/vector-icons/Ionicons';
import * as IntentLauncher from 'expo-intent-launcher';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit, type ControlStatus, type RingerMode, type SystemPanel } from '../../modules/launcher-kit';
import type { SheetController } from '../hooks/useHomeSheets';
import { useTheme } from '../theme/ThemeContext';
import { Slider } from './Slider';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** iOS system colors (dark appearance). */
const IOS = {
  orange: '#FF9F0A',
  green: '#30D158',
  blue: '#0A84FF',
  indigo: '#5E5CE6',
  red: '#FF453A',
  module: 'rgba(255,255,255,0.15)',
  circle: 'rgba(255,255,255,0.22)',
  sliderTrack: 'rgba(255,255,255,0.22)',
  sliderFill: '#FFFFFF',
  text: '#FFFFFF',
  textMuted: 'rgba(255,255,255,0.6)',
  iconOnLight: '#1C1C1E',
  sliderIcon: '#8E8E93',
};

const RINGER_NEXT: Record<RingerMode, RingerMode> = { normal: 'vibrate', vibrate: 'silent', silent: 'normal' };
const RINGER: Record<RingerMode, { icon: IconName; label: string; color: string | null }> = {
  normal: { icon: 'notifications', label: 'Ring', color: null },
  vibrate: { icon: 'phone-portrait', label: 'Vibrate', color: IOS.orange },
  silent: { icon: 'notifications-off', label: 'Silent', color: IOS.red },
};

function readStatus(): ControlStatus | null {
  try {
    return LauncherKit?.getControlStatus() ?? null;
  } catch {
    return null;
  }
}

/** Rounded translucent module that shrinks slightly while pressed, like iOS. */
function Module({
  onPress,
  style,
  children,
  label,
  selected,
}: {
  onPress?: () => void;
  style?: object;
  children: ReactNode;
  label?: string;
  selected?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.module, style, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

/** Round button (inside the connectivity module, or alone in the bottom row). */
function Circle({
  icon,
  size,
  activeColor,
  active,
  label,
  onPress,
  lightWhenActive,
}: {
  icon: IconName;
  size: number;
  activeColor?: string;
  active: boolean;
  label: string;
  onPress: () => void;
  /** iOS style for flashlight / rotation lock: white circle with a dark or colored icon. */
  lightWhenActive?: { iconColor: string };
}) {
  const bg = active ? (lightWhenActive ? '#FFFFFF' : activeColor) : IOS.circle;
  const fg = active && lightWhenActive ? lightWhenActive.iconColor : IOS.text;
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: active }}
      onPress={onPress}
      style={({ pressed }) => [
        { width: size, height: size, borderRadius: size / 2, backgroundColor: bg },
        styles.center,
        pressed && styles.pressed,
      ]}
    >
      <Ionicons name={icon} size={size * 0.46} color={fg} />
    </Pressable>
  );
}

/**
 * iOS-style control centre, pulled down from the top of the home screen.
 * The home screen fades behind a frosted backdrop while the modules drop in.
 * Live controls where Android allows apps to change the setting directly
 * (flashlight, sound mode, Do Not Disturb, rotation lock, brightness, volume);
 * Wi-Fi, Bluetooth, mobile data, airplane mode and location show their state
 * and open Android's own panel.
 */
export function ControlCenter({
  controller,
  open,
  onClose,
}: {
  controller: SheetController;
  open: boolean;
  onClose: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [status, setStatus] = useState<ControlStatus | null>(null);
  /** Stops a slider drag from reopening the permission page on every move. */
  const blocked = useRef(false);

  const refresh = useCallback(() => setStatus(readStatus()), []);

  // Keep the state live while open (it can also change from the system shade).
  useEffect(() => {
    if (!open) return;
    const first = setTimeout(refresh, 0);
    const id = setInterval(refresh, 1500);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [open, refresh]);

  const act = (fn: () => unknown) => {
    fn();
    setTimeout(refresh, 150);
  };
  const panel = (kind: SystemPanel) => act(() => LauncherKit?.openSystemPanel(kind));

  const onBrightness = useCallback((v: number) => {
    if (blocked.current || !LauncherKit) return;
    if (!LauncherKit.setBrightness(v)) blocked.current = true; // permission page opened
  }, []);
  const onVolume = useCallback((v: number) => {
    LauncherKit?.setMediaVolume(v);
  }, []);
  const onSliderEnd = useCallback(() => {
    blocked.current = false;
    refresh();
  }, [refresh]);

  // Grid: 4 columns of square units, like iOS.
  const pad = 22;
  const gap = 14;
  const unit = Math.min(92, (width - pad * 2 - gap * 3) / 4);
  const double = unit * 2 + gap;
  const radius = unit * 0.32;
  const circle = unit * 0.62;
  const gridWidth = unit * 4 + gap * 3;

  // Pull progress: 0 closed → 1 open. The backdrop fades in place; modules drop in.
  const progress = controller.translateY.interpolate({
    inputRange: [-height, 0],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const contentStyle = {
    opacity: progress.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 0.6, 1] }),
    transform: [
      { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-height * 0.25, 0] }) },
      { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) },
    ],
  };

  const ringer = RINGER[status?.ringerMode ?? 'normal'];
  const battery = status?.batteryLevel;
  const batteryIcon: IconName = status?.charging
    ? 'battery-charging'
    : battery != null && battery > 60
      ? 'battery-full'
      : battery != null && battery < 15
        ? 'battery-dead'
        : 'battery-half';

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents={open ? 'auto' : 'none'}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      {...controller.sheetHandlers}
    >
      {/* Frosted backdrop: the theme's wallpaper, darkened, hides the home screen like iOS's blur. */}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: progress }]}>
        <LinearGradient colors={theme.wallpaper} style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, styles.dim]} />
        {/* Tap empty space to close. */}
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close control centre" />
      </Animated.View>

      <Animated.View
        pointerEvents="box-none"
        style={[styles.content, { paddingTop: insets.top + 28 }, contentStyle]}
      >
        {!status ? (
          <Text style={styles.note}>The control centre is available in the Android build of the launcher.</Text>
        ) : (
          <View style={{ width: gridWidth, gap }}>
            {/* Row 1: connectivity (2×2) | Do Not Disturb + sound mode */}
            <View style={[styles.row, { gap }]}>
              <View style={[styles.module, styles.connectivity, { width: double, height: double, borderRadius: radius, padding: (double - circle * 2) / 3 }]}>
                <View style={styles.connRow}>
                  <Circle icon="airplane" size={circle} active={status.airplane} activeColor={IOS.orange} label="Airplane mode" onPress={() => panel('airplane')} />
                  <Circle icon="cellular" size={circle} active={!status.airplane} activeColor={IOS.green} label="Mobile data" onPress={() => panel('internet')} />
                </View>
                <View style={styles.connRow}>
                  <Circle icon="wifi" size={circle} active={status.wifi} activeColor={IOS.blue} label="Wi-Fi" onPress={() => panel('wifi')} />
                  <Circle icon="bluetooth" size={circle} active={!!status.bluetooth} activeColor={IOS.blue} label="Bluetooth" onPress={() => panel('bluetooth')} />
                </View>
              </View>

              <View style={{ width: double, gap }}>
                <Module
                  label="Do Not Disturb"
                  selected={status.doNotDisturb}
                  onPress={() => act(() => LauncherKit?.setDoNotDisturb(!status.doNotDisturb))}
                  style={[styles.wide, { height: unit, borderRadius: radius, backgroundColor: status.doNotDisturb ? '#FFFFFF' : IOS.module }]}
                >
                  <View style={[styles.wideIcon, { width: unit * 0.5, height: unit * 0.5, borderRadius: unit * 0.25, backgroundColor: status.doNotDisturb ? IOS.indigo : IOS.circle }]}>
                    <Ionicons name="moon" size={unit * 0.26} color="#FFFFFF" />
                  </View>
                  <View style={styles.wideText}>
                    <Text numberOfLines={1} style={[styles.title, status.doNotDisturb && styles.titleOnLight]}>Focus</Text>
                    <Text numberOfLines={1} style={[styles.subtitle, status.doNotDisturb && styles.subtitleOnLight]}>
                      {status.doNotDisturb ? 'Do Not Disturb' : 'Off'}
                    </Text>
                  </View>
                </Module>

                <Module
                  label={`Sound mode: ${ringer.label}`}
                  onPress={() => act(() => LauncherKit?.setRingerMode(RINGER_NEXT[status.ringerMode]))}
                  style={[styles.wide, { height: unit, borderRadius: radius }]}
                >
                  <View style={[styles.wideIcon, { width: unit * 0.5, height: unit * 0.5, borderRadius: unit * 0.25, backgroundColor: ringer.color ?? IOS.circle }]}>
                    <Ionicons name={ringer.icon} size={unit * 0.26} color="#FFFFFF" />
                  </View>
                  <View style={styles.wideText}>
                    <Text numberOfLines={1} style={styles.title}>{ringer.label}</Text>
                    <Text numberOfLines={1} style={styles.subtitle}>Tap to change</Text>
                  </View>
                </Module>
              </View>
            </View>

            {/* Row 2: rotation lock, location / battery | brightness | volume */}
            <View style={[styles.row, { gap }]}>
              <View style={{ width: double, gap }}>
                <View style={[styles.row, { gap }]}>
                  <Module
                    label="Rotation lock"
                    selected={!status.autoRotate}
                    onPress={() => act(() => LauncherKit?.setAutoRotate(!status.autoRotate))}
                    style={[styles.center, { width: unit, height: unit, borderRadius: radius, backgroundColor: status.autoRotate ? IOS.module : '#FFFFFF' }]}
                  >
                    <Ionicons name={status.autoRotate ? 'lock-open' : 'lock-closed'} size={unit * 0.36} color={status.autoRotate ? IOS.text : IOS.red} />
                  </Module>
                  <Module
                    label="Location"
                    selected={status.location}
                    onPress={() => panel('location')}
                    style={[styles.center, { width: unit, height: unit, borderRadius: radius, backgroundColor: status.location ? IOS.blue : IOS.module }]}
                  >
                    <Ionicons name="location" size={unit * 0.36} color={IOS.text} />
                  </Module>
                </View>
                <Module
                  label="Battery"
                  onPress={() => panel('battery')}
                  style={[styles.wide, { height: unit, borderRadius: radius }]}
                >
                  <Ionicons name={batteryIcon} size={unit * 0.4} color={status.charging ? IOS.green : IOS.text} />
                  <View style={styles.wideText}>
                    <Text style={styles.big}>{battery != null ? `${battery}%` : '–'}</Text>
                    <Text numberOfLines={1} style={styles.subtitle}>{status.charging ? 'Charging' : 'Battery'}</Text>
                  </View>
                </Module>
              </View>

              <Slider
                orientation="vertical"
                accessibilityLabel="Brightness"
                value={status.brightness}
                onChange={onBrightness}
                onEnd={onSliderEnd}
                trackColor={IOS.sliderTrack}
                fillColor={IOS.sliderFill}
                style={{ width: unit, height: double, borderRadius: radius }}
                icon={(v) => <Ionicons name="sunny" size={unit * 0.3} color={v > 0.18 ? IOS.sliderIcon : IOS.text} />}
              />
              <Slider
                orientation="vertical"
                accessibilityLabel="Volume"
                value={status.mediaVolume}
                onChange={onVolume}
                onEnd={onSliderEnd}
                trackColor={IOS.sliderTrack}
                fillColor={IOS.sliderFill}
                style={{ width: unit, height: double, borderRadius: radius }}
                icon={(v) => (
                  <Ionicons name={v > 0 ? 'volume-high' : 'volume-mute'} size={unit * 0.3} color={v > 0.18 ? IOS.sliderIcon : IOS.text} />
                )}
              />
            </View>

            {/* Row 3: flashlight, alarms, camera, settings */}
            <View style={[styles.row, { gap }]}>
              {[
                {
                  icon: 'flashlight' as IconName,
                  label: 'Flashlight',
                  active: status.torch,
                  onPress: () => status.hasTorch && act(() => LauncherKit?.setTorch(!status.torch)),
                },
                { icon: 'alarm' as IconName, label: 'Alarms', active: false, onPress: () => panel('alarms') },
                {
                  icon: 'camera' as IconName,
                  label: 'Camera',
                  active: false,
                  onPress: () => {
                    onClose();
                    IntentLauncher.startActivityAsync('android.media.action.STILL_IMAGE_CAMERA').catch(() => {});
                  },
                },
                { icon: 'settings-sharp' as IconName, label: 'Settings', active: false, onPress: () => panel('settings') },
              ].map((b) => (
                <View key={b.label} style={[styles.center, { width: unit, height: unit }]}>
                  <Circle
                    icon={b.icon}
                    size={unit}
                    active={b.active}
                    label={b.label}
                    onPress={b.onPress}
                    lightWhenActive={{ iconColor: IOS.iconOnLight }}
                  />
                </View>
              ))}
            </View>

            {!status.canWriteSettings && (
              <Pressable accessibilityRole="button" onPress={() => LauncherKit?.setBrightness(status.brightness)}>
                <Text style={styles.note}>
                  Allow “Modify system settings” to use brightness and rotation lock. Tap here.
                </Text>
              </Pressable>
            )}
          </View>
        )}
      </Animated.View>

      <Animated.View style={[styles.handleArea, { paddingBottom: insets.bottom + 10, opacity: progress }]} pointerEvents="box-none">
        <Pressable accessibilityRole="button" accessibilityLabel="Close control centre" onPress={onClose} hitSlop={16}>
          <View style={styles.handle} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  dim: { backgroundColor: 'rgba(0,0,0,0.5)' },
  content: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center' },
  row: { flexDirection: 'row' },
  center: { alignItems: 'center', justifyContent: 'center' },
  module: { backgroundColor: IOS.module, overflow: 'hidden' },
  pressed: { transform: [{ scale: 0.94 }], opacity: 0.85 },
  connectivity: { justifyContent: 'space-between' },
  connRow: { flexDirection: 'row', justifyContent: 'space-between' },
  wide: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 10 },
  wideIcon: { alignItems: 'center', justifyContent: 'center' },
  wideText: { flex: 1 },
  title: { color: IOS.text, fontSize: 14, fontWeight: '600' },
  titleOnLight: { color: IOS.iconOnLight },
  subtitle: { color: IOS.textMuted, fontSize: 12, marginTop: 1 },
  subtitleOnLight: { color: 'rgba(28,28,30,0.6)' },
  big: { color: IOS.text, fontSize: 20, fontWeight: '600' },
  note: { color: IOS.textMuted, fontSize: 12, textAlign: 'center', lineHeight: 16, paddingHorizontal: 8 },
  handleArea: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  handle: { width: 40, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.5)' },
});
