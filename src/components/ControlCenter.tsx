import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LauncherKit, type ControlStatus, type RingerMode, type SystemPanel } from '../../modules/launcher-kit';
import type { SheetController } from '../hooks/useHomeSheets';
import { useTheme } from '../theme/ThemeContext';
import { Slider } from './Slider';

const RINGER_NEXT: Record<RingerMode, RingerMode> = { normal: 'vibrate', vibrate: 'silent', silent: 'normal' };
const RINGER_TEXT: Record<RingerMode, { glyph: string; label: string }> = {
  normal: { glyph: '🔔', label: 'Sound' },
  vibrate: { glyph: '📳', label: 'Vibrate' },
  silent: { glyph: '🔕', label: 'Silent' },
};

function readStatus(): ControlStatus | null {
  try {
    return LauncherKit?.getControlStatus() ?? null;
  } catch {
    return null;
  }
}

/** A large tile: Wi-Fi, Bluetooth, mobile data, flashlight. */
function BigTile({
  glyph,
  title,
  subtitle,
  active,
  disabled,
  onPress,
}: {
  glyph: string;
  title: string;
  subtitle: string;
  active: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const fg = active ? '#0B1B2B' : theme.colors.text;
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: active, disabled }}
      accessibilityLabel={title}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.bigTile,
        { backgroundColor: active ? theme.colors.accent : theme.colors.iconBackground },
        (pressed || disabled) && styles.dim,
      ]}
    >
      <View style={[styles.bigGlyph, { backgroundColor: active ? 'rgba(255,255,255,0.45)' : theme.colors.iconBackground }]}>
        <Text style={styles.glyphText}>{glyph}</Text>
      </View>
      <View style={styles.bigText}>
        <Text numberOfLines={1} style={[styles.bigTitle, { color: fg }]}>{title}</Text>
        <Text numberOfLines={1} style={[styles.bigSubtitle, { color: active ? 'rgba(11,27,43,0.75)' : theme.colors.textMuted }]}>
          {subtitle}
        </Text>
      </View>
    </Pressable>
  );
}

/** A round toggle with a label underneath. */
function RoundToggle({
  glyph,
  label,
  active,
  onPress,
}: {
  glyph: string;
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: active }}
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.round, pressed && styles.dim]}
    >
      <View style={[styles.roundCircle, { backgroundColor: active ? theme.colors.accent : theme.colors.iconBackground }]}>
        <Text style={styles.glyphText}>{glyph}</Text>
      </View>
      <Text numberOfLines={1} style={[styles.roundLabel, { color: theme.colors.text }]}>{label}</Text>
    </Pressable>
  );
}

function Shortcut({ glyph, label, onPress }: { glyph: string; label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.shortcut, { backgroundColor: theme.colors.iconBackground }, pressed && styles.dim]}
    >
      <Text style={styles.shortcutGlyph}>{glyph}</Text>
      <Text numberOfLines={1} style={[styles.shortcutLabel, { color: theme.colors.text }]}>{label}</Text>
    </Pressable>
  );
}

/**
 * The control centre: pulled down from the top of the home screen.
 * Live controls where Android allows apps to change the setting directly
 * (flashlight, sound mode, Do Not Disturb, auto-rotate, brightness, volume);
 * for Wi-Fi, Bluetooth, mobile data, location and airplane mode, tiles show the
 * current state and open Android's own panel.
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
  const [status, setStatus] = useState<ControlStatus | null>(null);
  const [now, setNow] = useState(() => new Date());
  /** Stops a slider drag from reopening the permission page on every move. */
  const blocked = useRef(false);
  /** Swipe up closes the sheet only once its content is scrolled to the end. */
  const scroll = useRef({ layout: 0, content: 0, offset: 0 });
  const updateScrollEnd = () => {
    const { layout, content, offset } = scroll.current;
    controller.setAtScrollStart(offset + layout >= content - 2);
  };

  const refresh = useCallback(() => {
    setStatus(readStatus());
    setNow(new Date());
  }, []);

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

  const time = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const date = now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
  const ringer = status ? RINGER_TEXT[status.ringerMode] : RINGER_TEXT.normal;

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, { transform: [{ translateY: controller.translateY }] }]}
      pointerEvents={open ? 'auto' : 'none'}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      {...controller.sheetHandlers}
    >
      <LinearGradient colors={[theme.wallpaper[0], theme.wallpaper[0], theme.wallpaper[1]]} style={styles.fill}>
        <SafeAreaView style={styles.fill}>
          <ScrollView
            contentContainerStyle={styles.content}
            onLayout={(e) => {
              scroll.current.layout = e.nativeEvent.layout.height;
              updateScrollEnd();
            }}
            onContentSizeChange={(_, h) => {
              scroll.current.content = h;
              updateScrollEnd();
            }}
            onScroll={(e) => {
              scroll.current.offset = e.nativeEvent.contentOffset.y;
              updateScrollEnd();
            }}
            scrollEventThrottle={32}
          >
            <View style={styles.header}>
              <View>
                <Text style={[styles.time, { color: theme.colors.text }]}>{time}</Text>
                <Text style={[styles.date, { color: theme.colors.textMuted }]}>{date}</Text>
              </View>
              <View style={styles.headerRight}>
                {status?.batteryLevel != null && (
                  <Pressable accessibilityRole="button" onPress={() => panel('battery')} hitSlop={8}>
                    <Text style={[styles.battery, { color: theme.colors.text }]}>
                      {status.charging ? '⚡' : '🔋'} {status.batteryLevel}%
                    </Text>
                  </Pressable>
                )}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Settings"
                  onPress={() => panel('settings')}
                  style={[styles.gear, { backgroundColor: theme.colors.iconBackground }]}
                >
                  <Text style={styles.glyphText}>⚙️</Text>
                </Pressable>
              </View>
            </View>

            {!status ? (
              <Text style={[styles.note, { color: theme.colors.textMuted }]}>
                The control centre is available in the Android build of the launcher.
              </Text>
            ) : (
              <>
                <View style={styles.grid}>
                  <BigTile glyph="📶" title="Wi-Fi" subtitle={status.wifi ? 'On' : 'Off'} active={status.wifi} onPress={() => panel('wifi')} />
                  <BigTile
                    glyph="🔵"
                    title="Bluetooth"
                    subtitle={status.bluetooth == null ? 'Settings' : status.bluetooth ? 'On' : 'Off'}
                    active={!!status.bluetooth}
                    onPress={() => panel('bluetooth')}
                  />
                  <BigTile
                    glyph="📡"
                    title="Mobile data"
                    subtitle={status.airplane ? 'Airplane mode' : 'Internet'}
                    active={!status.airplane}
                    onPress={() => panel('internet')}
                  />
                  <BigTile
                    glyph="🔦"
                    title="Flashlight"
                    subtitle={!status.hasTorch ? 'Not available' : status.torch ? 'On' : 'Off'}
                    active={status.torch}
                    disabled={!status.hasTorch}
                    onPress={() => act(() => LauncherKit?.setTorch(!status.torch))}
                  />
                </View>

                <View style={[styles.panel, { backgroundColor: theme.colors.dockBackground }]}>
                  <View style={styles.roundRow}>
                    <RoundToggle
                      glyph={ringer.glyph}
                      label={ringer.label}
                      active={status.ringerMode !== 'normal'}
                      onPress={() => act(() => LauncherKit?.setRingerMode(RINGER_NEXT[status.ringerMode]))}
                    />
                    <RoundToggle
                      glyph="🌙"
                      label="Do not disturb"
                      active={status.doNotDisturb}
                      onPress={() => act(() => LauncherKit?.setDoNotDisturb(!status.doNotDisturb))}
                    />
                    <RoundToggle
                      glyph="🔄"
                      label="Auto-rotate"
                      active={status.autoRotate}
                      onPress={() => act(() => LauncherKit?.setAutoRotate(!status.autoRotate))}
                    />
                    <RoundToggle glyph="📍" label="Location" active={status.location} onPress={() => panel('location')} />
                    <RoundToggle glyph="✈️" label="Airplane" active={status.airplane} onPress={() => panel('airplane')} />
                  </View>
                </View>

                <View style={styles.sliders}>
                  <Slider
                    accessibilityLabel="Brightness"
                    value={status.brightness}
                    onChange={onBrightness}
                    onEnd={onSliderEnd}
                    icon={<Text style={styles.sliderIcon}>☀️</Text>}
                  />
                  {status.autoBrightness && status.canWriteSettings && (
                    <Text style={[styles.note, { color: theme.colors.textMuted }]}>
                      Auto-brightness is on; moving the slider switches it off.
                    </Text>
                  )}
                  {!status.canWriteSettings && (
                    <Text style={[styles.note, { color: theme.colors.textMuted }]}>
                      Brightness and auto-rotate need “Modify system settings”. Touch either to allow it.
                    </Text>
                  )}
                  <Slider
                    accessibilityLabel="Media volume"
                    value={status.mediaVolume}
                    onChange={onVolume}
                    onEnd={onSliderEnd}
                    icon={<Text style={styles.sliderIcon}>{status.mediaVolume > 0 ? '🔊' : '🔇'}</Text>}
                  />
                </View>

                <View style={styles.shortcuts}>
                  <Shortcut glyph="⏰" label="Alarms" onPress={() => panel('alarms')} />
                  <Shortcut glyph="🖥️" label="Display" onPress={() => panel('display')} />
                  <Shortcut glyph="🎚️" label="Sound" onPress={() => panel('sound')} />
                  <Shortcut
                    glyph="🔔"
                    label="Notifications"
                    onPress={() => {
                      onClose();
                      LauncherKit?.expandSystemShade(false);
                    }}
                  />
                </View>
              </>
            )}
          </ScrollView>

          <Pressable accessibilityRole="button" accessibilityLabel="Close control centre" onPress={onClose} style={styles.handleArea}>
            <View style={[styles.handle, { backgroundColor: theme.colors.textMuted }]} />
          </Pressable>
        </SafeAreaView>
      </LinearGradient>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: 16, paddingBottom: 8 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, paddingHorizontal: 4 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  time: { fontSize: 40, fontWeight: '300' },
  date: { fontSize: 14, marginTop: 2 },
  battery: { fontSize: 15, fontWeight: '600' },
  gear: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  bigTile: { width: '48.5%', flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 22, minHeight: 72 },
  bigGlyph: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  bigText: { flex: 1 },
  bigTitle: { fontSize: 15, fontWeight: '700' },
  bigSubtitle: { fontSize: 12, marginTop: 2 },
  glyphText: { fontSize: 18 },
  dim: { opacity: 0.6 },
  panel: { marginTop: 12, borderRadius: 22, paddingVertical: 14, paddingHorizontal: 6 },
  roundRow: { flexDirection: 'row', justifyContent: 'space-between' },
  round: { flex: 1, alignItems: 'center' },
  roundCircle: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  roundLabel: { fontSize: 11, marginTop: 6, maxWidth: 70, textAlign: 'center' },
  sliders: { marginTop: 12, gap: 10 },
  sliderIcon: { fontSize: 18 },
  note: { fontSize: 12, lineHeight: 16, paddingHorizontal: 4 },
  shortcuts: { flexDirection: 'row', gap: 10, marginTop: 12 },
  shortcut: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 18 },
  shortcutGlyph: { fontSize: 20 },
  shortcutLabel: { fontSize: 11, marginTop: 4 },
  handleArea: { alignItems: 'center', paddingVertical: 12 },
  handle: { width: 40, height: 4, borderRadius: 2, opacity: 0.6 },
});
