import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useCallback, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LauncherKit, type RingerMode } from '../../modules/launcher-kit';
import { openByCategory, openScreenRecorder, timedTap, useQuickControls } from '../components/controlcenter/quick';
import { Slider } from '../components/Slider';
import { haptic } from '../haptics';
import { launchIntent, openClockApp } from '../launch';
import { useHotspotOn } from './hotspot';
import { md } from './md';
import { noted } from '../support/errorLog';

export type MIcon = keyof typeof MaterialIcons.glyphMap;

/** One Quick Settings tile: what it shows and what a tap (and a touch and hold) does. */
export type QuickTile = {
  id: string;
  icon: MIcon;
  label: string;
  /** What a screen reader says, when not the label ("Wi-Fi" for the Internet tile). */
  a11y?: string;
  /** The line under the name: "On", "Off", the mode… */
  sub?: string;
  on?: boolean;
  dim?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
};

/** The tiles shown until the user edits them, in Pixel's order. */
export const PIXEL_DEFAULT_TILES = ['wifi', 'bt', 'data', 'torch', 'dnd', 'rotate', 'saver', 'dark', 'air', 'loc', 'hot', 'rec', 'sound', 'auto', 'nfc', 'cam'];
export const PIXEL_TILES_KEY = 'pixelTiles';

const RINGER_NEXT: Record<RingerMode, RingerMode> = { normal: 'vibrate', vibrate: 'silent', silent: 'normal' };
const RINGER_TEXT: Record<RingerMode, string> = { normal: 'Ring', vibrate: 'Vibrate', silent: 'Silent' };
const RINGER_ICON: Record<RingerMode, MIcon> = { normal: 'notifications-active', vibrate: 'vibration', silent: 'notifications-off' };

export function loadPixelTiles(): string[] {
  try {
    const raw = LauncherKit?.getSetting(PIXEL_TILES_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : null;
    if (Array.isArray(list) && list.every((x) => typeof x === 'string')) return list as string[];
  } catch {
    // the defaults
  }
  return PIXEL_DEFAULT_TILES;
}

/**
 * Every tile Pixel's Quick Settings can show, live: each switch flips right here (the phone’s own tile,
 * then Android's panel for it, as in the control centre), touch and hold opens its settings page.
 */
export function useQuickTiles(controls: ReturnType<typeof useQuickControls>, onClose: () => void, open = true): QuickTile[] {
  const { status, act, panel, flip, flipOrOpen, settingsPage, topEdge } = controls;
  const hotspot = useHotspotOn(open);
  if (!status) return [];
  const onOff = (on: boolean | undefined) => (on === undefined ? undefined : on ? 'On' : 'Off');
  const mobileOn = !status.airplane && status.mobileData === true;
  const ringer = status.ringerMode ?? 'normal';
  const launch = (action: string) => () => {
    onClose();
    launchIntent(action).catch(noted('QuickTiles'));
  };
  return [
    {
      id: 'wifi',
      icon: status.wifi ? 'wifi' : 'wifi-off',
      label: 'Internet',
      a11y: 'Wi-Fi',
      sub: status.airplane && !status.wifi ? 'Aeroplane mode' : status.wifi ? status.wifiName || 'Wi‑Fi on' : 'Wi‑Fi off',
      on: status.wifi,
      onPress: () => flip('wifi', 'wifi', { wifi: !status.wifi }),
      onLongPress: settingsPage('android.settings.WIFI_SETTINGS'),
    },
    {
      id: 'bt',
      icon: status.bluetooth ? 'bluetooth' : 'bluetooth-disabled',
      label: 'Bluetooth',
      sub: onOff(!!status.bluetooth),
      on: !!status.bluetooth,
      onPress: () => flip('bluetooth', 'bluetooth', { bluetooth: !status.bluetooth }),
      onLongPress: settingsPage('android.settings.BLUETOOTH_SETTINGS'),
    },
    {
      id: 'data',
      icon: 'signal-cellular-alt',
      label: 'Mobile data',
      sub: status.airplane ? 'Aeroplane mode' : onOff(mobileOn),
      on: mobileOn,
      onPress: () => flipOrOpen('mobiledata', 'android.settings.DATA_ROAMING_SETTINGS', status.airplane ? undefined : { mobileData: !mobileOn }, !mobileOn),
      onLongPress: settingsPage('android.settings.DATA_ROAMING_SETTINGS'),
    },
    {
      id: 'torch',
      icon: status.torch ? 'flashlight-on' : 'flashlight-off',
      label: 'Torch',
      sub: onOff(status.torch),
      on: status.torch,
      dim: !status.hasTorch,
      onPress: () => status.hasTorch && act(() => LauncherKit?.setTorch(!status.torch), { torch: !status.torch }),
    },
    {
      id: 'dnd',
      icon: 'do-not-disturb-on',
      label: 'Do Not Disturb',
      sub: onOff(status.doNotDisturb),
      on: status.doNotDisturb,
      onPress: () => act(() => LauncherKit?.setDoNotDisturb(!status.doNotDisturb), status.hasDndAccess ? { doNotDisturb: !status.doNotDisturb } : undefined),
      onLongPress: settingsPage('android.settings.ZEN_MODE_SETTINGS'),
    },
    {
      id: 'rotate',
      icon: status.autoRotate ? 'screen-rotation' : 'screen-lock-rotation',
      label: 'Auto-rotate',
      sub: onOff(status.autoRotate),
      on: status.autoRotate,
      onPress: () => act(() => LauncherKit?.setAutoRotate(!status.autoRotate), status.canWriteSettings ? { autoRotate: !status.autoRotate } : undefined),
    },
    status.powerSave === undefined
      ? { id: 'saver', icon: 'battery-saver', label: 'Battery', sub: status.charging ? 'Charging' : undefined, on: status.charging, onPress: () => panel('battery') }
      : {
          id: 'saver',
          icon: 'battery-saver',
          label: 'Battery Saver',
          sub: onOff(status.powerSave),
          on: status.powerSave,
          onPress: () => flip('powersave', 'battery', { powerSave: !status.powerSave }),
          onLongPress: settingsPage('android.settings.BATTERY_SAVER_SETTINGS'),
        },
    {
      id: 'dark',
      icon: 'dark-mode',
      label: 'Dark theme',
      sub: onOff(status.darkTheme),
      on: status.darkTheme,
      onPress: () => flipOrOpen('darktheme', 'android.settings.DISPLAY_SETTINGS', status.darkTheme === undefined ? undefined : { darkTheme: !status.darkTheme }),
      onLongPress: settingsPage('android.settings.DARK_THEME_SETTINGS'),
    },
    {
      id: 'air',
      icon: 'airplanemode-active',
      label: 'Aeroplane mode',
      sub: onOff(status.airplane),
      on: status.airplane,
      onPress: () => flip('airplane', 'airplane', { airplane: !status.airplane }),
      onLongPress: settingsPage('android.settings.AIRPLANE_MODE_SETTINGS'),
    },
    {
      id: 'loc',
      icon: status.location ? 'location-on' : 'location-off',
      label: 'Location',
      sub: onOff(status.location),
      on: status.location,
      onPress: () => flip('location', 'location', { location: !status.location }),
      onLongPress: settingsPage('android.settings.LOCATION_SOURCE_SETTINGS'),
    },
    {
      id: 'hot',
      icon: 'wifi-tethering',
      label: 'Hotspot',
      sub: hotspot ? 'On' : 'Off',
      on: hotspot,
      onPress: () => flipOrOpen('hotspot', 'android.settings.TETHER_SETTINGS'),
      onLongPress: settingsPage('android.settings.TETHER_SETTINGS'),
    },
    {
      id: 'rec',
      icon: 'videocam',
      label: 'Screen record',
      onPress: async () => {
        const toggle = LauncherKit?.toggleSystemTileAsync;
        if (topEdge && toggle && LauncherKit && (await timedTap(toggle, 'screenrecord'))) return onClose();
        void openScreenRecorder(onClose);
      },
    },
    {
      id: 'sound',
      icon: RINGER_ICON[ringer],
      label: 'Sound',
      sub: RINGER_TEXT[ringer],
      on: ringer !== 'normal',
      onPress: () => act(() => LauncherKit?.setRingerMode(RINGER_NEXT[ringer]), status.hasDndAccess ? { ringerMode: RINGER_NEXT[ringer] } : undefined),
      onLongPress: () => panel('sound'),
    },
    {
      id: 'auto',
      icon: 'brightness-auto',
      label: 'Adaptive brightness',
      sub: onOff(status.autoBrightness),
      on: status.autoBrightness,
      onPress: () => {
        if (!LauncherKit?.setAutoBrightness) return panel('display');
        const next = !status.autoBrightness;
        act(() => LauncherKit?.setAutoBrightness?.(next), status.canWriteSettings ? { autoBrightness: next } : undefined);
      },
    },
    {
      id: 'nfc',
      icon: 'nfc',
      label: 'NFC',
      sub: onOff(status.nfc),
      on: status.nfc,
      onPress: () => flipOrOpen('nfc', 'android.settings.NFC_SETTINGS', status.nfc === undefined ? undefined : { nfc: !status.nfc }),
      onLongPress: settingsPage('android.settings.NFC_SETTINGS'),
    },
    { id: 'cam', icon: 'photo-camera', label: 'Camera', onPress: launch('android.media.action.STILL_IMAGE_CAMERA') },
    { id: 'calc', icon: 'calculate', label: 'Calculator', onPress: () => openByCategory('android.intent.category.APP_CALCULATOR', onClose) },
    {
      id: 'alarm',
      icon: 'alarm',
      label: 'Alarm',
      onPress: () => {
        onClose();
        openClockApp();
      },
    },
    { id: 'cast', icon: 'cast', label: 'Cast', onPress: launch('android.settings.CAST_SETTINGS') },
    { id: 'datausage', icon: 'data-usage', label: 'Data usage', onPress: launch('android.settings.DATA_USAGE_SETTINGS') },
    { id: 'vpn', icon: 'vpn-key', label: 'VPN', onPress: launch('android.settings.VPN_SETTINGS') },
  ];
}

/** How far the phone's font size may enlarge a tile's text: two lines of name and one of state still fit in it. */
export const TILE_FONT_SCALE = 1.2;

/** Pixel's large tile: a rounded rectangle, icon then the full name (on two lines if needed) and state; the primary colour while on. */
export function PillTile({ tile, width, height }: { tile: QuickTile; width: number; height: number }) {
  const fg = tile.on ? md.onPrimary : md.onSurface;
  return (
    <Pressable
      accessibilityRole={tile.on === undefined ? 'button' : 'switch'}
      accessibilityLabel={tile.a11y ?? tile.label}
      accessibilityState={tile.on === undefined ? { disabled: tile.dim } : { checked: !!tile.on, disabled: tile.dim }}
      onPress={tile.onPress}
      onLongPress={
        tile.onLongPress &&
        (() => {
          haptic('medium');
          tile.onLongPress?.();
        })
      }
      style={({ pressed }) => [
        styles.pill,
        { width, height, borderRadius: Math.min(24, height / 2), backgroundColor: tile.on ? md.primary : md.surfaceContainerHighest },
        tile.dim && { opacity: 0.45 },
        pressed && { opacity: 0.8 },
      ]}
    >
      <MaterialIcons name={tile.icon} size={22} color={fg} />
      <View style={styles.pillText}>
        <Text numberOfLines={2} maxFontSizeMultiplier={TILE_FONT_SCALE} style={[styles.pillLabel, { color: fg }]}>
          {tile.label}
        </Text>
        {tile.sub ? (
          <Text numberOfLines={1} maxFontSizeMultiplier={TILE_FONT_SCALE} style={[styles.pillSub, { color: tile.on ? md.onPrimary : md.onSurfaceVariant }]}>
            {tile.sub}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/** Pixel's brightness bar: a wide pill filled with the primary colour, the sun at its start. */
export function BrightnessBar({ controls, height = 42 }: { controls: ReturnType<typeof useQuickControls>; height?: number }) {
  const { status, refresh } = controls;
  const blocked = useRef(false);
  const onChange = useCallback((v: number) => {
    if (blocked.current || !LauncherKit) return;
    if (!LauncherKit.setBrightness(v)) blocked.current = true; // the permission page opened
  }, []);
  const onEnd = useCallback(() => {
    blocked.current = false;
    refresh();
  }, [refresh]);
  if (!status) return null;
  return (
    <Slider
      accessibilityLabel="Brightness"
      value={status.brightness}
      onChange={onChange}
      onEnd={onEnd}
      trackColor={md.surfaceContainerHighest}
      fillColor={md.primary}
      style={{ height, borderRadius: height / 2 }}
      icon={(v) => <MaterialIcons name="light-mode" size={22} color={v > 0.14 ? md.onPrimary : md.onSurface} style={{ marginLeft: 4 }} />}
    />
  );
}

/** Media volume (music, podcasts, video): drag to set it, all the way down is muted. Ringer modes stay on the Sound tile. */
export function VolumeBar({ controls, height = 42 }: { controls: ReturnType<typeof useQuickControls>; height?: number }) {
  const { status, refresh } = controls;
  const onChange = useCallback((v: number) => {
    LauncherKit?.setMediaVolume?.(v);
  }, []);
  if (!status || status.mediaVolume === undefined) return null;
  return (
    <Slider
      accessibilityLabel="Volume"
      value={status.mediaVolume}
      onChange={onChange}
      onEnd={refresh}
      trackColor={md.surfaceContainerHighest}
      fillColor={md.primary}
      style={{ height, borderRadius: height / 2 }}
      icon={(v) => (
        <MaterialIcons
          name={v <= 0.01 ? 'volume-off' : v < 0.5 ? 'volume-down' : 'volume-up'}
          size={22}
          color={v > 0.14 ? md.onPrimary : md.onSurface}
          style={{ marginLeft: 4 }}
        />
      )}
    />
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 12, gap: 12 },
  pillText: { flex: 1 },
  pillLabel: { fontSize: 14, lineHeight: 18, fontWeight: '500' },
  pillSub: { fontSize: 12, lineHeight: 16 },
});
