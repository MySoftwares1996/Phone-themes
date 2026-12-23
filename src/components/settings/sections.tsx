import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type ReactNode } from 'react';
import { Alert, AppState, Image, PermissionsAndroid, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { launchIntent } from '../../launch';
import { noted } from '../../support/errorLog';
import { hitSlopFor } from '../../design/tokens';
import { canLockScreen } from '../../doubleTapLock';
import { LauncherKit, type InstalledApp } from '../../../modules/launcher-kit';
import type { useEdgeTrigger } from '../../hooks/useEdgeTrigger';
import type { useOtaUpdates } from '../../hooks/useOtaUpdates';
import { ICON_SIZES, useLauncherSettings } from '../../settings/LauncherSettings';
import { ink } from '../../pixel/md';
import { useTheme } from '../../theme/ThemeContext';
import { themeList, type LauncherTheme } from '../../theme/themes';
import { getWallpaper, resolveWallpapers, WALLPAPERS, type Wallpaper } from '../../theme/wallpapers';
import { setLiveSettings, useLiveSettings } from '../../liveAlerts/liveAlerts';
import { Glass } from '../Glass';
import { hasPhoneAccess, requestPhoneAccess } from '../PanelStatusBar';
import { GlowTile, shownStyle, useAppColor } from '../GlowIcon';
import { useAppIcon } from '../InstalledAppIcon';
import { buildFeatureChecks, buildSetupChecks, setupProgress, type SetupCheck } from '../../settings/health';
import { ReportSheet } from '../../support/ReportSheet';
import {
  type IconName,
  BLUE,
  GREEN,
  ICON_STYLE_TEXT,
  cap,
  Segmented,
  IosSwitch,
  Section,
  Divider,
  Row,
  PickerRow,
  styles,
} from './ui';

const MANUAL_TEXT = {
  idle: '',
  checking: 'Checking…',
  'up-to-date': 'You have the latest version.',
  downloaded: 'Update downloaded. It installs on its own.',
  error: 'Could not check. Are you online?',
};

/** "Phone" access for the status row: mobile signal of each SIM, and the call pill. Stays on the phone. */
/** Where unlocking from the theme's lock screen lands: the home screen (default) or the app that was open before. */
export function UnlockToRow() {
  const [to, setTo] = useState<'home' | 'last'>(() => (LauncherKit?.getSetting('unlockTo') === 'last' ? 'last' : 'home'));
  return (
    <PickerRow icon="home" color="#0A84FF" title="After unlocking, go to">
      <Segmented<'home' | 'last'>
        options={['home', 'last']}
        value={to}
        onChange={(v) => {
          setTo(v);
          LauncherKit?.setSetting('unlockTo', v);
        }}
        label={(v) => ({ home: 'Home screen', last: 'Last app' })[v]}
      />
    </PickerRow>
  );
}

/**
 * Gestures: double-tap to lock. Only shown once this build can lock the phone (the native side ships in a newer
 * APK), so no switch ever sits there doing nothing.
 */
export function GesturesSection({ edge }: { edge: ReturnType<typeof useEdgeTrigger> }) {
  const { settings, update } = useLauncherSettings();
  if (!canLockScreen()) return null;
  return (
    <Section
      title="Gestures"
      footer="Two quick taps lock the phone the way the power button does: fingerprint, face or PIN is needed afterwards. A phone can only be woken by its own hardware (an app can't hear taps while the screen is off), so for waking use your phone's own “Double tap to wake” switch, usually under Display settings."
    >
      <Row
        icon="lock-closed"
        color="#5E5CE6"
        title="Double-tap the home screen to lock"
        subtitle={
          edge.topEdge
            ? 'Two taps on empty space; icons, widgets and the dock work as before'
            : 'Turn on “Swipe from the very top” in Control & notification centre first (it needs the accessibility service)'
        }
        right={
          <IosSwitch
            value={settings.doubleTapHome}
            onChange={(doubleTapHome) => update({ doubleTapHome })}
            label="Double-tap the home screen to lock"
          />
        }
      />
      <Divider />
      <Row
        icon="phone-portrait"
        color="#0A84FF"
        title="Double-tap the status bar to lock"
        subtitle={
          edge.topEdge ? 'In every app; a tap on a Live Alert capsule still opens it' : 'Turn on “Swipe from the very top” in Control & notification centre first'
        }
        right={
          <IosSwitch
            value={settings.doubleTapStatus}
            onChange={(doubleTapStatus) => update({ doubleTapStatus })}
            label="Double-tap the status bar to lock"
          />
        }
      />
      <Divider />
      <Row
        icon="sunny"
        color="#FF9F0A"
        title="Double tap to wake"
        subtitle="Opens your phone’s Display settings, where its own switch usually is"
        onPress={() => LauncherKit?.openSystemPanel?.('display')}
        chevron
      />
    </Section>
  );
}

/** Live Alerts: the capsule at the top for rides, orders, timers and other things that are going on. */
export function LiveAlertsSection() {
  const live = useLiveSettings();
  const apps = Object.entries(live.seen).sort((a, b) => a[1].localeCompare(b[1]));
  return (
    <Section
      title="Live Alerts"
      footer="A capsule in the middle of the status row for what is going on: a ride, an order, a timer. It uses the notifications apps already post, so an app that posts nothing with a clock or progress shows nothing. Swipe a capsule right to put it away, left for the next one. Apps appear in the list below once they have shown a capsule."
    >
      <Row
        icon="pulse"
        color="#FF375F"
        title="Live Alerts"
        subtitle="Capsule at the top of the home screen and in the panels"
        right={<IosSwitch value={live.enabled} onChange={(enabled) => setLiveSettings({ enabled })} label="Live Alerts" />}
      />
      <Divider />
      <PickerRow icon="hand-left" color="#0A84FF" title="Touch a capsule to">
        <Segmented<'open' | 'card'>
          options={['open', 'card']}
          value={live.tap}
          onChange={(tap) => setLiveSettings({ tap })}
          label={(v) => ({ open: 'Open the app', card: 'View the card' })[v]}
        />
      </PickerRow>
      <Divider />
      <Row
        icon="ellipse"
        color="#30D158"
        title="Shrink to a bubble after a while"
        subtitle="When nothing about it has changed"
        right={<IosSwitch value={live.bubble} onChange={(bubble) => setLiveSettings({ bubble })} label="Shrink to a bubble" />}
      />
      {apps.map(([pkg, name]) => (
        <View key={pkg}>
          <Divider />
          <Row
            icon="notifications"
            color="#8E8E93"
            title={name}
            right={
              <IosSwitch
                value={!live.off.includes(pkg)}
                onChange={(on) => setLiveSettings({ off: on ? live.off.filter((x) => x !== pkg) : [...live.off, pkg] })}
                label={`Live Alerts for ${name}`}
              />
            }
          />
        </View>
      ))}
    </Section>
  );
}

/**
 * Keeping the launcher on the phone: Android (ColorOS above all) closes apps it limits in the background, and a home
 * screen that is closed or crashes is replaced by the phone's own launcher. The last crash, if any, is shown so it
 * can be sent and fixed.
 */
export function ReliabilitySection({ part = 'all' }: { part?: 'all' | 'running' | 'help' }) {
  const [unlimited, setUnlimited] = useState<boolean | null>(null);
  const [problem, setProblem] = useState<{ time: number; text: string } | null>(null);
  const [report, setReport] = useState(false);
  useEffect(() => {
    const read = () => {
      try {
        setUnlimited(LauncherKit?.isIgnoringBatteryOptimizations?.() ?? null);
        // Only a complete record is shown (anything else must not take the whole Settings page down).
        const last = LauncherKit?.getLastProblem?.();
        setProblem(last && typeof last.text === 'string' && typeof last.time === 'number' ? last : null);
      } catch {
        // older build: nothing to show
      }
    };
    const first = setTimeout(read, 0);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && read());
    return () => {
      clearTimeout(first);
      sub.remove();
    };
  }, []);
  const showRun = part !== 'help' && unlimited !== null;
  const showCrash = part !== 'running' && problem !== null;
  const showReport = part !== 'running';
  const rows: ReactNode[] = [];
  if (showRun) {
    rows.push(
      <Row
        key="battery"
        icon="battery-charging"
        color="#30D158"
        title="Run without battery limits"
        subtitle={unlimited ? 'Allowed: Android won’t close the launcher to save battery' : 'Android may close the launcher in the background'}
        onPress={unlimited ? undefined : () => LauncherKit?.requestIgnoreBatteryOptimizations?.()}
        right={unlimited ? <Ionicons name="checkmark-circle" size={22} color="#30D158" /> : <Text style={styles.valueWarn}>Allow</Text>}
      />,
    );
  }
  if (showCrash && problem) {
    rows.push(
      <Row
        key="crash"
        icon="bug"
        color="#FF453A"
        title={`Last crash: ${new Date(problem.time).toLocaleString()}`}
        subtitle={problem.text.split('\n').slice(0, 6).join('\n')}
        onPress={() => {
          LauncherKit?.clearLastProblem?.();
          setProblem(null);
        }}
        right={<Text style={styles.valueWarn}>Clear</Text>}
      />,
    );
  }
  if (showReport) {
    rows.push(
      <Row
        key="report"
        icon="paper-plane"
        color="#0A84FF"
        title="Send report to Claude"
        subtitle="App version, phone model, permissions, the last crash and recent errors. Nothing personal."
        onPress={() => setReport(true)}
        chevron
      />,
    );
  }
  if (!rows.length) return null;
  return (
    <Section
      title={part === 'help' ? 'Help & report' : 'Keep the launcher on'}
      footer={
        part === 'help'
          ? 'Something wrong? Send a report: you see all of it first, and you choose where it goes.'
          : 'If the phone goes back to its own launcher by itself, the launcher was closed or crashed. Allow it to run without battery limits, and in ColorOS also lock it in Recents (pull its card down).'
      }
    >
      {rows.map((row, i) => (
        <View key={i}>
          {i > 0 && <Divider />}
          {row}
        </View>
      ))}
      {showReport && <ReportSheet visible={report} onClose={() => setReport(false)} />}
    </Section>
  );
}

const OWNER_COMMAND = 'adb shell dpm set-device-owner com.phonethemes.launcher/expo.modules.launcherkit.LauncherAdminReceiver';

/**
 * Making the launcher the phone's "device owner" lets it switch off the phone's own status bar and pull-down panels
 * (ColorOS opened its own under the theme's). Set once from a computer; released from here.
 */
export function DeviceOwnerRow() {
  const [owner, setOwner] = useState<boolean | null>(null);
  const [off, setOff] = useState(false);
  useEffect(() => {
    if (!LauncherKit?.supportsDeviceOwner?.()) return;
    const read = () => {
      setOwner(LauncherKit?.isDeviceOwner?.() ?? false);
      setOff(LauncherKit?.isPhoneBarOff?.() ?? false);
    };
    read();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && read());
    return () => sub.remove();
  }, []);
  if (!LauncherKit?.supportsDeviceOwner?.()) return null;

  const explain = () =>
    Alert.alert(
      'Switch off the phone’s own bar and panels',
      'Do this only if you want it. Sign out of every account first (Settings › Accounts), switch on USB debugging, connect to a computer and run:\n\n' +
        OWNER_COMMAND +
        '\n\nThen come back here. You can give the role back at any time from this page.',
    );
  const change = (v: boolean) => setOff(LauncherKit?.setPhoneBarOff?.(v) ? v : !v);
  const release = () =>
    Alert.alert('Give back device owner?', 'The phone’s own bar and panels come back on.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Give back',
        style: 'destructive',
        onPress: () => {
          if (LauncherKit?.releaseDeviceOwner?.()) {
            setOwner(false);
            setOff(false);
          } else Alert.alert('Could not give it back', 'Try again, or run: adb shell dpm remove-active-admin com.phonethemes.launcher/expo.modules.launcherkit.LauncherAdminReceiver');
        },
      },
    ]);

  if (!owner) {
    return (
      <Row
        icon="phone-portrait"
        color="#8E8E93"
        title="Phone’s own bar and panels"
        subtitle="Stops the phone opening its own control centre under ours. Needs a one-time setup from a computer"
        onPress={explain}
        right={<Text style={styles.value}>Set up</Text>}
        chevron
      />
    );
  }
  return (
    <>
      <Row
        icon="phone-portrait"
        color="#34C759"
        title="Switch off the phone’s own bar and panels"
        subtitle={off ? 'Off. Only the theme’s bar and panels open' : 'On. The phone’s own bar and panels still work'}
        right={<IosSwitch value={off} onChange={change} label="Switch off the phone’s own bar and panels" />}
      />
      <Divider />
      <Row icon="exit" color="#FF453A" title="Give back device owner" subtitle="Puts everything back as it was" onPress={release} chevron />
    </>
  );
}

/** Android gives a Wi-Fi network's name only to apps allowed to see precise location. */
const WIFI_NAME_PERMISSION = 'android.permission.ACCESS_FINE_LOCATION' as const;

/** Whether the Wi-Fi name may be read (the location permission), read again whenever the app comes back. */
export function useWifiNameAllowed(): boolean | undefined {
  const [allowed, setAllowed] = useState<boolean | undefined>(undefined);
  useEffect(() => {
    if (!LauncherKit) return;
    let alive = true;
    const read = () => void PermissionsAndroid.check(WIFI_NAME_PERMISSION).then((v) => alive && setAllowed(v)).catch(noted('useWifiNameAllowed'));
    read();
    const sub = AppState.addEventListener('change', (st) => st === 'active' && read());
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return allowed;
}

/** Asks for the Wi-Fi name permission (Android's own dialog). */
export function askWifiName() {
  return PermissionsAndroid.request(WIFI_NAME_PERMISSION).catch(noted('askWifiName'));
}

/** One card at the top of Settings: how far setup is and the single next step. Gone when everything is done. */
export function SetupProgressCard({
  checks,
  onNext,
}: {
  checks: SetupCheck[];
  onNext: (id: string) => void;
}) {
  const { done, total, next } = setupProgress(checks);
  if (!next) return null;
  return (
    <View style={styles.setupCard} accessible accessibilityLabel={`Setup: ${done} of ${total} done. Next: ${next.title}`}>
      <Text style={styles.setupKicker}>{`SETUP · ${done} OF ${total} DONE`}</Text>
      <View style={styles.setupTrack}>
        <View style={[styles.setupFill, { width: `${total ? (done / total) * 100 : 0}%` }]} />
      </View>
      <View style={styles.setupRow}>
        <View style={styles.setupText}>
          <Text style={styles.setupNext} numberOfLines={1}>{`Next: ${next.title}`}</Text>
          <Text style={styles.setupDetail} numberOfLines={2}>{next.detail}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${next.label}: ${next.title}`}
          hitSlop={hitSlopFor(40)}
          onPress={() => onNext(next.id)}
          style={({ pressed }) => [styles.setupButton, pressed && { opacity: 0.8 }]}
        >
          <Text style={styles.setupButtonText}>{next.label}</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function WifiNameRow() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    const read = () => void PermissionsAndroid.check(WIFI_NAME_PERMISSION).then((v) => alive && setAllowed(v)).catch(noted('WifiNameRow'));
    read();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && read());
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  const ask = () =>
    void PermissionsAndroid.request(WIFI_NAME_PERMISSION)
      .then((r) => setAllowed(r === PermissionsAndroid.RESULTS.GRANTED))
      .catch(noted('WifiNameRow'));
  return (
    <Row
      icon="wifi"
      color="#0A84FF"
      title="Wi‑Fi name in Quick Settings"
      subtitle={
        allowed
          ? 'Allowed. The Internet tile shows the network you are connected to (Location must be on)'
          : 'Allow “Location” so the Internet tile can show which Wi‑Fi you are connected to. Android only gives the name to apps that may see location'
      }
      onPress={allowed ? undefined : ask}
      right={allowed ? <Ionicons name="checkmark-circle" size={22} color="#30D158" /> : <Text style={styles.valueWarn}>Allow</Text>}
    />
  );
}

export function PhoneAccessRow() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    const read = () => void hasPhoneAccess().then((v) => alive && setAllowed(v));
    read();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && read());
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  const ask = () => void requestPhoneAccess().then(setAllowed);
  return (
    <Row
      icon="cellular"
      color="#34C759"
      title="Mobile signal & call pill"
      subtitle={
        allowed
          ? 'Allowed. Each SIM that is on shows its bars; a call shows a pill at the top'
          : 'Allow “Phone” access to show each SIM’s signal and the call pill, like Android’s own bar'
      }
      onPress={allowed ? undefined : ask}
      right={allowed ? <Ionicons name="checkmark-circle" size={22} color="#30D158" /> : <Text style={styles.valueWarn}>Allow</Text>}
    />
  );
}

function PreviewIcon({ app }: { app: InstalledApp }) {
  const theme = useTheme();
  const { settings } = useLauncherSettings();
  const tile = ICON_SIZES[settings.iconSize];
  const cornerRatio = theme.radius.icon / 56;
  const style = shownStyle(settings.iconStyle);
  const icon = useAppIcon(app.packageName, style, theme.colors.iconForeground, cornerRatio);
  const glow = useAppColor(app.packageName, style === 'glow');
  const scale = style === 'tinted' ? 0.7 : style === 'glass' || style === 'glow' ? 0.86 : 1;
  return (
    <View style={styles.previewCell}>
      <View
        style={[
          styles.previewTile,
          { width: tile, height: tile },
          style === 'tinted' && {
            backgroundColor: theme.colors.iconBackground,
            borderRadius: tile * cornerRatio,
          },
        ]}
      >
        {style === 'glow' && (
          <View style={StyleSheet.absoluteFill}>
            <GlowTile size={tile} radius={tile * cornerRatio} color={glow} />
          </View>
        )}
        {style === 'glass' && (
          <Glass themed radius={tile * cornerRatio} intensity={1.1} style={StyleSheet.absoluteFill} />
        )}
        {icon ? <Image source={{ uri: icon }} style={{ width: tile * scale, height: tile * scale }} /> : null}
      </View>
      <Text numberOfLines={1} style={styles.previewLabel}>
        {app.label}
      </Text>
    </View>
  );
}

// ---------- Wallpaper ----------

/** A small phone showing the wallpaper, as it looks on the home or the lock screen. */
function PhoneMini({ kind, wallpaper, photo, selected, onPress }: { kind: 'home' | 'lock'; wallpaper: Wallpaper; photo: string | null; selected: boolean; onPress: () => void }) {
  const time = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M/i, '');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${kind === 'home' ? 'Home screen' : 'Lock screen'} wallpaper`}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={styles.miniWrap}
    >
      <View style={[styles.mini, selected && styles.miniSelected]}>
        <LinearGradient colors={wallpaper.colors} style={StyleSheet.absoluteFill} />
        {photo ? <Image source={{ uri: photo }} resizeMode="cover" style={StyleSheet.absoluteFill} /> : null}
        {kind === 'lock' ? (
          <View style={styles.miniLock}>
            <Ionicons name="lock-closed" size={11} color={ink.a(0.85)} />
            <Text style={styles.miniTime}>{time}</Text>
          </View>
        ) : (
          <View style={styles.miniIcons}>
            {Array.from({ length: 8 }, (_, i) => (
              <View key={i} style={styles.miniIcon} />
            ))}
          </View>
        )}
      </View>
      <Text style={[styles.miniLabel, selected && styles.miniLabelOn]}>{kind === 'home' ? 'Home screen' : 'Lock screen'}</Text>
    </Pressable>
  );
}

function ThemeCard({ theme, selected, onPress }: { theme: LauncherTheme; selected: boolean; onPress: () => void }) {
  const wp = getWallpaper(theme.wallpaperId);
  // The icon shape, scaled down from the 56dp tile the theme is defined for.
  const r = (theme.radius.icon / 56) * 22;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${theme.name} theme`}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={styles.themeWrap}
    >
      <View style={[styles.themeRing, selected && { borderColor: theme.colors.accent }]}>
        <LinearGradient colors={wp.colors} style={styles.themeCard}>
          <Text style={[styles.themeClock, { fontWeight: theme.font.clockWeight }]}>9:41</Text>
          <View style={styles.themeIcons}>
            {[0, 1, 2, 3].map((i) => (
              <View key={i} style={[styles.themeIcon, { borderRadius: r, backgroundColor: i === 0 ? theme.colors.accent : ink.a(0.28) }]} />
            ))}
          </View>
          <View style={[styles.themeDock, { borderRadius: (theme.radius.dock / 34) * 8 }]} />
        </LinearGradient>
      </View>
      <Text numberOfLines={1} style={[styles.swatchName, selected && styles.miniLabelOn]}>
        {theme.name}
      </Text>
    </Pressable>
  );
}

export function ThemeSection() {
  const { settings, update } = useLauncherSettings();
  return (
    <Section
      title="Theme"
      footer="A theme sets the colors, icon shape, clock style and wallpaper together. You can still change the wallpaper below."
    >
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.themeRow}>
        {themeList.map((t) => (
          <ThemeCard
            key={t.id}
            theme={t}
            selected={t.id === settings.themeId}
            onPress={() => update({ themeId: t.id, homeWallpaper: t.wallpaperId })}
          />
        ))}
      </ScrollView>
      <Divider />
      <Row
        icon="sparkles"
        color="#BF5AF2"
        title="Live wallpaper"
        subtitle="Optional: soft moving light behind the icons"
        right={<IosSwitch value={settings.liveWallpaper} onChange={(v) => update({ liveWallpaper: v })} label="Live wallpaper" />}
      />
      <Divider />
      <Row
        icon="flash"
        color="#FF9F0A"
        title="Animations"
        subtitle="Soft taps, page parallax and app open zoom"
        right={<IosSwitch value={settings.animations} onChange={(v) => update({ animations: v })} label="Animations" />}
      />
    </Section>
  );
}

export function WallpaperSection() {
  const { settings, update } = useLauncherSettings();
  // Older builds of the app can only set one wallpaper for both screens, and have no photo picker.
  const canSplit = typeof LauncherKit?.setWallpaperAsync === 'function';
  const canPhoto = typeof LauncherKit?.pickWallpaperPhotoAsync === 'function';
  const same = settings.lockWallpaper === 'same' || !canSplit;
  const [target, setTarget] = useState<'home' | 'lock'>('home');
  const [busy, setBusy] = useState(false);
  const editing = same ? 'home' : target;
  const resolved = resolveWallpapers(settings);
  const home = getWallpaper(settings.homeWallpaper);
  const lock = same ? home : getWallpaper(settings.lockWallpaper);
  const photoNow = editing === 'home' ? resolved.homePhoto : resolved.lockPhoto;
  const current = photoNow ? 'photo' : editing === 'home' ? home.id : lock.id;

  const pick = (id: string) => {
    if (editing === 'home') update({ homeWallpaper: id });
    else update({ lockWallpaper: id });
  };

  const pickPhoto = async () => {
    if (!canPhoto || !LauncherKit?.pickWallpaperPhotoAsync) {
      Alert.alert('Needs the next app build', 'Choosing your own photo is added by the next version of the app (an APK update).');
      return;
    }
    setBusy(true);
    try {
      // Same wallpaper on both screens: one photo for both.
      const uri = await LauncherKit.pickWallpaperPhotoAsync(same ? 'both' : editing);
      if (uri) {
        if (editing === 'home') update({ homeWallpaper: 'photo', homePhoto: uri });
        else update({ lockWallpaper: 'photo', lockPhoto: uri });
      }
    } catch {
      Alert.alert('Could not use that photo', 'Try another one.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section
      title="Wallpaper"
      footer={
        canSplit
          ? 'Changes reach the phone a few seconds after you pick one. The system colors follow the wallpaper.'
          : 'This version sets one wallpaper for both screens. The next app build adds a separate lock screen wallpaper and your own photos.'
      }
    >
      <View style={styles.miniRow}>
        <PhoneMini kind="home" wallpaper={home} photo={resolved.homePhoto} selected={editing === 'home'} onPress={() => setTarget('home')} />
        <PhoneMini
          kind="lock"
          wallpaper={lock}
          photo={resolved.lockPhoto}
          selected={editing === 'lock'}
          onPress={() => {
            if (!canSplit) return;
            if (same) update({ lockWallpaper: home.id === 'photo' ? 'default' : home.id });
            setTarget('lock');
          }}
        />
      </View>
      <View style={styles.swatches}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Choose one of your photos"
          accessibilityState={{ selected: current === 'photo', busy }}
          onPress={pickPhoto}
          disabled={busy}
          style={styles.swatchWrap}
        >
          <View style={[styles.swatchRing, current === 'photo' && styles.swatchRingOn]}>
            <View style={[styles.swatch, styles.photoTile]}>
              {photoNow ? (
                <Image source={{ uri: photoNow }} resizeMode="cover" style={StyleSheet.absoluteFill} />
              ) : (
                <Ionicons name="images" size={22} color={ink.text} />
              )}
            </View>
          </View>
          <Text numberOfLines={1} style={[styles.swatchName, current === 'photo' && styles.miniLabelOn]}>
            {busy ? 'Opening…' : 'My photos'}
          </Text>
        </Pressable>
        {WALLPAPERS.map((w) => {
          const on = w.id === current;
          return (
            <Pressable
              key={w.id}
              accessibilityRole="button"
              accessibilityLabel={`${w.name} wallpaper`}
              accessibilityState={{ selected: on }}
              onPress={() => pick(w.id)}
              style={styles.swatchWrap}
            >
              <View style={[styles.swatchRing, on && styles.swatchRingOn]}>
                <LinearGradient colors={w.colors} style={styles.swatch} />
              </View>
              <Text numberOfLines={1} style={[styles.swatchName, on && styles.miniLabelOn]}>
                {w.name}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {canSplit && (
        <>
          <Divider />
          <Row
            icon="lock-closed"
            color="#5E5CE6"
            title="Same wallpaper on lock screen"
            right={
              <IosSwitch
                value={settings.lockWallpaper === 'same'}
                onChange={(v) => {
                  update({ lockWallpaper: v ? 'same' : home.id === 'photo' ? 'default' : home.id });
                  if (v) setTarget('home');
                }}
                label="Same wallpaper on lock screen"
              />
            }
          />
        </>
      )}
    </Section>
  );
}

export function Preview({ apps }: { apps: InstalledApp[] }) {
  const { settings } = useLauncherSettings();
  const shown = apps.slice(0, 4);
  if (!shown.length) return null;
  return (
    <Glass themed radius={28} intensity={0.8} style={styles.preview}>
      <View style={[styles.previewRow, { gap: { compact: 4, normal: 12, wide: 22 }[settings.iconSpacing] }]}>
        {shown.map((a) => (
          <PreviewIcon key={a.packageName} app={a} />
        ))}
      </View>
      <Text style={styles.previewCaption}>
        {ICON_STYLE_TEXT[settings.iconStyle].label} · {cap(settings.iconSize)} · {cap(settings.iconSpacing)}
      </Text>
    </Glass>
  );
}

// ---------- Sections with live system state ----------

export function UpdatesSection({ updates }: { updates: ReturnType<typeof useOtaUpdates> }) {
  if (!updates.supported) {
    return (
      <Section title="App updates">
        <Row icon="cloud-download" color={BLUE} title="Updates" subtitle="Work in release builds of the app." />
      </Section>
    );
  }
  const version = updates.runningUpdateDate
    ? updates.runningUpdateDate.toLocaleDateString([], {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Built-in';
  const status = updates.manual !== 'checking' ? MANUAL_TEXT[updates.manual] : '';
  return (
    <Section title="App updates" footer={status || 'Updates download and install on their own, no restart prompt.'}>
      <Row icon="sparkles" color="#5E5CE6" title="Version" right={<Text style={styles.value}>{version}</Text>} />
      <Divider />
      <Row
        icon="hardware-chip"
        color="#8E8E93"
        title="Runtime"
        right={
          <Text style={styles.value}>
            {updates.channel ?? '–'} · {(updates.runtimeVersion ?? '–').slice(0, 8)}
          </Text>
        }
      />
      <Divider />
      {updates.isUpdatePending ? (
        <Row icon="refresh" color={GREEN} title="Restart to update" onPress={updates.apply} chevron />
      ) : (
        <Row
          icon="cloud-download"
          color={BLUE}
          title={updates.busy ? 'Checking…' : 'Check for updates'}
          onPress={updates.busy ? undefined : updates.checkNow}
          chevron={!updates.busy}
        />
      )}
    </Section>
  );
}

export function batteryScreen(edge: ReturnType<typeof useEdgeTrigger>) {
  launchIntent('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS').catch(() =>
    edge.openAppSettings(),
  );
}

/** One page for everything the phone must allow, and what this installed app can do. */
export function HealthSection({
  updates,
  edge,
  isDefault,
  notificationAccess,
}: {
  updates: ReturnType<typeof useOtaUpdates>;
  edge: ReturnType<typeof useEdgeTrigger>;
  isDefault: boolean;
  notificationAccess: boolean;
}) {
  const wifiNameAllowed = useWifiNameAllowed();
  const checks = buildSetupChecks({
    isDefault,
    notificationAccess,
    overlayWanted: edge.supported && edge.enabled,
    overlayPermitted: edge.permitted,
    topEdge: edge.topEdge,
    topEdgeEnabled: edge.topEdgeEnabled,
    wifiName: wifiNameAllowed,
  });
  const features = buildFeatureChecks();
  const open: Record<string, () => void> = {
    home: () => LauncherKit?.openHomeSettings(),
    notifications: () => LauncherKit?.requestNotificationAccess(),
    topEdge: () => edge.openAccessibilitySettings(),
    overlay: () => edge.requestPermission(),
    battery: () => batteryScreen(edge),
    wifiName: () => void askWifiName(),
  };
  const icons: Record<string, IconName> = {
    home: 'home',
    notifications: 'notifications',
    topEdge: 'swap-vertical',
    overlay: 'layers',
    battery: 'battery-charging',
    wifiName: 'wifi',
  };
  const needsApp = features.some((f) => !f.available && f.inLatestApp);
  return (
    <>
      <Section title="Setup" footer="Each item opens the one Android screen where it is switched on. Come back here and the tick appears by itself.">
        {checks.map((c, i) => (
          <View key={c.id}>
            {i > 0 && <Divider />}
            <Row
              icon={icons[c.id] ?? 'checkmark'}
              color={c.state === 'ok' ? GREEN : c.state === 'todo' ? '#FF9F0A' : '#8E8E93'}
              title={c.title}
              subtitle={c.detail}
              right={
                c.state === 'ok' ? (
                  <Ionicons name="checkmark-circle" size={22} color={GREEN} />
                ) : (
                  <Text style={c.state === 'todo' ? styles.valueWarn : styles.value}>{c.label}</Text>
                )
              }
              onPress={c.state === 'ok' ? undefined : open[c.id]}
              chevron={c.state !== 'ok'}
            />
          </View>
        ))}
      </Section>
      <Section
        title="This installed app"
        footer={
          needsApp
            ? 'Some features are not in the app installed on this phone. Install the newest app (APK) once and they switch on. Everything else updates by itself.'
            : 'Updates arrive by themselves. Features marked “Next app” need a future app install.'
        }
      >
        {features.map((f, i) => (
          <View key={f.id}>
            {i > 0 && <Divider />}
            <Row
              icon={f.available ? 'checkmark' : 'download'}
              color={f.available ? GREEN : f.inLatestApp ? '#FF9F0A' : '#8E8E93'}
              title={f.title}
              right={
                <Text style={f.available ? styles.value : f.inLatestApp ? styles.valueWarn : styles.value}>
                  {f.available ? 'Ready' : f.inLatestApp ? 'Install app' : 'Next app'}
                </Text>
              }
            />
          </View>
        ))}
      </Section>
      <UpdatesSection updates={updates} />
    </>
  );
}

// ---------- The screen ----------
