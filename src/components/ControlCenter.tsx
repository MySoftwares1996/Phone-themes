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
import {
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit, type ControlStatus, type RingerMode, type SystemPanel } from '../../modules/launcher-kit';
import { useTopEdge } from '../hooks/useEdgeTrigger';
import { usePanelSwitch } from '../hooks/usePanelSwitch';
import type { SheetController } from '../hooks/useHomeSheets';
import { useNowPlaying } from '../widgets/useWidgetData';
import { Frost } from './Frost';
import { Slider } from './Slider';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Colors of the dark frosted control centre. */
const CC = {
  blue: '#1B6CFF',
  green: '#34C759',
  red: '#E5322D',
  white: '#F5F8FD',
  text: '#FFFFFF',
  textMuted: 'rgba(255,255,255,0.62)',
  textDim: 'rgba(255,255,255,0.34)',
  iconDim: 'rgba(255,255,255,0.45)',
  sliderTrack: 'rgba(24,30,40,0.72)',
  sliderFill: '#F5F8FD',
  darkIcon: '#222831',
};

const RINGER_ORDER: RingerMode[] = ['normal', 'vibrate', 'silent'];
const RINGER_ICON: Record<RingerMode, IconName> = {
  normal: 'notifications',
  vibrate: 'phone-portrait',
  silent: 'notifications-off',
};

function readStatus(): ControlStatus | null {
  try {
    return LauncherKit?.getControlStatus() ?? null;
  } catch {
    return null;
  }
}

/** Opens an app by its Android category (calculator, gallery, ...). */
function openByCategory(category: string, onClose: () => void) {
  onClose();
  IntentLauncher.startActivityAsync('android.intent.action.MAIN', {
    category,
    flags: 0x10000000,
  }).catch(() => {});
}

/** A round toggle with a label under it. White disc = on; green glow = on (tinted). */
function Toggle({
  icon,
  label,
  size,
  on,
  tone,
  dim,
  onPress,
}: {
  icon: IconName;
  label: string;
  size: number;
  on?: boolean;
  tone?: 'white' | 'green';
  dim?: boolean;
  onPress: () => void;
}) {
  const lit = on ? (tone ?? 'white') : dim ? 'dim' : 'smoke';
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: !!on, disabled: dim }}
      onPress={onPress}
      style={({ pressed }) => [styles.toggle, { width: size + 20 }, pressed && styles.pressed]}
    >
      <Frost radius={size / 2} tone={lit} style={[{ width: size, height: size }, styles.center]}>
        <Ionicons
          name={icon}
          size={size * 0.42}
          color={on && lit === 'white' ? CC.blue : dim ? CC.iconDim : CC.text}
        />
      </Frost>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
        style={[styles.toggleLabel, { fontSize: Math.max(11, size * 0.15) }, dim && styles.dimText]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** A wide pill: round icon disc on the left, a title and a status line. */
function PillTile({
  icon,
  title,
  subtitle,
  on,
  width,
  height,
  iconColor,
  onPress,
}: {
  icon: IconName;
  title: string;
  subtitle: string;
  on: boolean;
  width: number;
  height: number;
  iconColor: string;
  onPress: () => void;
}) {
  const disc = height * 0.7;
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={({ pressed }) => [{ width, height }, pressed && styles.pressed]}
    >
      <Frost radius={height / 2} style={[{ width, height }, styles.pill]}>
        <View
          style={[
            styles.disc,
            { width: disc, height: disc, borderRadius: disc / 2, backgroundColor: on ? CC.white : 'rgba(255,255,255,0.16)' },
          ]}
        >
          <Ionicons name={icon} size={disc * 0.5} color={on ? iconColor : CC.iconDim} />
        </View>
        <View style={styles.pillText}>
          <Text numberOfLines={1} style={[styles.pillTitle, { fontSize: height * 0.25 }]}>
            {title}
          </Text>
          <Text numberOfLines={1} style={[styles.pillSub, { fontSize: height * 0.21 }]}>
            {subtitle}
          </Text>
        </View>
      </Frost>
    </Pressable>
  );
}

/**
 * Dark frosted control centre, pulled down from the top of the home screen.
 * The home screen blurs and darkens behind it; the controls settle in row by
 * row. Live controls where Android lets apps change the setting directly
 * (flashlight, sound mode, Do Not Disturb, rotation lock, brightness, volume);
 * Wi-Fi, Bluetooth, mobile data, airplane mode and location show their state
 * and open Android's own panel.
 */
export function ControlCenter({
  controller,
  open,
  onClose,
  onSwitch,
  blurTarget,
}: {
  controller: SheetController;
  open: boolean;
  onClose: () => void;
  /** Swipe right: go to the notification centre. */
  onSwitch?: () => void;
  /**
   * The home screen view to blur behind the control centre (Android). Absent
   * when opened over another app: the window itself blurs what's behind it.
   */
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [status, setStatus] = useState<ControlStatus | null>(null);
  const [page, setPage] = useState(0);
  /** Stops a slider drag from reopening the permission page on every move. */
  const blocked = useRef(false);
  const topEdge = useTopEdge(open);
  const music = useNowPlaying(open);
  const panelSwitch = usePanelSwitch('right', onSwitch);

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

  // Start on the first page of toggles each time.
  useEffect(() => {
    if (!open) {
      const t = setTimeout(() => setPage(0), 300);
      return () => clearTimeout(t);
    }
  }, [open]);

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

  // Measurements follow a 562-wide design, scaled to this screen.
  const s = Math.min(width / 562, (height - insets.top - insets.bottom) / 1130);
  const pad = Math.round(55 * (width / 562));
  const gridWidth = width - pad * 2;
  const gap = Math.round(24 * s);
  const half = (gridWidth - gap) / 2;
  const pillH = Math.round(92 * s);
  // Older builds of the app can't read the data switch, so the tile only lights when it is known to be on.
  const mobileDataOn = !status?.airplane && status?.mobileData === true;
  const block = Math.round(214 * s);
  const sliderW = (half - gap / 2) / 2;
  const circle = Math.round(96 * s);
  const rowH = Math.round(144 * s);

  // Pull progress: 0 closed → 1 open. The backdrop fades in place; rows settle in one after another.
  const progress = controller.translateY.interpolate({
    inputRange: [-height, 0],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const row = (i: number) => {
    const from = 0.12 + i * 0.07;
    const to = Math.min(1, from + 0.55);
    return {
      opacity: progress.interpolate({ inputRange: [from, to], outputRange: [0, 1], extrapolate: 'clamp' }),
      transform: [
        { translateY: progress.interpolate({ inputRange: [from, to], outputRange: [-30 * s - i * 6, 0], extrapolate: 'clamp' }) },
        { scale: progress.interpolate({ inputRange: [from, to], outputRange: [0.93, 1], extrapolate: 'clamp' }) },
      ],
    };
  };

  const ringerMode = status?.ringerMode ?? 'normal';
  const battery = status?.batteryLevel;
  const batteryIcon: IconName = status?.charging ? 'battery-charging' : battery != null && battery < 15 ? 'battery-dead' : 'battery-half';

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) =>
    setPage(Math.round(e.nativeEvent.contentOffset.x / gridWidth));

  // The two pages of round toggles.
  const pages: { key: string; items: ReactNode[] }[] = status
    ? [
        {
          key: 'a',
          items: [
            <Toggle key="torch" icon="flashlight" label="Torch" size={circle} on={status.torch} dim={!status.hasTorch} onPress={() => status.hasTorch && act(() => LauncherKit?.setTorch(!status.torch))} />,
            <Toggle key="loc" icon="location" label="Location" size={circle} on={status.location} onPress={() => panel('location')} />,
            <Toggle key="air" icon="airplane" label="Aeroplane" size={circle} on={status.airplane} onPress={() => panel('airplane')} />,
            <Toggle key="data" icon="swap-vertical" label="Mobile data" size={circle} on={mobileDataOn} tone="green" onPress={() => panel('internet')} />,
            <Toggle key="rot" icon="sync" label="Auto-rotate" size={circle} on={status.autoRotate} onPress={() => act(() => LauncherKit?.setAutoRotate(!status.autoRotate))} />,
            <Toggle key="dnd" icon="moon" label="Do Not Disturb" size={circle} on={status.doNotDisturb} tone="green" onPress={() => act(() => LauncherKit?.setDoNotDisturb(!status.doNotDisturb))} />,
            <Toggle key="bat" icon="battery-charging" label={status.powerSave === undefined ? 'Battery' : 'Power saver'} size={circle} on={status.powerSave ?? status.charging} tone="green" onPress={() => panel('battery')} />,
            <Toggle key="disp" icon="contrast" label="Display" size={circle} onPress={() => panel('display')} />,
            <Toggle key="snd" icon="volume-high" label="Sound" size={circle} onPress={() => panel('sound')} />,
            <Toggle key="alarm" icon="alarm" label="Alarms" size={circle} onPress={() => panel('alarms')} />,
            <Toggle key="cam" icon="camera" label="Camera" size={circle} onPress={() => {
              onClose();
              IntentLauncher.startActivityAsync('android.media.action.STILL_IMAGE_CAMERA').catch(() => {});
            }} />,
            <Toggle key="set" icon="settings-sharp" label="Settings" size={circle} onPress={() => panel('settings')} />,
          ],
        },
        {
          key: 'b',
          items: [
            <Toggle key="calc" icon="calculator" label="Calculator" size={circle} onPress={() => openByCategory('android.intent.category.APP_CALCULATOR', onClose)} />,
            <Toggle key="gal" icon="images" label="Gallery" size={circle} onPress={() => openByCategory('android.intent.category.APP_GALLERY', onClose)} />,
            <Toggle key="web" icon="globe" label="Browser" size={circle} onPress={() => openByCategory('android.intent.category.APP_BROWSER', onClose)} />,
            <Toggle key="map" icon="map" label="Maps" size={circle} onPress={() => openByCategory('android.intent.category.APP_MAPS', onClose)} />,
            <Toggle key="msg" icon="chatbubble" label="Messages" size={circle} onPress={() => openByCategory('android.intent.category.APP_MESSAGING', onClose)} />,
            <Toggle key="mail" icon="mail" label="Email" size={circle} onPress={() => openByCategory('android.intent.category.APP_EMAIL', onClose)} />,
            <Toggle key="cal" icon="calendar" label="Calendar" size={circle} onPress={() => openByCategory('android.intent.category.APP_CALENDAR', onClose)} />,
            <Toggle key="mus" icon="musical-notes" label="Music" size={circle} onPress={() => openByCategory('android.intent.category.APP_MUSIC', onClose)} />,
          ],
        },
      ]
    : [];

  const playing = music.playing;

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents={open ? 'auto' : 'none'}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      {...panelSwitch}
      {...controller.sheetHandlers}
    >
      {/* The live home screen, blurred and darkened (Android 12+; older phones get a dark veil). */}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: progress }]}>
        {blurTarget ? (
          <>
            <BlurView
              blurTarget={blurTarget}
              blurMethod="dimezisBlurViewSdk31Plus"
              intensity={100}
              tint="dark"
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

      <Animated.View
        pointerEvents="box-none"
        style={[
          styles.content,
          { paddingTop: insets.top + Math.round(30 * s) },
          { opacity: progress.interpolate({ inputRange: [0, 0.1], outputRange: [0, 1], extrapolate: 'clamp' }) },
        ]}
      >
        {!status ? (
          LauncherKit ? null : (
            <Text style={styles.note}>The control centre is available in the Android build of the launcher.</Text>
          )
        ) : (
          <View style={{ width: gridWidth }} pointerEvents="box-none">
            {/* Top: battery, settings */}
            <Animated.View style={[styles.topRow, row(0)]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Battery"
                onPress={() => panel('battery')}
                style={({ pressed }) => pressed && styles.pressed}
              >
                <Frost radius={26 * s} style={[{ width: Math.round(52 * s) * 1.9, height: Math.round(52 * s) }, styles.topPill]}>
                  <Ionicons name={batteryIcon} size={Math.round(24 * s)} color={status.charging ? CC.green : CC.text} />
                  <Text style={[styles.topText, { fontSize: Math.round(22 * s) }]}>{battery != null ? `${battery}%` : '–'}</Text>
                </Frost>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Settings"
                onPress={() => panel('settings')}
                style={({ pressed }) => pressed && styles.pressed}
              >
                <Frost radius={26 * s} style={[{ width: Math.round(52 * s), height: Math.round(52 * s) }, styles.center]}>
                  <Ionicons name="settings-outline" size={Math.round(26 * s)} color={CC.text} />
                </Frost>
              </Pressable>
            </Animated.View>

            {/* Wi-Fi and Bluetooth */}
            <Animated.View style={[styles.row, { gap, marginTop: Math.round(40 * s) }, row(1)]}>
              <PillTile
                icon="wifi"
                title="Wi-Fi"
                subtitle={status.wifi ? 'On' : 'Off'}
                on={status.wifi}
                width={half}
                height={pillH}
                iconColor={CC.blue}
                onPress={() => panel('wifi')}
              />
              <PillTile
                icon="bluetooth"
                title="Bluetooth"
                subtitle={status.bluetooth ? 'On' : 'Off'}
                on={!!status.bluetooth}
                width={half}
                height={pillH}
                iconColor={CC.blue}
                onPress={() => panel('bluetooth')}
              />
            </Animated.View>

            {/* Media card | brightness | volume */}
            <Animated.View style={[styles.row, { gap, marginTop: gap }, row(2)]}>
              <Frost radius={block * 0.2} style={{ width: half, height: block, padding: block * 0.09 }}>
                <View style={styles.mediaTop}>
                  <View style={[styles.cover, { width: block * 0.26, height: block * 0.26, borderRadius: block * 0.06 }]}>
                    <Ionicons name="musical-notes" size={block * 0.15} color={CC.iconDim} />
                  </View>
                  <Ionicons name="radio" size={block * 0.13} color={CC.textMuted} />
                </View>
                <Text numberOfLines={1} style={[styles.mediaTitle, { fontSize: block * 0.095 }, !playing && styles.dimText]}>
                  {playing ? playing.title || 'Playing' : 'Not playing'}
                </Text>
                {playing?.artist ? (
                  <Text numberOfLines={1} style={[styles.mediaArtist, { fontSize: block * 0.075 }]}>
                    {playing.artist}
                  </Text>
                ) : null}
                <View style={styles.mediaControls}>
                  {(['previous', playing?.playing ? 'pause' : 'play', 'next'] as const).map((a) => (
                    <Pressable
                      key={a}
                      accessibilityRole="button"
                      accessibilityLabel={a}
                      disabled={!playing}
                      hitSlop={8}
                      onPress={() => music.control(a)}
                    >
                      <Ionicons
                        name={a === 'previous' ? 'play-skip-back' : a === 'next' ? 'play-skip-forward' : a === 'pause' ? 'pause' : 'play'}
                        size={block * 0.13}
                        color={playing ? CC.text : CC.textDim}
                      />
                    </Pressable>
                  ))}
                </View>
              </Frost>
              <Slider
                orientation="vertical"
                accessibilityLabel="Brightness"
                value={status.brightness}
                onChange={onBrightness}
                onEnd={onSliderEnd}
                trackColor={CC.sliderTrack}
                fillColor={CC.sliderFill}
                style={[styles.sliderTrack, { width: sliderW, height: block, borderRadius: sliderW * 0.5 }]}
                icon={(v) => <Ionicons name="sunny" size={sliderW * 0.36} color={v > 0.12 ? CC.darkIcon : CC.text} />}
              />
              <Slider
                orientation="vertical"
                accessibilityLabel="Volume"
                value={status.mediaVolume}
                onChange={onVolume}
                onEnd={onSliderEnd}
                trackColor={CC.sliderTrack}
                fillColor={CC.sliderFill}
                style={[styles.sliderTrack, { width: sliderW, height: block, borderRadius: sliderW * 0.5 }]}
                icon={(v) => (
                  <Ionicons
                    name={v > 0 ? 'volume-high' : 'volume-mute'}
                    size={sliderW * 0.36}
                    color={v > 0.12 ? CC.blue : CC.text}
                  />
                )}
              />
            </Animated.View>

            {/* Sound mode | mobile data */}
            <Animated.View style={[styles.row, { gap, marginTop: gap }, row(3)]}>
              <Frost radius={pillH / 2} style={[{ width: half, height: pillH }, styles.ringer]}>
                {RINGER_ORDER.map((m) => {
                  const active = m === ringerMode;
                  const disc = pillH * 0.7;
                  return (
                    <Pressable
                      key={m}
                      accessibilityRole="button"
                      accessibilityLabel={`Sound mode: ${m}`}
                      accessibilityState={{ selected: active }}
                      onPress={() => act(() => LauncherKit?.setRingerMode(m))}
                      style={[styles.ringerBtn, { width: disc, height: disc, borderRadius: disc / 2 }, active && { backgroundColor: CC.white }]}
                    >
                      <Ionicons name={RINGER_ICON[m]} size={disc * 0.5} color={active ? CC.red : CC.iconDim} />
                    </Pressable>
                  );
                })}
              </Frost>
              <PillTile
                icon="swap-vertical"
                title="Mobile"
                subtitle={status.airplane ? 'Aeroplane mode' : status.mobileData === undefined ? 'Manage' : status.mobileData ? 'Data on' : 'Data off'}
                on={mobileDataOn}
                width={half}
                height={pillH}
                iconColor={CC.green}
                onPress={() => panel('internet')}
              />
            </Animated.View>

            {/* Round toggles, two pages */}
            <Animated.View style={[{ marginTop: Math.round(36 * s) }, row(4)]}>
              <ScrollView
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onScroll={onScroll}
                scrollEventThrottle={32}
                style={{ width: gridWidth, height: rowH * 3 }}
              >
                {pages.map((p) => (
                  <View key={p.key} style={[styles.togglePage, { width: gridWidth, height: rowH * 3 }]}>
                    {p.items.map((item, i) => (
                      <View key={i} style={[styles.toggleCell, { width: gridWidth / 4, height: rowH }]}>
                        {item}
                      </View>
                    ))}
                  </View>
                ))}
              </ScrollView>
              <View style={styles.dots}>
                {pages.map((p, i) => (
                  <View key={p.key} style={[styles.dot, i === page && styles.dotOn]} />
                ))}
              </View>
            </Animated.View>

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

      {/* Swipe up anywhere to close. */}
    </View>
  );
}

const styles = StyleSheet.create({
  dim: { backgroundColor: 'rgba(8,12,20,0.66)' },
  dimOverApp: { backgroundColor: 'rgba(8,12,20,0.55)' },
  content: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center' },
  row: { flexDirection: 'row' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  topPill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  topText: { color: CC.text, fontWeight: '600' },
  center: { alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.95 }], opacity: 0.88 },
  pill: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, gap: 10 },
  disc: { alignItems: 'center', justifyContent: 'center' },
  pillText: { flex: 1 },
  pillTitle: { color: CC.text, fontWeight: '500' },
  pillSub: { color: CC.textMuted, marginTop: 1 },
  mediaTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  cover: { backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  mediaTitle: { color: CC.text, marginTop: 'auto', fontWeight: '500' },
  mediaArtist: { color: CC.textMuted, marginTop: 2 },
  mediaControls: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, paddingHorizontal: 4 },
  sliderTrack: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' },
  ringer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  ringerBtn: { alignItems: 'center', justifyContent: 'center' },
  togglePage: { flexDirection: 'row', flexWrap: 'wrap' },
  toggleCell: { alignItems: 'center' },
  toggle: { alignItems: 'center' },
  toggleLabel: { color: CC.text, textAlign: 'center', marginTop: 6, lineHeight: 15 },
  dimText: { color: CC.textDim },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.3)' },
  dotOn: { backgroundColor: '#FFFFFF' },
  note: { color: CC.textMuted, fontSize: 12, textAlign: 'center', lineHeight: 16, paddingHorizontal: 8, marginTop: 12 },
});
