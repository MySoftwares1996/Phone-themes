import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import {
  AppState,
  Image,
  PermissionsAndroid,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { ink, useLightScheme } from '../pixel/md';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { LauncherKit, type CellularSim } from '../../modules/launcher-kit';
import { formatDuration, useCalls, useTicker } from '../calls/useCalls';
import { openPhoneApp } from '../phoneApp';
import { shortTime } from './Clock';
import { useAppIcon } from './InstalledAppIcon';
import { LiveCapsule, CAPSULE_H, CAPSULE_LEFT, CAPSULE_RIGHT } from '../liveAlerts/LiveCapsule';
import { useLiveAlerts } from '../liveAlerts/liveAlerts';
import { slowTicks } from '../hooks/powerSave';
import { every, onNotificationsChanged, onStatusChanged } from '../hooks/changeEvents';

type Snapshot = { battery: number | null; charging: boolean; saver: boolean; wifi: boolean; bluetooth: boolean; airplane: boolean };

/** A phone call to show in the pill: what to write in it, and (when connected) since when. */
type CallPill = { label: string; since: number | null };

const SIDE_PAD = 28;
/** Room kept on the right for the little dot Android draws on top of the bar (camera / microphone in use). */
const RIGHT_PAD = 36;
const GAP = 7;
const PILL_W = 128;
const PILL_H = 32;
/** Notification icons after the clock: at most this many apps, each this wide. */
const MAX_NOTE_ICONS = 4;
const NOTE_ICON = 15;
const NOTE_GAP = 4;
/** Rough width of the clock ("12:45"). */
const CLOCK_W = 46;
/** The black call pill (green handset and the timer) in the middle of the bar: not wanted (owner, 18 Dec). */
const SHOW_CALL_PILL = false;

function read(): Snapshot | null {
  try {
    const s = LauncherKit?.getControlStatus();
    if (!s) return null;
    return {
      battery: s.batteryLevel,
      charging: s.charging,
      saver: s.powerSave === true,
      wifi: s.wifi,
      bluetooth: s.bluetooth === true,
      airplane: s.airplane,
    };
  } catch {
    return null;
  }
}

function readSims(): CellularSim[] {
  try {
    return LauncherKit?.getCellularStatus?.() ?? [];
  } catch {
    return [];
  }
}

function readCall(): { state: 'idle' | 'ringing' | 'offhook'; since: number | null } {
  try {
    return LauncherKit?.getPhoneCallStatus?.() ?? { state: 'idle', since: null };
  } catch {
    return { state: 'idle', since: null };
  }
}

/**
 * The apps that have new notifications, newest first, one each (like the icons Android shows after its clock).
 * Silent ones (ongoing, low importance) are left out. Read again only when the notifications change.
 */
function useNoteApps(): { apps: string[]; recording: boolean } {
  const [apps, setApps] = useState<string[]>([]);
  const [recording, setRecording] = useState(false);
  useEffect(() => {
    let version = -1;
    const slow = slowTicks();
    const read = () => {
      try {
        // Not on screen while another app is in front: nothing to read until the launcher is back.
        if (AppState.currentState !== 'active' || slow() || !LauncherKit?.hasNotificationAccess()) return;
        const v = LauncherKit.getNotificationsVersion();
        if (v === version) return;
        version = v;
        const next: string[] = [];
        let rec = false;
        const list = [...(LauncherKit.getNotificationsLight?.() ?? LauncherKit.getNotifications())].sort((a, b) => b.postTime - a.postTime);
        for (const n of list) {
          // The phone's screen recorder keeps an ongoing notification: that is the red dot after the clock.
          if (n.ongoing && (/screen ?record|recorder/i.test(n.packageName) || /screen record/i.test(`${n.appLabel} ${n.title} ${n.text}`))) rec = true;
          if (n.silent || n.ongoing || next.includes(n.packageName)) continue;
          next.push(n.packageName);
          if (next.length >= MAX_NOTE_ICONS) break;
        }
        setApps((prev) => (prev.join('|') === next.join('|') ? prev : next));
        setRecording(rec);
      } catch {
        // the listener is reconnecting; try again next time
      }
    };
    const first = setTimeout(read, 0);
    const id = setInterval(() => AppState.currentState === 'active' && read(), every(3000));
    const off = onNotificationsChanged(read);
    const sub = AppState.addEventListener('change', (st) => st === 'active' && read());
    return () => {
      clearTimeout(first);
      clearInterval(id);
      off();
      sub.remove();
    };
  }, []);
  return { apps, recording };
}

function NoteIcon({ packageName }: { packageName: string }) {
  const uri = useAppIcon(packageName, 'original', '#FFFFFF', 0.22);
  return uri ? (
    <Image source={{ uri }} style={styles.noteIcon} />
  ) : (
    <View style={[styles.noteIcon, { backgroundColor: 'rgba(127,127,127,0.3)' }]} />
  );
}

/** Asks Android for the "Phone" permission the SIM signal and the call pill need. True when it is allowed. */
export async function requestPhoneAccess(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.READ_PHONE_STATE);
    return r === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
}

/** Whether the "Phone" permission is already allowed (no dialog). */
export async function hasPhoneAccess(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    return await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.READ_PHONE_STATE);
  } catch {
    return false;
  }
}

/** Rough widths, to decide what fits on the right. */
const W = { battery: 32 + 3, percent: 26, wifi: 18, bluetooth: 12, airplane: 16, simBars: 17, simType: 14 };

function simWidth(sim: CellularSim) {
  return W.simBars + (sim.type ? W.simType + 3 : 0);
}

/** Takes the icons that are on, most important first, for as long as they fit in `room`. */
function fit(items: { key: string; w: number; on: boolean }[], room: number) {
  const out = new Set<string>();
  for (const it of items) {
    if (!it.on || it.w > room) continue;
    out.add(it.key);
    room -= it.w + GAP;
  }
  return out;
}

/** Four signal bars, filled up to `level`. */
function Bars({ level, fg }: { level: number; fg: string }) {
  return (
    <View style={styles.bars}>
      {[4, 7, 10, 13].map((h, i) => (
        <View
          key={h}
          style={{
            width: 3,
            height: h,
            borderRadius: 1,
            backgroundColor: i < level ? fg : fg === '#FFFFFF' ? 'rgba(255,255,255,0.35)' : 'rgba(27,27,31,0.3)',
          }}
        />
      ))}
    </View>
  );
}

/** One SIM: "5G" and the bars. */
function SimSignal({ sim, fg }: { sim: CellularSim; fg: string }) {
  return (
    <View style={styles.sim} accessible accessibilityLabel={`SIM ${sim.slot} ${sim.type} ${sim.level} of 4 bars`}>
      {!!sim.type && <Text style={[styles.simType, { color: fg }]}>{sim.type}</Text>}
      <Bars level={sim.level} fg={fg} />
    </View>
  );
}

/**
 * The status row of the home-screen panels: the clock on the left; in the middle a call pill while a call is
 * in progress; on the right the mobile signal of each SIM that is on, Wi-Fi, Bluetooth and the iOS 26 battery
 * with its percentage. Android draws its own status bar and does not let an app restyle it, so while a panel
 * is open on the home screen that bar is hidden and this row takes its place. After the clock come the
 * icons of the apps with new notifications, as many as fit before the middle. The right side shows as many icons as fit, most
 * important first, and never runs into the camera or the dot Android puts at the far right.
 */
/**
 * Several rows can be up at once or swap places in one step (home → notification centre). Android's own bar
 * comes back only once the last one has gone, and a moment later, so a hand-over never shows it in between.
 */
let rowsUp = 0;
let showLater: ReturnType<typeof setTimeout> | null = null;

function hideSystemBar() {
  rowsUp++;
  if (showLater) clearTimeout(showLater);
  showLater = null;
  // Always: the Phone app and the control centre are other windows on the same JavaScript.
  StatusBar.setHidden(true, 'none');
  return () => {
    rowsUp--;
    if (rowsUp > 0) return;
    showLater = setTimeout(() => {
      showLater = null;
      if (rowsUp === 0) StatusBar.setHidden(false, 'fade');
    }, 250);
  };
}

/**
 * `lock`: the theme's lock screen. The carrier's name sits on the left instead of the time (the big clock is
 * right below), and no notification icons.
 */
export function PanelStatusBar({ show, lock, surface, tone }: { show: boolean; lock?: boolean; surface?: boolean; tone?: 'light' | 'dark' }) {
  if (!show) return null;
  return <Row lock={lock} surface={surface} tone={tone} />;
}

/** Whether a #RRGGBB colour is light (so text on it should be dark). */
function isLight(hex: string) {
  const n = parseInt(hex.slice(1, 7), 16);
  if (Number.isNaN(n)) return true;
  return (((n >> 16) & 255) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 140;
}

/** Battery size (dp): bigger than before, so the number can be read. */
const BAT_W = 32;
const BAT_H = 17;

/**
 * The battery, iOS 27 style: a solid body, filled to the level in solid colour, the rest translucent, the number (a
 * bolt while charging) cut out of it. Green while charging, amber in Battery Saver, red at 15% or less, else the
 * row's colour. The cut-out is drawn in two parts so it reads at every level: the part over the fill is the
 * opposite colour, the part over the empty rest the row's colour.
 */
function BatteryIcon({ level, charging, saver, color, inside }: { level: number | null; charging: boolean; saver: boolean; color: string; inside: boolean }) {
  const known = level != null && level >= 0;
  const pct = known ? Math.max(0, Math.min(100, level)) : 100;
  const plain = !charging && !saver && pct > 15;
  const fill = charging ? '#30D158' : saver ? '#FFC107' : pct <= 15 ? '#FF453A' : color;
  const light = isLight(color);
  const cut = plain ? (light ? '#1B1B1F' : '#FFFFFF') : saver ? '#1B1B1F' : '#FFFFFF';
  const track = light ? 'rgba(255,255,255,0.4)' : 'rgba(27,27,31,0.3)';
  const mark = (c: string) =>
    charging ? (
      <Ionicons name="flash" size={13} color={c} />
    ) : known && inside ? (
      <Text allowFontScaling={false} style={[styles.batteryText, { color: c }]}>{level}</Text>
    ) : null;
  return (
    <View style={styles.batteryBox} accessible accessibilityLabel={`Battery ${known ? level : ''}%`}>
      <View style={[styles.batteryBody, { backgroundColor: track }]}>
        <View style={[styles.batteryFill, { width: `${pct}%`, backgroundColor: fill }]} />
        <View style={styles.batteryMark}>{mark(color)}</View>
        <View style={[styles.batteryClip, { width: `${pct}%` }]}>
          <View style={styles.batteryMark}>{mark(cut)}</View>
        </View>
      </View>
      <View style={[styles.batteryNub, { backgroundColor: track }]} />
    </View>
  );
}

/** The first SIM's carrier ("airtel"), read once. */
function carrierName(): string {
  try {
    const name = LauncherKit?.getSimCards?.()?.[0]?.name ?? '';
    return /^SIM \d$/.test(name) ? '' : name;
  } catch {
    return '';
  }
}

function Row({ lock, surface, tone }: { lock?: boolean; surface?: boolean; tone?: 'light' | 'dark' }) {
  const [carrier] = useState(() => (lock ? carrierName() : ''));
  useLightScheme(); // redraw when the light or dark scheme changes
  const { settings } = useLauncherSettings();
  const inside = settings.batteryPercent === 'inside';
  const outside = settings.batteryPercent === 'outside';
  // On a panel the row takes the panel's text colour (dark on the light panels); elsewhere it is white.
  // `tone` (the wallpaper's): dark text on a light wallpaper, white on a dark one.
  const fg = tone === 'dark' ? '#1B1B1F' : tone === 'light' ? '#FFFFFF' : surface ? ink.text : '#FFFFFF';
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // Read before the first draw, so the row never appears with the right side empty.
  const [snap, setSnap] = useState<Snapshot | null>(read);
  const [sims, setSims] = useState<CellularSim[]>(readSims);
  const [now, setNow] = useState(() => new Date());
  const { calls } = useCalls(2000);
  const [phone, setPhone] = useState(readCall);

  // The system bar steps aside only while a row is up.
  useEffect(hideSystemBar, []);

  // Some phones (ColorOS) keep their own bar on top of the panels whatever an app asks. Then two bars would be drawn
  // over each other (this row and the phone's, with its capsule): this row steps aside while the phone's bar is up.
  const [phoneKeepsBar, setPhoneKeepsBar] = useState(false);
  useEffect(() => {
    if (lock || !LauncherKit?.supportsStatusBarProbe?.()) return;
    let shownFor = 0;
    let fast = 0;
    let id: ReturnType<typeof setTimeout>;
    const look = () => {
      let shown = false;
      try {
        shown = AppState.currentState === 'active' && !!LauncherKit?.isSystemStatusBarShown?.();
      } catch {
        shown = false;
      }
      shownFor = shown ? shownFor + 1 : 0;
      setPhoneKeepsBar((was) => (shownFor >= 3 ? true : shownFor === 0 ? false : was));
      // Quickly while the panel opens (4 s), then now and then.
      fast += 1;
      id = setTimeout(look, fast < 8 ? 500 : 2000);
    };
    id = setTimeout(look, 300);
    return () => clearTimeout(id);
  }, [lock]);

  useEffect(() => {
    const refresh = () => {
      setSnap(read());
      setSims(readSims());
      setNow(new Date());
    };
    const first = setTimeout(refresh, 0);
    // Read only while on screen (an app in front hides this row); caught up at once on return.
    const slow = slowTicks();
    // Switches and battery are sent as they change on newer builds; the timer still catches the signal bars.
    const id = setInterval(() => AppState.currentState === 'active' && !slow() && refresh(), every(5000));
    const off = onStatusChanged(() => AppState.currentState === 'active' && refresh());
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => {
      clearTimeout(first);
      clearInterval(id);
      off();
      sub.remove();
    };
  }, []);

  // A call is quicker to come and go than the rest, so it is read more often.
  useEffect(() => {
    const check = () => setPhone((p) => {
      const next = readCall();
      return p.state === next.state && p.since === next.since ? p : next;
    });
    const id = setInterval(() => AppState.currentState === 'active' && check(), 1500);
    const sub = AppState.addEventListener('change', (st) => st === 'active' && check());
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, []);

  // A call this app handles itself knows exactly when it connected; any other phone app is seen by call state.
  const own = calls.find((c) => c.state !== 'ended');
  const pill: CallPill | null = !SHOW_CALL_PILL
    ? null
    : own
    ? {
        label: own.state === 'ringing' ? 'Incoming' : own.state === 'holding' ? 'On hold' : own.state === 'dialing' ? 'Calling' : '',
        since: own.state === 'active' ? own.connectedAt : null,
      }
    : phone.state === 'offhook'
      ? { label: '', since: phone.since }
      : phone.state === 'ringing'
        ? { label: 'Incoming', since: null }
        : null;
  const ticking = !!pill?.since;
  const tick = useTicker(ticking);
  const timer = pill?.since ? formatDuration((Math.max(tick, pill.since) - pill.since) / 1000) : pill?.label || '0:00';

  const height = Math.max(insets.top, 28);
  // Live Alerts: a capsule for things that are going on, in the middle when no call is using it.
  const alertsNow = useLiveAlerts(true);
  const capsule = !pill && alertsNow.alerts.length > 0;
  const airplane = snap?.airplane === true;
  // SIMs that are off or have no service are not reported; airplane mode switches them all off.
  const live = airplane ? [] : sims.filter((s) => s.level >= 0);

  // Right side: what fits between the middle of the screen (past the camera, or the call pill) and the far
  // edge, filled most important first. It is drawn left to right in the usual order.
  const middle = pill ? PILL_W / 2 + 8 : capsule ? CAPSULE_RIGHT + 8 : 22;
  const fits = fit(
    [
      { key: 'battery', w: snap ? W.battery + (outside && snap.battery != null ? W.percent : 0) : 0, on: !!snap },
      { key: 'sim1', w: live[0] ? simWidth(live[0]) : 0, on: !!live[0] },
      { key: 'sim2', w: live[1] ? simWidth(live[1]) : 0, on: !!live[1] },
      { key: 'wifi', w: W.wifi, on: !!snap?.wifi && !airplane },
      { key: 'bluetooth', w: W.bluetooth, on: !!snap?.bluetooth },
      { key: 'airplane', w: W.airplane, on: airplane },
    ],
    width / 2 - middle - RIGHT_PAD,
  );
  const showBattery = fits.has('battery');
  const showSim = [fits.has('sim1'), fits.has('sim2')];
  const showWifi = fits.has('wifi');
  const showBluetooth = fits.has('bluetooth');
  const showAirplane = fits.has('airplane');
  const { apps: noteApps, recording } = useNoteApps();
  const noteRoom = width / 2 - (capsule ? CAPSULE_LEFT : middle) - SIDE_PAD - CLOCK_W - (recording ? 20 : 0) - 8;
  const notes = noteApps.slice(0, Math.max(0, Math.floor((noteRoom + NOTE_GAP) / (NOTE_ICON + NOTE_GAP))));

  if (phoneKeepsBar) return null;
  return (
    <View pointerEvents="box-none" style={[styles.row, { height }]}>
      {/* The bar sits on the wallpaper (nothing opaque behind it); only a faint fade keeps the text readable
          on a busy photo: light under dark text, dark under white text. Not on a panel's own surface. */}
      {!surface && (
        <LinearGradient
          pointerEvents="none"
          colors={fg === '#FFFFFF' ? ['rgba(0,0,0,0.22)', 'rgba(0,0,0,0)'] : ['rgba(255,255,255,0.30)', 'rgba(255,255,255,0)']}
          style={[styles.fade, { height: height + 18 }]}
        />
      )}
      <View style={styles.left}>
        {lock ? (
          <Text numberOfLines={1} style={[styles.time, styles.carrier, { color: fg }]}>
            {carrier}
          </Text>
        ) : (
          <Text style={[styles.time, { color: fg }, styles.timePixel]}>{shortTime(now)}</Text>
        )}
        {!lock && recording && <View style={styles.recDot} accessible accessibilityLabel="Screen recording" />}
        {!lock && notes.length > 0 && (
          <View style={styles.notes} accessible accessibilityLabel={`Notifications from ${notes.length} apps`}>
            {notes.map((p) => (
              <NoteIcon key={p} packageName={p} />
            ))}
          </View>
        )}
      </View>

      {pill && (
        <Pressable
          onPress={() => void openPhoneApp()}
          accessibilityRole="button"
          accessibilityLabel="Return to the call"
          style={[styles.pill, { top: (height - PILL_H) / 2 }]}
        >
          <Ionicons name="call" size={16} color="#30D158" />
          <Text style={styles.pillText}>{timer}</Text>
        </Pressable>
      )}

      {capsule && (
        <View pointerEvents="box-none" style={[styles.capsuleBox, { top: (height - CAPSULE_H) / 2 }]}>
          <LiveCapsule alerts={alertsNow.alerts} hide={alertsNow.hide} />
        </View>
      )}

      <View style={styles.right}>
        {showAirplane && <MaterialIcons name="airplanemode-active" size={16} color={fg} />}
        {showBluetooth && <Ionicons name="bluetooth" size={16} color={fg} />}
        {live.map((s, i) => showSim[i] && <SimSignal key={s.slot} sim={s} fg={fg} />)}
        {/* Arcs and a dot, the same Wi-Fi the bar over other apps draws. */}
        {showWifi && <Ionicons name="wifi" size={17} color={fg} />}
        {/* The number: inside the battery (default), next to it, or not at all (Settings). */}
        {showBattery && snap && outside && snap.battery != null && <Text style={[styles.percent, { color: fg }]}>{snap.battery}%</Text>}
        {showBattery && snap && <BatteryIcon level={snap.battery} charging={snap.charging} saver={snap.saver} color={fg} inside={inside} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  carrier: { fontWeight: '500', maxWidth: 120 },
  row: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: SIDE_PAD,
    paddingRight: RIGHT_PAD,
  },
  time: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  timePixel: { fontSize: 15, fontWeight: '500' },
  percent: { fontSize: 13, fontWeight: '500', marginRight: -2 },
  batteryBox: { flexDirection: 'row', alignItems: 'center' },
  batteryBody: { width: BAT_W, height: BAT_H, borderRadius: 5.4, overflow: 'hidden' },
  batteryNub: { width: 2.2, height: 5.4, borderTopRightRadius: 1.6, borderBottomRightRadius: 1.6, marginLeft: 1.2 },
  batteryFill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  batteryText: { fontSize: 11.5, fontWeight: '800', letterSpacing: -0.3, includeFontPadding: false },
  batteryMark: { position: 'absolute', left: 0, top: 0, width: BAT_W, height: BAT_H, alignItems: 'center', justifyContent: 'center' },
  batteryClip: { position: 'absolute', left: 0, top: 0, bottom: 0, overflow: 'hidden' },
  fade: { position: 'absolute', top: 0, left: 0, right: 0 },
  recDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#FF5252', marginLeft: 8, marginRight: 2, borderWidth: 2, borderColor: 'rgba(255,82,82,0.35)' },
  left: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  notes: { flexDirection: 'row', alignItems: 'center', gap: NOTE_GAP },
  noteIcon: { width: NOTE_ICON, height: NOTE_ICON, borderRadius: 4 },
  right: { flexDirection: 'row', alignItems: 'center', gap: GAP },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 1.5, height: 13 },
  sim: { flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  simType: { color: '#FFFFFF', fontSize: 10, fontWeight: '700', lineHeight: 12 },
  capsuleBox: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  pill: {
    position: 'absolute',
    alignSelf: 'center',
    left: '50%',
    marginLeft: -PILL_W / 2,
    width: PILL_W,
    height: PILL_H,
    borderRadius: PILL_H / 2,
    backgroundColor: '#000000',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pillText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
