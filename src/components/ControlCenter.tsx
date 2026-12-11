import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import * as IntentLauncher from 'expo-intent-launcher';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from 'react';
import { Animated, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit, type ControlStatus, type RingerMode, type SystemPanel } from '../../modules/launcher-kit';
import { useTopEdge } from '../hooks/useEdgeTrigger';
import type { SheetController } from '../hooks/useHomeSheets';
import { useTheme, useThemedStyles } from '../theme/ThemeContext';
import type { LauncherTheme } from '../theme/themes';
import { Glass } from './Glass';
import { Slider } from './Slider';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** iOS system colors; text and surfaces come from the theme. */
const IOS = {
  orange: '#FF9F0A',
  green: '#30D158',
  blue: '#0A84FF',
  indigo: '#5E5CE6',
  red: '#FF453A',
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

/** A glass module that shrinks slightly while pressed, like iOS. */
function Module({
  onPress,
  width,
  height,
  radius,
  tint,
  style,
  children,
  label,
  selected,
  lit,
}: {
  onPress?: () => void;
  width: number;
  height: number;
  radius: number;
  tint?: string;
  style?: object;
  children: ReactNode;
  label?: string;
  selected?: boolean;
  /** On, in the "white glass" way (soft UI: stays pressed in). */
  lit?: boolean;
}) {
  const theme = useTheme();
  const styles = useThemedStyles(makeStyles);
  const soft = theme.style === 'soft';
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [{ width, height }, pressed && styles.pressed]}
    >
      {({ pressed }) => (
        <Glass
          radius={radius}
          tint={tint ?? (lit && !soft ? theme.colors.light : undefined)}
          inset={pressed || (soft && lit)}
          style={[{ width, height }, style]}
        >
          {children}
        </Glass>
      )}
    </Pressable>
  );
}

/** Round glass button: colored glass when active (or white glass, for flashlight-style toggles). */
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
  /** iOS style for flashlight: white glass with a dark icon (soft UI: pressed in, accent icon). */
  lightWhenActive?: boolean;
}) {
  const theme = useTheme();
  const c = theme.colors;
  const styles = useThemedStyles(makeStyles);
  const soft = theme.style === 'soft';
  const lit = active && lightWhenActive;
  const tint = active ? (lightWhenActive ? (soft ? undefined : c.light) : activeColor) : undefined;
  const fg = lit ? (soft ? c.accent : c.onLight) : active ? '#FFFFFF' : c.text;
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: active }}
      onPress={onPress}
      style={({ pressed }) => pressed && styles.pressed}
    >
      {({ pressed }) => (
        <Glass
          radius={size / 2}
          tint={tint}
          intensity={1.2}
          inset={pressed || (soft && !!lit)}
          style={[{ width: size, height: size }, styles.center]}
        >
          <Ionicons name={icon} size={size * 0.46} color={fg} />
        </Glass>
      )}
    </Pressable>
  );
}

/**
 * iOS 26-style "liquid glass" control centre, pulled down from the top of the
 * home screen. The live home screen blurs behind it while glass modules drop in.
 * Live controls where Android allows apps to change the setting directly
 * (flashlight, sound mode, Do Not Disturb, rotation lock, brightness, volume);
 * Wi-Fi, Bluetooth, mobile data, airplane mode and location show their state
 * and open Android's own panel.
 */
export function ControlCenter({
  controller,
  open,
  onClose,
  blurTarget,
}: {
  controller: SheetController;
  open: boolean;
  onClose: () => void;
  /**
   * The home screen view to blur behind the control centre (Android). Absent
   * when opened over another app: the window itself blurs what's behind it.
   */
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const theme = useTheme();
  const c = theme.colors;
  const soft = theme.style === 'soft';
  const styles = useThemedStyles(makeStyles);
  const [status, setStatus] = useState<ControlStatus | null>(null);
  /** Stops a slider drag from reopening the permission page on every move. */
  const blocked = useRef(false);
  const topEdge = useTopEdge(open);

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
      {/* The live home screen, blurred (Android 12+; older phones get a tinted veil). */}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: progress }]}>
        {blurTarget ? (
          <>
            <BlurView
              blurTarget={blurTarget}
              blurMethod="dimezisBlurViewSdk31Plus"
              intensity={85}
              tint={theme.blurTint}
              style={StyleSheet.absoluteFill}
            />
            <View style={[StyleSheet.absoluteFill, styles.dim]} />
          </>
        ) : (
          <View style={[StyleSheet.absoluteFill, styles.dimOverApp]} />
        )}
        {/* Tap empty space to close. */}
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close control centre" />
      </Animated.View>

      <Animated.View pointerEvents="box-none" style={[styles.content, { paddingTop: insets.top + 28 }, contentStyle]}>
        {!status ? (
          <Text style={styles.note}>The control centre is available in the Android build of the launcher.</Text>
        ) : (
          <View style={{ width: gridWidth, gap }}>
            {/* Row 1: connectivity (2×2) | Do Not Disturb + sound mode */}
            <View style={[styles.row, { gap }]}>
              <Glass
                radius={radius}
                style={[styles.connectivity, { width: double, height: double, padding: (double - circle * 2) / 3 }]}
              >
                <View style={styles.connRow}>
                  <Circle
                    icon="airplane"
                    size={circle}
                    active={status.airplane}
                    activeColor={IOS.orange}
                    label="Airplane mode"
                    onPress={() => panel('airplane')}
                  />
                  <Circle
                    icon="cellular"
                    size={circle}
                    active={!status.airplane}
                    activeColor={IOS.green}
                    label="Mobile data"
                    onPress={() => panel('internet')}
                  />
                </View>
                <View style={styles.connRow}>
                  <Circle
                    icon="wifi"
                    size={circle}
                    active={status.wifi}
                    activeColor={IOS.blue}
                    label="Wi-Fi"
                    onPress={() => panel('wifi')}
                  />
                  <Circle
                    icon="bluetooth"
                    size={circle}
                    active={!!status.bluetooth}
                    activeColor={IOS.blue}
                    label="Bluetooth"
                    onPress={() => panel('bluetooth')}
                  />
                </View>
              </Glass>

              <View style={{ width: double, gap }}>
                <Module
                  label="Do Not Disturb"
                  selected={status.doNotDisturb}
                  onPress={() => act(() => LauncherKit?.setDoNotDisturb(!status.doNotDisturb))}
                  width={double}
                  height={unit}
                  radius={radius}
                  lit={status.doNotDisturb}
                  style={styles.wide}
                >
                  <View
                    style={[
                      styles.wideIcon,
                      {
                        width: unit * 0.5,
                        height: unit * 0.5,
                        borderRadius: unit * 0.25,
                        backgroundColor: status.doNotDisturb ? IOS.indigo : c.fillStrong,
                      },
                    ]}
                  >
                    <Ionicons name="moon" size={unit * 0.26} color={status.doNotDisturb ? '#FFFFFF' : c.text} />
                  </View>
                  <View style={styles.wideText}>
                    <Text numberOfLines={1} style={[styles.title, status.doNotDisturb && !soft && styles.titleOnLight]}>
                      Focus
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[styles.subtitle, status.doNotDisturb && !soft && styles.subtitleOnLight]}
                    >
                      {status.doNotDisturb ? 'Do Not Disturb' : 'Off'}
                    </Text>
                  </View>
                </Module>

                <Module
                  label={`Sound mode: ${ringer.label}`}
                  onPress={() => act(() => LauncherKit?.setRingerMode(RINGER_NEXT[status.ringerMode]))}
                  width={double}
                  height={unit}
                  radius={radius}
                  style={styles.wide}
                >
                  <View
                    style={[
                      styles.wideIcon,
                      {
                        width: unit * 0.5,
                        height: unit * 0.5,
                        borderRadius: unit * 0.25,
                        backgroundColor: ringer.color ?? c.fillStrong,
                      },
                    ]}
                  >
                    <Ionicons name={ringer.icon} size={unit * 0.26} color={ringer.color ? '#FFFFFF' : c.text} />
                  </View>
                  <View style={styles.wideText}>
                    <Text numberOfLines={1} style={styles.title}>
                      {ringer.label}
                    </Text>
                    <Text numberOfLines={1} style={styles.subtitle}>
                      Tap to change
                    </Text>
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
                    width={unit}
                    height={unit}
                    radius={radius}
                    lit={!status.autoRotate}
                    style={styles.center}
                  >
                    <Ionicons
                      name={status.autoRotate ? 'lock-open' : 'lock-closed'}
                      size={unit * 0.36}
                      color={status.autoRotate ? c.text : IOS.red}
                    />
                  </Module>
                  <Module
                    label="Location"
                    selected={status.location}
                    onPress={() => panel('location')}
                    width={unit}
                    height={unit}
                    radius={radius}
                    tint={status.location ? IOS.blue : undefined}
                    style={styles.center}
                  >
                    <Ionicons name="location" size={unit * 0.36} color={status.location ? '#FFFFFF' : c.text} />
                  </Module>
                </View>
                <Module
                  label="Battery"
                  onPress={() => panel('battery')}
                  width={double}
                  height={unit}
                  radius={radius}
                  style={styles.wide}
                >
                  <Ionicons name={batteryIcon} size={unit * 0.4} color={status.charging ? IOS.green : c.text} />
                  <View style={styles.wideText}>
                    <Text style={styles.big}>{battery != null ? `${battery}%` : '–'}</Text>
                    <Text numberOfLines={1} style={styles.subtitle}>
                      {status.charging ? 'Charging' : 'Battery'}
                    </Text>
                  </View>
                </Module>
              </View>

              <Slider
                orientation="vertical"
                accessibilityLabel="Brightness"
                value={status.brightness}
                onChange={onBrightness}
                onEnd={onSliderEnd}
                trackColor={c.sliderTrack}
                fillColor={c.sliderFill}
                style={[styles.sliderGlass, { width: unit, height: double, borderRadius: radius }]}
                icon={(v) => <Ionicons name="sunny" size={unit * 0.3} color={v > 0.18 ? c.sliderIcon : c.text} />}
              />
              <Slider
                orientation="vertical"
                accessibilityLabel="Volume"
                value={status.mediaVolume}
                onChange={onVolume}
                onEnd={onSliderEnd}
                trackColor={c.sliderTrack}
                fillColor={c.sliderFill}
                style={[styles.sliderGlass, { width: unit, height: double, borderRadius: radius }]}
                icon={(v) => (
                  <Ionicons
                    name={v > 0 ? 'volume-high' : 'volume-mute'}
                    size={unit * 0.3}
                    color={v > 0.18 ? c.sliderIcon : c.text}
                  />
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
                {
                  icon: 'settings-sharp' as IconName,
                  label: 'Settings',
                  active: false,
                  onPress: () => panel('settings'),
                },
              ].map((b) => (
                <View key={b.label} style={[styles.center, { width: unit, height: unit }]}>
                  <Circle
                    icon={b.icon}
                    size={unit}
                    active={b.active}
                    label={b.label}
                    onPress={b.onPress}
                    lightWhenActive
                  />
                </View>
              ))}
            </View>

            {topEdge && (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  onClose();
                  LauncherKit?.expandSystemShade(true);
                }}
              >
                <Text style={styles.note}>Open Android’s quick settings</Text>
              </Pressable>
            )}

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
    </View>
  );
}

const makeStyles = ({ colors: c, style }: LauncherTheme) =>
  StyleSheet.create({
  dim: { backgroundColor: c.scrim },
  dimOverApp: { backgroundColor: c.scrimOverApp },
  content: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center' },
  row: { flexDirection: 'row' },
  center: { alignItems: 'center', justifyContent: 'center' },
  pressed: style === 'soft' ? { transform: [{ scale: 0.98 }] } : { transform: [{ scale: 0.94 }], opacity: 0.85 },
  connectivity: { justifyContent: 'space-between' },
  connRow: { flexDirection: 'row', justifyContent: 'space-between' },
  wide: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 10 },
  wideIcon: { alignItems: 'center', justifyContent: 'center' },
  wideText: { flex: 1 },
  // Soft UI: a groove pressed into the background; glass: a light rim.
  sliderGlass:
    style === 'soft'
      ? {
          backgroundColor: c.surface,
          boxShadow: `inset 5px 5px 10px ${c.shadowDark}, inset -5px -5px 10px ${c.shadowLight}`,
        }
      : {
          borderWidth: 1,
          borderTopColor: 'rgba(255,255,255,0.7)',
          borderLeftColor: 'rgba(255,255,255,0.45)',
          borderRightColor: 'rgba(255,255,255,0.18)',
          borderBottomColor: 'rgba(255,255,255,0.14)',
        },
  title: { color: c.text, fontSize: 14, fontWeight: '600' },
  titleOnLight: { color: c.onLight },
  subtitle: { color: c.textMuted, fontSize: 12, marginTop: 1 },
  subtitleOnLight: { color: 'rgba(28,28,30,0.6)' },
  big: { color: c.text, fontSize: 20, fontWeight: '600' },
  note: { color: c.textMuted, fontSize: 12, textAlign: 'center', lineHeight: 16, paddingHorizontal: 8 },
});
