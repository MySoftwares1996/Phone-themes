import Ionicons from '@expo/vector-icons/Ionicons';
import { themed } from '../pixel/md';
import { startTransition, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentRef } from 'react';
import { Animated, AppState, Linking, PermissionsAndroid, Pressable, type StyleProp, ToastAndroid, useWindowDimensions, View, type ViewStyle } from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit } from '../../modules/launcher-kit';
import { Card, FILL, Heading, INK, PAGE, Row } from '../components/help/ui';
import { openApp } from '../components/InstalledAppIcon';
import { Slider } from '../components/Slider';
import { Fading, Rising } from '../design/Fading';
import { feel } from '../design/feel';
import { backAtOnce } from '../design/useGive';
import { Text } from '../design/systemFont';
import { space } from '../design/tokens';
import { useInstalledApps } from '../hooks/useInstalledApps';
import { setKept } from '../settings/kept';
import { noted } from '../support/errorLog';
import { Arrives } from './Arrives';
import { arrange, fitAcross, fitRows, ROW_GAP } from './arrange';
import { glass, readGlass } from './glass';
import { HoldPopup, PopupLink, PopupSwitch } from './HoldPopup';
import { HoldStage, StageBar, TorchStage } from './HoldStage';
import { gigabytes, readCcSettings, TIMEOUTS, timeoutName } from './logic';
import { ACROSS, COLUMN } from './lying';
import { controlCenter, readSaved, writeSaved, type PhoneState } from './native';
import { MusicCard } from './MusicCard';
import { Button, local, Note, Pills } from './parts';
import { EditBar } from '../components/editParts';
import { FOCUS_LOOKS, focusNow, untilWords, useFocus } from '../focus';
import { FocusPopup } from './FocusPopup';
import { faceAt, LinkTile, MusicPage, pageOf, Rail, Tabs, type Face } from './CcFaces';
import { allow, notAllowed, notYetAsked, setAsked, WHY, type NameKind } from './names';
import { readPhone as read, setRings, usePhoneState } from './phoneState';
import { Sent } from './sent';
import { along, Row as SwipeRow } from './row';
import { Shortcuts } from './Shortcuts';
import { Soft } from './Soft';
import { useStepBack } from './useStepBack';
import { LIT, nameRoom, NameUnder, Picture, PillTile, RING_FILL, RoundTile, type TileLook } from './TileViews';
import { CONTROLS, DEFAULT_TILES, offered, PAY_SCANNERS } from './tiles';
import { TileEditor } from './Tiles';
import { ToolSheet, type Sheet } from './ToolSheet';
import { levelAt, partOf, VolumeStage, type Place } from './VolumeStage';

type Cc = NonNullable<typeof controlCenter>;
type Ask = 'write' | 'dnd' | 'service' | 'names';

const RINGER = ['Ring', 'Vibrate', 'Silent'];
const VOLUME_NAMES = { media: 'Media', ring: 'Ring', notification: 'Notifications', alarm: 'Alarm', call: 'Speaker' };
const NETWORK = { none: 'No network', wifi: 'Wi-Fi', mobile: 'Mobile data', other: 'Connected' };
const SIGNAL = ['very weak', 'weak', 'fair', 'good', 'strong'];
const TEXT_SIZES = [0.85, 1, 1.15, 1.3] as const;
const TEXT_SIZE_NAMES: Record<number, string> = { 0.85: 'Small', 1: 'Normal', 1.15: 'Large', 1.3: 'Largest' };
const NEEDS_WRITE = ['rotation', 'autoBrightness', 'touchSounds', 'touchVibration', 'dialTones'];
/** Held, these open a pop-up here; every other tile opens its page in the phone's settings. */
const HAS_POPUP = ['torch', 'wifi', 'bluetooth', 'mobileData'] as const;
type Held = 'brightness' | 'volume' | 'focus' | (typeof HAS_POPUP)[number];
const HELD_TITLES: Record<Held, string> = { brightness: 'Brightness', volume: 'Sound', focus: 'Focus', torch: 'Torch', wifi: 'Wi-Fi', bluetooth: 'Bluetooth', mobileData: 'Mobile data' };
const NEEDS_SERVICE = ['lockNow', 'screenshot', 'powerMenu'];
/** The app a button opens, by its name: said where the phone has none. */
const APP_FOR: Record<string, string> = { calculator: 'calculator', camera: 'camera', alarms: 'clock', timer: 'clock', calendar: 'calendar' };
const ASK: Record<Exclude<Ask, 'names'>, string> = {
  write: 'For brightness, rotation, screen timeout, text size and touch sounds, Android needs you to allow “Modify system settings” for Phone Themes.',
  dnd: 'For Do not disturb and silent, Android needs you to allow “Do Not Disturb access” for Phone Themes.',
  service: 'For this, turn on “Phone Themes swipe and lock screen” under Accessibility.',
};

/** How long the page lies still before it asks for the names. */
const NAMES_MS = 1200;

/** The space between everything on the page, across and down; between two rows with names it is less (ROW_GAP). */
const GRID_GAP = 14;
/** The connections and the music: how tall their boxes are, and the space round and between the buttons in the first. */
const BOX = 168;
const BOX_EDGE = 10;
/** What else stands on the page above and below: the clock, the two buttons at the top and the phone's own line. */
const AROUND = 116;
/** The round buttons at the top. */
const CORNER = 46;
/**
 * On a screen that lies on its side (a film, a game): the space between the two halves, the page's own edges above and below,
 * and the lowest its boxes get before the page is one to scroll.
 */
const HALVES = 26;
const OVER = 8;
const EDGES = 22;
const LOW_BOX = 132;
/** Everyday shortcuts, put after one's own chosen ones once (the owner asked); taken off again with + like any other. */
const MORE_SHORTCUTS = ['ringer', 'camera', 'calculator', 'alarms', 'screenshot', 'lockNow', 'location', 'dnd'];
/** Those on the small icon pages as they were shown to the owner. */
const PAGE_SHORTCUTS = ['calendar', 'timer', 'cast', 'darkMode', 'note', 'clipboard', 'makeQr', 'nfc', 'emergency', 'dataUsage', 'wallpaper', 'storage'];
export function withMoreShortcuts() {
  let saved = everyday();
  // Once, beside the one they belong to, with the first app that has them. Taken off, they stay off.
  for (const [id, beside] of [['extraDim', 'camera'], ['focus', 'dnd']] as const) {
    if (!offered(id) || readSaved(`${id}Added`)) continue;
    writeSaved(`${id}Added`, true);
    if (saved.tiles.includes(id)) continue;
    const at = saved.tiles.indexOf(beside) + 1 || saved.tiles.length;
    saved = saveTiles([...saved.tiles.slice(0, at), id, ...saved.tiles.slice(at)]);
  }
  return saved;
}
function everyday() {
  const stored = readSaved('settings') as { tiles?: unknown } | null;
  const saved = readCcSettings(stored);
  // true: the first set was added. 2: the second too. 3: Bank mode too.
  const done = readSaved('moreShortcuts');
  if (done === 3) return saved;
  // Never chosen (another setting saves the standard set along with itself): it stays as it is, for good. Added at the
  // next opening instead, the first shortcut a person took off came back, with twenty others.
  if (!Array.isArray(stored?.tiles) || saved.tiles.join() === DEFAULT_TILES.join()) {
    writeSaved('moreShortcuts', 3);
    return saved;
  }
  const more = [...(done ? [] : MORE_SHORTCUTS), ...(done === 2 ? [] : PAGE_SHORTCUTS)];
  const tiles = [...saved.tiles, ...more.filter((id) => !saved.tiles.includes(id))];
  // In front, so that it is on the first page of small buttons.
  const next = { ...saved, tiles: tiles.includes('bankMode') ? tiles : ['bankMode', ...tiles] };
  writeSaved('settings', next);
  writeSaved('moreShortcuts', 3);
  return next;
}

/** Read again first: the history's settings are kept in the same place. */
export function saveTiles(tiles: string[]) {
  const next = { ...readCcSettings(readSaved('settings')), tiles };
  writeSaved('settings', next);
  return next;
}

/** How one control stands right now, read from the phone: never a guess. */
export function look(id: string, state: PhoneState, appName: (pkg: string) => string): TileLook {
  const control = CONTROLS.find((c) => c.id === id);
  if (!control) {
    const name = appName(id.slice(4));
    return { id, name, icon: null, color: '#0A6FE8', state: 'Open', on: false };
  }
  const base = { id, name: control.name, icon: control.icon, color: control.color };
  const onOff = (v: boolean | null | undefined) => (v === null || v === undefined ? 'Tap to switch' : v ? 'On' : 'Off');
  const switched = (on: boolean) => ({ ...base, on, state: NEEDS_WRITE.includes(id) && !state.canWrite ? 'Needs permission' : on ? 'On' : 'Off' });
  const missing = { ...base, on: false, dim: true, state: 'Not here' };
  /** On, and joined to something with a name: that is what it shows. */
  const joined = (on: boolean, off: string, name?: string | null, more?: string | null): TileLook =>
    on && name ? { ...base, on, joined: name, state: more ? `${name} · ${more}` : name } : { ...base, on, state: off };
  switch (id) {
    case 'torch':
      return state.hasTorch ? switched(state.torch) : missing;
    case 'ringer':
      return { ...base, name: RINGER[state.ringer], icon: state.ringer === 0 ? 'notifications' : state.ringer === 1 ? 'phone-portrait' : 'notifications-off', ring: state.ringer, color: RING_FILL[state.ringer] ?? base.color, on: state.ringer !== 0, state: 'Tap to change' };
    case 'dnd':
      return switched(state.dnd);
    case 'focus': {
      const on = focusNow();
      const now = on && FOCUS_LOOKS[on.mode];
      return now ? { ...base, name: now.name, icon: now.icon, color: now.color, on: true, state: untilWords(on) } : { ...base, on: false, state: 'Off' };
    }
    case 'rotation':
      return switched(state.rotation);
    case 'autoBrightness':
      return switched(state.autoBrightness);
    case 'extraDim':
      return state.extraDim === undefined ? missing : { ...base, on: state.extraDim, state: state.service ? onOff(state.extraDim) : 'Needs Accessibility' };
    case 'touchSounds':
      return switched(!!state.touchSounds);
    case 'touchVibration':
      return switched(!!state.touchVibration);
    case 'dialTones':
      return switched(!!state.dialTones);
    case 'bluetooth':
      return joined(
        state.bluetooth === true, state.bluetooth === null ? 'Not on this phone' : state.bluetooth ? 'On' : 'Off',
        state.bluetoothName, state.bluetoothBattery == null ? null : `${state.bluetoothBattery}%`,
      );
    case 'wifi':
      return joined(state.wifi === true, onOff(state.wifi), state.wifiName);
    case 'nfc':
      return state.nfc === null ? missing : { ...base, on: state.nfc, state: onOff(state.nfc) };
    case 'mobileData':
      // In Aeroplane mode the switch stays on, and joins nothing.
      return joined(state.mobileData === true, onOff(state.mobileData), state.airplane ? null : state.operator, state.mobileType);
    case 'airplane':
      return { ...base, on: state.airplane, state: onOff(state.airplane) };
    case 'location':
      return { ...base, on: state.location === true, state: onOff(state.location) };
    case 'batterySaver':
      return { ...base, on: state.batterySaver, state: onOff(state.batterySaver) };
    case 'darkMode':
      return { ...base, on: state.darkMode === true, state: onOff(state.darkMode) };
    case 'hotspot':
      // Some phones do not say.
      return typeof state.hotspot === 'boolean' ? { ...base, on: state.hotspot, state: onOff(state.hotspot) } : { ...base, on: false, state: 'Tap to switch' };
    case 'nightLight':
      // Some phones do not say.
      return { ...base, on: state.nightLight === true, state: onOff(state.nightLight) };
    case 'cast':
      return { ...base, on: !!state.cast, state: state.cast ? 'On' : 'Tap to switch' };
    case 'vpn':
      return { ...base, on: !!state.vpn, state: `${state.vpn ? 'On' : 'Off'} ›` };
    case 'bankMode':
      // Lit while the Accessibility switch is off, which is what banking apps ask for.
      return { ...base, on: !state.service, state: state.service ? 'Tap for bank apps' : 'On · tap to end' };
    case 'record':
      return state.canRecord === false ? { ...missing, state: 'Needs Android 10' } : { ...base, on: recorded(state), state: recorded(state) ? 'Recording · tap to stop' : 'Press' };
  }
  if (NEEDS_SERVICE.includes(id)) return { ...base, on: false, state: state.service ? 'Press' : 'Needs Accessibility' };
  return { ...base, on: false, state: control.kind === 'page' ? 'Settings ›' : 'Open' };
}

/** The screen is being recorded, by whichever recorder. */
const recorded = (state: PhoneState) => state.record ?? !!state.recording;

export function Controls({ cc, onClose, onOpened, row: given, shown = true }: {
  cc: Cc;
  /** Closes the panel, so that a screenshot is of the screen behind it. */
  onClose?: () => void;
  /** An app was opened from here. */
  onOpened?: () => void;
  /** The row of pages this centre is one of; its further pages of shortcuts go on in it. */
  row?: SwipeRow;
  /** False while the other centre is on show. */
  shown?: boolean;
}) {
  const real = usePhoneState()!;
  useFocus();
  // What was pressed in the phone's own quick settings shows as done at once: until it is, a picture of this page is all
  // there is to be seen.
  const [hoped, setHoped] = useState<{ id: string; on: boolean } | null>(null);
  const state = hoped && hoped.id in real ? { ...real, [hoped.id]: hoped.on } : real;
  const onShow = useRef(shown);
  useEffect(() => {
    onShow.current = shown;
  }, [shown]);
  useEffect(() => {
    if (!hoped) return;
    const timer = setTimeout(() => {
      setHoped(null);
      // A phone may call a switch by another name (Wi-Fi by the network's, once it is on), and it is not found. Android's own
      // small pop-up or question is there then.
      const now = (cc.getState() as unknown as Record<string, unknown>)[hoped.id];
      if (!onShow.current || typeof now !== 'boolean' || now === hoped.on) return;
      if (hoped.id === 'bluetooth' && hoped.on) cc.action('bluetoothOn', 0);
      else if (WITH_POPUP.includes(hoped.id)) cc.openPage(hoped.id);
    }, hoped.id === 'record' ? RECORD_MS : HOPED_MS);
    return () => clearTimeout(timer);
  }, [cc, hoped]);
  // The code scanner is waited for only while this page is on show.
  const [scanner] = useState(() => new Later());
  useEffect(() => () => scanner.off(), [scanner, shown]);
  const [row] = useState(() => given ?? new SwipeRow(1, false));
  const [ask, setAsk] = useState<Ask | null>(null);
  const [message, setMessage] = useState('');
  // Said long enough to be read; then the page is itself again.
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 2500 + message.length * 60);
    return () => clearTimeout(timer);
  }, [message]);
  const [editing, setEditing] = useState(false);
  // The shortcuts as they were when editing began, for Cancel.
  const [tilesBefore, setTilesBefore] = useState<string[]>([]);
  const [more, setMore] = useState(false);
  const [held, setHeld] = useState<Held | null>(null);
  // The volume screen: where the bar is that opens it, and how far it is there. The page goes as it comes.
  const volumeBar = useRef<ComponentRef<typeof View>>(null);
  const [barAt, setBarAt] = useState<Place>();
  const [aside] = useState(() => new Animated.Value(0));
  const [goes] = useState(() => ({
    opacity: aside.interpolate({ inputRange: [0, 0.8], outputRange: [1, 0], extrapolate: 'clamp' }),
    transform: [{ scale: aside.interpolate({ inputRange: [0, 1], outputRange: [1, 0.93] }) }],
  }));
  const [strength, setStrength] = useState(0);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  // The width the page has: with a large display size there are fewer points across, and everything shrinks to fit.
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [laid, setLaid] = useState(0);
  // Which page is on show: those of the shortcuts, then the music, then the connections.
  const at = useSyncExternalStore(row.subscribe, row.resting);
  // How many pages of shortcuts there are, as last drawn.
  const [count, setCount] = useState(1);
  const face = faceAt(at, count);
  // The two pages beside the controls are made once these lie still, or as one of them is asked for.
  const [beside, setBeside] = useState(false);
  const setFace = useCallback((to: Face) => {
    if (to !== 'main') setBeside(true);
    row.go(pageOf(to, count));
  }, [row, count]);
  useEffect(() => {
    if (!shown || beside) return;
    const soon = setTimeout(() => startTransition(() => setBeside(true)), BESIDE_MS);
    return () => clearTimeout(soon);
  }, [shown, beside]);
  const [tall, setTall] = useState({ music: 0, links: 0 });
  // Back goes a step, the nearest first: a tool's sheet, then the editor or the further settings.
  const back = useCallback(() => {
    console.log(`Centre: back on the controls, sheet ${!!sheet}, editing ${editing}, more ${more}, face ${face}`);
    if (sheet) return setSheet(null);
    setEditing(false);
    setMore(false);
    setFace('main');
  }, [sheet, setFace, editing, more, face]);
  useStepBack(shown && (editing || more || !!sheet || face !== 'main'), back, 'the controls');
  // These have the page to themselves: no swipe leads away from them.
  const alone = editing || more || !!sheet;
  // What is on show now. The first one comes in with the centre itself, the others softly in its place.
  const view = editing ? 'editor' : sheet ? 'sheet' : more ? 'more' : 'pages';
  const [viewed, setViewed] = useState(view);
  const [turned, setTurned] = useState(false);
  if (viewed !== view) {
    setViewed(view);
    setTurned(true);
  }
  useEffect(() => {
    row.hold(alone);
    return () => row.hold(false);
  }, [row, alone]);
  const [settings, setSettings] = useState(withMoreShortcuts);
  // Only for the further settings, and not quick to read: they are asked for as those open.
  const [device, setDevice] = useState<ReturnType<Cc['getDevice']> | null>(null);
  const [paired, setPaired] = useState<string[] | null>(null);
  const showMore = () => {
    setDevice(cc.getDevice?.() ?? null);
    setPaired(cc.getBluetoothDevices?.() ?? null);
    setMore(true);
  };
  const { apps } = useInstalledApps();
  const appName = (pkg: string) => apps.find((a) => a.packageName === pkg)?.label ?? 'App';
  const [strengthOfGlass, setGlass] = useState(() => readGlass(readSaved('glass')));
  const save = (tiles: string[]) => setSettings(saveTiles(tiles));

  /** Why something could not be done ('': it was): said on the page, and felt. */
  const say = useCallback((why: string) => {
    if (why) feel('no');
    setMessage(why);
  }, []);
  const set = useCallback(
    (name: string, value: number) => {
      const result = cc.set(name, value);
      setAsk(result === 'needs_write' ? 'write' : result === 'needs_dnd' ? 'dnd' : null);
      say(
        result === 'failed' ? 'The phone did not allow that change.'
        : result === 'dnd_elsewhere' ? 'Do not disturb was switched on somewhere else. Switch it off there, or in the phone’s settings.'
        : '',
      );
      read();
      return result;
    },
    [cc, say],
  );
  /** While a slider is dragged: only the change itself. The phone is read once the finger lifts. */
  const drag = (name: string, value: number) => {
    const result = cc.set(name, value);
    if (result === 'needs_write') setAsk('write');
    else if (result === 'needs_dnd') setAsk('dnd');
    // What has to be allowed is said on the page, under the pop-up.
    if (result === 'needs_write' || result === 'needs_dnd') setHeld(null);
  };
  const [sent] = useState(() => new Sent());
  const lifted = () => {
    sent.clear();
    read();
  };
  const open = (page: string) => {
    if (!cc.openPage(page)) say('This phone has no such settings page.');
  };
  const act = (name: string, value = 0, after?: () => void) => {
    const result = cc.action(name, value);
    setAsk(result === 'needs_service' ? 'service' : null);
    const app = APP_FOR[name];
    say(
      result === 'failed' ? (app ? `No ${app} app was found on this phone.` : 'The phone could not do that.')
      : result === 'unsupported' ? 'This phone cannot do that.'
      : '',
    );
    if (result === 'ok') after?.();
    read();
    return result;
  };

  /** For what Android lets no app switch: its quick settings are opened and the switch pressed there. */
  const quick = (id: string) => {
    backAtOnce();
    const result = cc.quickTap?.(id);
    // An older app that has no button for this one opens its settings page instead.
    if (result === undefined || result === 'unsupported') return open(CONTROLS.find((c) => c.id === id)?.page ?? id);
    setAsk(result === 'needs_service' ? 'service' : null);
    if (result === 'failed') say('The phone could not do that.');
    const is = (state as unknown as Record<string, unknown>)[id];
    if (result === 'ok' && typeof is === 'boolean') setHoped({ id, on: !is });
  };

  // The names under Wi-Fi and Bluetooth: asked for once, when the page has come to rest, with the reason why.
  const [nameless, setNameless] = useState<NameKind[]>([]);
  const quiet = shown && !editing && !more && !sheet && !held && !ask;
  const { wifi, wifiName, bluetooth: blue } = state;
  useEffect(() => {
    if (!quiet || wifiName === undefined || !(wifi || blue)) return;
    let gone = false;
    const timer = setTimeout(() => {
      notAllowed(cc.getState()).then((kinds) => {
        const fresh = notYetAsked(kinds);
        if (gone || !fresh.length) return;
        setAsked(fresh);
        setNameless(fresh);
        setAsk('names');
      }, noted('controls'));
    }, NAMES_MS);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [cc, quiet, wifi, blue, wifiName]);
  const allowNames = (kinds: NameKind[]) => {
    allow(kinds)
      .then((answer) => {
        read();
        if (answer === 'never') return void Linking.openSettings();
        if (answer === 'no') return say(kinds.includes('wifi') ? 'For the name of the Wi-Fi, choose “Precise” location.' : 'Allow “Nearby devices” for the name.');
        if (kinds.includes('wifi') && cc.getState().location === false) setMessage('Switch Location on to see the name of the Wi-Fi.');
      })
      .catch(noted('controls'));
  };
  // For a held button: which of the names still have to be allowed.
  const [lacks, setLacks] = useState<NameKind[]>([]);

  const bluetooth = () => {
    // Pressed in quick settings both ways. Android's own small "Allow" box only where that cannot be done.
    if (state.service && typeof state.bluetooth === 'boolean') return quick('bluetooth');
    if (act('bluetoothOn') !== 'needs_bluetooth') return;
    PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT)
      .then((answer) => {
        if (answer !== 'granted') return setMessage('Allow “Nearby devices” to switch Bluetooth on from here.');
        setPaired(cc.getBluetoothDevices());
        act('bluetoothOn');
      })
      .catch(noted('controls'));
  };

  const press = (id: string) => {
    setMessage('');
    if (id.startsWith('app:')) return openApp(id.slice(4), { onOpened });
    switch (id) {
      case 'torch':
        return state.hasTorch ? set('torch', state.torch ? 0 : 1) : setMessage('This phone has no torch.');
      case 'ringer': {
        const after = (state.ringer + 1) % 3;
        // Silent is left out until it is allowed, so that the button never stops on vibrate.
        const next = after === 2 && !state.canDnd ? 0 : after;
        setRings(next);
        return set('ringer', next);
      }
      case 'dnd':
      case 'rotation':
      case 'autoBrightness':
      case 'touchSounds':
      case 'touchVibration':
      case 'dialTones':
        return set(id, state[id] ? 0 : 1);
      case 'focus':
        return setHeld('focus');
      case 'extraDim':
        return state.service ? set(id, state.extraDim ? 0 : 1) : setAsk('service');
      case 'bluetooth':
        return bluetooth();
      // Switched at a press, nothing opens (the owner, 30 Dec).
      case 'mobileData':
      case 'nfc':
      case 'wifi':
      case 'airplane':
      case 'hotspot':
      case 'location':
      case 'batterySaver':
      case 'darkMode':
      case 'nightLight':
      case 'cast':
      case 'vpn':
        return quick(id);
      case 'record':
        if (state.recording) return void act('recordStop');
        // The phone's own recorder: started, or stopped where it is at work (`PhoneRecorder.kt`). Never this app's instead: Android
        // asks for that one whether to share the screen, which reads like casting (the owner wants none of it, 30 Dec).
        return quick(id);
      case 'screenshot':
        return void act('screenshot', 0, onClose);
      case 'bankMode': {
        // A plain on and off button.
        if (!state.service) {
          // Android lets no app switch this on by itself: its own page is opened, one tap from done.
          LauncherKit?.openLockServiceSettings();
          ToastAndroid.show('Turn on “Phone Themes swipe and lock screen” to end Bank mode.', ToastAndroid.LONG);
          return onOpened?.();
        }
        if (!LauncherKit?.turnOffLockService?.()) return setMessage('Bank mode needs the new app. For now, turn the switch off under Accessibility.');
        setKept('bankMode', 'on');
        setMessage('Bank mode on. Close your bank app fully and open it. Tap Bank mode again to end it.');
        return read();
      }
      case 'scanPhonePe':
      case 'scanGPay':
      case 'scanPaytm': {
        const pay = PAY_SCANNERS[id];
        if (LauncherKit?.openShortcut?.(pay.app, 'scan')) return onOpened?.();
        // No "Scan" shortcut to be had: the app itself, where Scan is on the first screen.
        return openApp(pay.app, { onOpened });
      }
      case 'timer':
        return void act('timer', 5, () => setMessage('A 5 minute timer has started in the clock app.'));
      case 'scanQr': {
        let opened = false;
        const camera = () => {
          scanner.off();
          if (opened) return;
          opened = true;
          // The phone's own camera reads codes too.
          if (act('camera') === 'ok') setMessage('Point the camera at the code.');
        };
        // Where Google's services are switched off its scanner says nothing, ever. Once its page is in front, this one is not.
        scanner.in(NO_SCANNER_MS, () => AppState.currentState === 'active' && camera());
        return void cc.scanCodeAsync().then(
          (text) => {
            scanner.off();
            if (text) setSheet({ kind: 'scanned', text });
          },
          (e) => {
            noted('controls')(e);
            camera();
          },
        );
      }
      case 'makeQr':
      case 'clipboard':
      case 'note':
        return setSheet({ kind: id });
    }
    const control = CONTROLS.find((c) => c.id === id);
    if (control?.kind === 'page') return open(control.page ?? id);
    act(id);
  };
  /** Touch and hold: a pop-up with more for that control, or else the phone's own page for it. */
  const hold = (id: string) => {
    if (id === 'focus') return setHeld('focus');
    const popup = HAS_POPUP.find((h) => h === id);
    if (popup) {
      notAllowed(state).then(setLacks, noted('controls'));
      return setHeld(popup);
    }
    const page = CONTROLS.find((c) => c.id === id)?.page;
    if (page) open(page);
  };

  const pane = glass(strengthOfGlass);
  const tile = (id: string, style?: StyleProp<ViewStyle>, badge?: boolean) => {
    const t = look(id, state, appName);
    return <PillTile tile={t} look={style} badge={badge ? t.color : undefined} onPress={() => press(id)} onLongPress={() => hold(id)} />;
  };
  const round = (id: string, size: number, room: number) => (
    <RoundTile key={id} tile={look(id, state, appName)} look={pane} size={size} room={room} onPress={() => press(id)} onLongPress={() => hold(id)} />
  );
  const cell = (id: string) => (
    <View key={id} style={styles.cell}>
      {tile(id)}
    </View>
  );

  const beginEditing = () => {
    setTilesBefore(settings.tiles);
    setEditing(true);
  };

  const asked = ask && (
        <Card>
          <View style={local.block}>
            <Text style={local.text}>{ask === 'names' ? WHY[nameless.length > 1 ? 'both' : (nameless[0] ?? 'wifi')] : ASK[ask]}</Text>
            <View style={local.actions}>
              <Button
                title={ask === 'names' ? 'Allow' : 'Open the setting'}
                onPress={() => {
                  if (ask === 'names') allowNames(nameless);
                  else if (ask === 'service') LauncherKit?.openLockServiceSettings();
                  else cc.openAccess(ask);
                  setAsk(null);
                }}
              />
              <Button title="Not now" quiet onPress={() => setAsk(null)} />
            </View>
          </View>
        </Card>
      );
  /** Shown under More, where the top is out of sight. */
  const notices = (
    <>
      {asked}
      {message ? <Text style={[styles.message, styles.messageOnLight]}>{message}</Text> : null}
    </>
  );

  // As on an iPhone: the connections in one box, rotation, Do not disturb and the ringer beside the bars, and all
  // the rest round, in pages underneath. A button for something this phone says it does not have (NFC) is left off
  // rather than shown faded.
  const missing = [...(state.nfc === null ? ['nfc'] : []), ...['extraDim', 'focus'].filter((id) => !offered(id))];
  // On its side there is little height and much width: the boxes and the bars stand to the left, the shortcuts to the right.
  const lies = window.width > window.height;
  const all = laid || Math.min(window.width, lies ? ACROSS : COLUMN) - (lies ? 60 : 32);
  const wide = lies ? Math.floor((all - HALVES) / 2) : all;
  const high = window.height - insets.top - insets.bottom - EDGES;
  const boxH = lies ? Math.max(LOW_BOX, Math.min(BOX, Math.floor((high - GRID_GAP) / 2))) : BOX;
  // One grid for the whole page: four columns, the same space between them everywhere. A button and a tall bar fill one
  // column, a box two of them, so every edge stands in line. (A hair less than a quarter: rounded up, the fourth would not fit.)
  const column = (wide - 3 * GRID_GAP) / 4 - 0.02;
  // Every button has its name under it. What is left of the screen says how large they are, and how many go on a page.
  const name = nameRoom();
  const shortcuts = arrange(settings.tiles, missing, 999).pages[0].length;
  const { size, rows } = lies
    ? fitAcross({ box: boxH, height: high - CORNER - GRID_GAP, column, name, count: shortcuts })
    : fitRows({ height: window.height - AROUND - BOX - 3 * GRID_GAP, column, name, count: shortcuts });
  const places = arrange(settings.tiles, missing, rows * 4);
  // The music and the connections come after the shortcuts, in the same row.
  const pages = places.pages.length;
  if (pages !== count) setCount(pages);
  useLayoutEffect(() => {
    row.reach(pages + 2, !alone);
  }, [row, pages, alone]);
  const apart = lies ? all + HALVES * 2 : window.width;
  const slides = useMemo(
    () => ({
      main: { transform: [{ translateX: along(row.at, { from: pages, to: pages + 2, wide: apart }) }] },
      music: { transform: [{ translateX: along(row.at, { from: pages, to: pages + 2, wide: apart, start: apart }) }] },
      links: { transform: [{ translateX: along(row.at, { from: pages, to: pages + 2, wide: apart, start: 2 * apart, after: true }) }] },
    }),
    [row, pages, apart],
  );

  if (editing) {
    return (
      <Rising key={view} style={[styles.sheet, styles.single]}>
        <EditBar
          onCancel={() => {
            save(tilesBefore);
            setEditing(false);
          }}
          onDone={() => setEditing(false)}
        />
        {/* Above the long list: pressed from under it, the further settings opened scrolled to their end. */}
        <Button title="More settings" quiet onPress={() => { setEditing(false); showMore(); }} />
        <Card>
          <View style={local.block}>
            <Text style={local.text}>Glass strength: left is clear, right is frosted.</Text>
            <Slider
              accessibilityLabel="Glass strength"
              value={strengthOfGlass}
              onChange={(v) => {
                setGlass(v);
                writeSaved('glass', v);
              }}
              icon={() => <Ionicons name="water" size={20} color={INK} />}
              trackColor={FILL}
              fillColor="#A8D1FF"
              style={styles.slider}
            />
          </View>
        </Card>
        <TileEditor
          tiles={settings.tiles}
          look={(id) => look(id, state, appName)}
          onChange={save}
        />
      </Rising>
    );
  }
  if (sheet) {
    return (
      <Rising key={view} style={[styles.sheet, styles.single]}>
        <ToolSheet sheet={sheet} cc={cc} onClose={() => setSheet(null)} />
      </Rising>
    );
  }

  const volume = (v: PhoneState['volumes'][number]) => (
    <View key={v.name} style={styles.sliderRow}>
      <Slider
        accessibilityLabel={`${VOLUME_NAMES[v.name]} volume`}
        value={partOf(v)}
        onChange={(p) => setVolume(v, p)}
        onEnd={lifted}
        icon={() => <Ionicons name={v.name === 'alarm' ? 'alarm' : v.name === 'ring' ? 'call' : 'notifications'} size={20} color={INK} />}
        trackColor={FILL}
        fillColor="#A8D1FF"
        style={styles.slider}
      />
    </View>
  );
  const media = state.volumes.find((v) => v.name === 'media');
  const setVolume = (v: PhoneState['volumes'][number], p: number) => {
    const level = levelAt(v, p);
    if (sent.isNew(v.name, level, v.level)) drag(v.name, level);
  };
  const setMedia = (p: number) => {
    if (media) setVolume(media, p);
  };
  const openVolume = () => {
    const at = volumeBar.current?.getBoundingClientRect?.();
    setBarAt(at?.width ? { x: at.x, y: at.y, width: at.width, height: at.height } : undefined);
    setHeld('volume');
  };


  /** A change made in the pop-up; one the phone refuses or must first allow closes it, so the reason shows. */
  const change = (name: string, value: number) => {
    if (set(name, value) !== 'ok') setHeld(null);
  };
  const levels = state.torchLevels ?? 1;
  const strengths = [...new Set([1, Math.ceil(levels / 2), levels])];
  const strengthNames = strengths.length === 3 ? ['Low', 'Medium', 'High'] : strengths.length === 2 ? ['Low', 'High'] : ['On'];
  // Off, or which of the strengths is shining; switched on elsewhere, the full one.
  const torchAt = !state.torch ? 0 : strengths.indexOf(strength) + 1 || strengths.length;
  const setTorch = (step: number) => {
    if (step === 0) return change('torch', 0);
    setStrength(strengths[step - 1]);
    if (strengths.length > 1) change('torchLevel', strengths[step - 1]);
    else change('torch', 1);
  };
  /** A button under a tall bar that leaves this screen to do its job. */
  const leaving = (id: string) => () => {
    setHeld(null);
    press(id);
  };
  const stageButton = (id: string, onPress: () => void, label?: string) => {
    const t = look(id, state, appName);
    return { label: label ?? t.name, icon: t.icon!, state: t.state, on: t.on, onPress };
  };
  const popup =
    held === 'brightness' ? (
      <HoldStage onClose={() => setHeld(null)}>
        <StageBar
          label="Brightness level"
          icon="sunny"
          value={state.brightness}
          onChange={(v) => drag('brightness', v)}
          onEnd={lifted}
          buttons={[
            stageButton('darkMode', leaving('darkMode')),
            { ...stageButton('nightLight', leaving('nightLight')), icon: 'moon' },
            stageButton('autoBrightness', () => change('autoBrightness', state.autoBrightness ? 0 : 1)),
          ]}
        />
      </HoldStage>
    ) : held === 'volume' && media ? (
      <VolumeStage
        volumes={state.volumes}
        from={barAt}
        away={aside}
        device={state.bluetooth ? state.bluetoothName : null}
        ringer={state.ringer}
        onRinger={(mode) => {
          // Silent needs Android's permission: the centre under this asks for it.
          if (mode !== 2 || state.canDnd) setRings(mode);
          if (set('ringer', mode) !== 'ok') setHeld(null);
        }}
        onChange={setVolume}
        onEnd={lifted}
        onSettings={leaving('sound')}
        onClose={() => setHeld(null)}
      />
    ) : held === 'torch' ? (
      <HoldStage onClose={() => setHeld(null)}>
        {state.hasTorch ? <TorchStage at={torchAt} steps={strengthNames} onChange={setTorch} /> : <Text style={styles.message}>This phone has no torch.</Text>}
      </HoldStage>
    ) : held === 'focus' ? (
      <FocusPopup
        onClose={() => setHeld(null)}
        onOpened={onOpened}
        onTurned={() => {
          if (!state.canDnd) {
            setHeld(null);
            setAsk('dnd');
          }
          setTimeout(read, 400);
        }}
      />
    ) : held === 'wifi' || held === 'bluetooth' || held === 'mobileData' ? (
      <HoldPopup title={HELD_TITLES[held]} onClose={() => setHeld(null)}>
        <PopupSwitch
          label={HELD_TITLES[held]}
          value={!!state[held]}
          onChange={() => {
            setHeld(null);
            press(held);
          }}
        />
        {held !== 'mobileData' && lacks.includes(held) ? (
          <PopupLink
            title="Show the name"
            onPress={() => {
              setHeld(null);
              allowNames([held]);
            }}
          />
        ) : held === 'wifi' && state.wifi && state.wifiName === null && state.location === false ? (
          <PopupLink
            title="Switch Location on to see the name"
            onPress={() => {
              setHeld(null);
              open('location');
            }}
          />
        ) : null}
        <PopupLink
          title={`Open ${HELD_TITLES[held]} settings`}
          onPress={() => {
            setHeld(null);
            open(CONTROLS.find((c) => c.id === held)?.page ?? held);
          }}
        />
      </HoldPopup>
    ) : null;

  const others = CONTROLS.filter((c) => offered(c.id) && !settings.tiles.includes(c.id));
  /** How wide a name may be: up to that of the next button. */
  const room = column + GRID_GAP - 3;
  /** A button with its name, and two of them one under the other, as beside the bars. */
  const cellH = size + name;
  const pair = 2 * cellH + ROW_GAP;
  /** One of the four in the connections box. */
  const inBox = Math.floor((boxH - 2 * BOX_EDGE - ROW_GAP) / 2 - name);
  const boxRoom = Math.min(column + GRID_GAP / 2 - 7, 90);
  const bars = [{ width: size, height: pair - name, borderRadius: size / 2 }, pane];
  const cellOf = { width: column, alignItems: 'center' } as const;

  // Further settings are a view of their own: under the tiles they opened out of sight.
  if (more) {
    return (
      <Rising key={view} style={[styles.page, styles.sheet, styles.single]}>
        <Soft accessibilityRole="button" onPress={() => setMore(false)} style={styles.more}>
          <Text style={styles.moreText}>Close more settings</Text>
        </Soft>
          {notices}
          <Heading>Volume</Heading>
          <Card>
            <View style={local.block}>{state.volumes.filter((v) => v.name !== 'media').map(volume)}</View>
          </Card>
          {state.torch && (state.torchLevels ?? 1) > 1 && (
            <>
              <Heading>Torch strength</Heading>
              <Card>
                <View style={local.block}>
                  <Pills options={Array.from({ length: state.torchLevels }, (_, i) => i + 1)} value={0} onChange={(v) => set('torchLevel', v)} />
                </View>
              </Card>
            </>
          )}
          <Heading>Screen off after</Heading>
          <Card>
            <View style={local.block}>
              <Pills options={TIMEOUTS} value={state.timeout as (typeof TIMEOUTS)[number]} onChange={(v) => set('timeout', v)} label={timeoutName} />
            </View>
          </Card>
          <Heading>Text size</Heading>
          <Card>
            <View style={local.block}>
              <Pills
                options={TEXT_SIZES}
                value={(TEXT_SIZES.find((s) => Math.abs(s - (state.fontScale ?? 1)) < 0.02) ?? 0) as (typeof TEXT_SIZES)[number]}
                onChange={(v) => set('fontScale', v)}
                label={(v) => TEXT_SIZE_NAMES[v]}
              />
            </View>
          </Card>
          <Heading>More controls</Heading>
          <View style={styles.dark}>
            <View style={styles.others}>{others.map((c) => cell(c.id))}</View>
          </View>
          <Heading>Network and phone</Heading>
          <Card>
            <Row title="Network" value={state.network === 'none' ? NETWORK.none : `${NETWORK[state.network]}${state.internet ? '' : ', no internet'}`} />
            {state.signal != null && <Row title="Signal" value={SIGNAL[state.signal]} />}
            {state.speedDown ? <Row title="Link speed, about" value={`${state.speedDown.toFixed(0)} Mbps`} /> : null}
            {state.operator ? <Row title="Mobile operator" value={state.operator} /> : null}
            <Row title="VPN" value={state.vpn ? 'On' : 'Off'} />
            {paired?.length ? <Row title="Paired Bluetooth" subtitle={paired.join(', ')} /> : null}
            {(state.health !== null || state.temperature !== null) && (
              <Row title="Battery health" value={[state.health, state.temperature === null ? null : `${state.temperature.toFixed(0)}°C`].filter(Boolean).join(', ')} />
            )}
            <Row title="Storage" value={`${gigabytes(state.storageFree)} free of ${gigabytes(state.storageTotal)}`} />
          </Card>
          {popup}
          {device && (
            <>
              <Heading>This phone</Heading>
              <Card>
                <Row title="Model" value={device.model} />
                <Row title="Android" value={`${device.android}, security update ${device.patch}`} />
                <Row title="Processor" value={device.processor} />
                <Row title="Memory" value={`${gigabytes(device.ramFree)} free of ${gigabytes(device.ramTotal)}`} />
                <Row title="Screen" value={device.screen} />
                {device.voltage !== null && <Row title="Battery voltage" value={`${device.voltage.toFixed(2)} V`} />}
              </Card>
            </>
          )}
          <Note>Touch and hold a tile, the brightness bar or the volume bar for more.</Note>
      </Rising>
    );
  }

  const link = (id: string, big?: boolean) => (
    <LinkTile key={id} tile={look(id, state, appName)} look={pane} big={big} low={lies} onPress={() => press(id)} onLongPress={() => hold(id)} />
  );
  const corner = (label: string, icon: 'add' | 'power', onPress: () => void) => (
    <Soft accessibilityRole="button" accessibilityLabel={label} hitSlop={10} onPress={onPress} style={[styles.corner, pane]}>
      <Ionicons name={icon} size={23} color="#FFFFFF" />
    </Soft>
  );
  const corners = (
    <Arrives order={0} style={styles.top}>
      {corner('Edit controls', 'add', beginEditing)}
      {!lies && <Tabs row={row} count={pages} face={face} onChange={setFace} look={pane} />}
      {corner('Power menu', 'power', () => press('powerMenu'))}
    </Arrives>
  );
  /** Out of sight, no finger and no screen reader finds it. */
  const unseen = (on: boolean) =>
    ({ pointerEvents: on ? 'auto' : 'none', accessibilityElementsHidden: !on, importantForAccessibility: on ? 'auto' : 'no-hide-descendants' }) as const;
  const grown = (which: 'music' | 'links', height: number) => setTall((was) => (was[which] === height ? was : { ...was, [which]: height }));
  return (
    <Animated.View style={[styles.frame, goes]}>
      {/* Press and hold any empty space to edit, as well as the + at the top. */}
      <Pressable testID="controls-page" accessible={false} collapsable={false} onLongPress={beginEditing} onLayout={(e) => setLaid(e.nativeEvent.layout.width)} style={[styles.page, styles.front]}>
        {!lies && corners}
        <Rising key={view} still={!turned} style={[styles.deck, face !== 'main' && { minHeight: tall[face] }]}>
          <Animated.View {...unseen(face === 'main')} style={[styles.face, lies && styles.halves, slides.main]}>
            <View style={lies ? styles.half : styles.upper}>
              <View style={styles.row}>
                <Arrives order={1} side={-1} style={styles.beside}>
                  <View style={[styles.box, { height: boxH }, pane]}>
                  {places.large.map((id) => (
                    <View key={id} style={[styles.inBox, { width: boxRoom }]}>{round(id, inBox, boxRoom)}</View>
                  ))}
                  {/* The others as small signs, which open the page with all of them. */}
                  {places.large.length === 3 && (
                    <Soft
                      accessibilityRole="button"
                      accessibilityLabel="More connections"
                      onPress={() => setFace('links')}
                      onLongPress={() => setFace('links')}
                      style={[styles.inBox, { width: boxRoom }]}
                    >
                      <View style={[styles.cluster, { width: inBox, height: inBox }, places.small.length < 3 && styles.middle]}>
                        {places.small.length === 0 && <Ionicons name="radio" size={Math.round(inBox * 0.4)} color="#FFFFFF" />}
                        {places.small.map((id, i) => {
                          const t = look(id, state, appName);
                          return (
                            <View key={id} style={[styles.dot, { width: inBox / 2 - 2, height: inBox / 2 - 2 }, t.on && styles.dotOn, i === 2 && places.small.length === 3 && styles.third]}>
                              <Picture tile={t} size={Math.round(inBox * 0.23)} color="#FFFFFF" />
                            </View>
                          );
                        })}
                      </View>
                      <NameUnder room={boxRoom}>More</NameUnder>
                    </Soft>
                  )}
                  </View>
                </Arrives>
                <Arrives order={1} side={1} style={styles.beside}>
                  <MusicCard look={pane} height={boxH} shown={shown} onOpen={() => setFace('music')} />
                </Arrives>
              </View>
              <View style={styles.row}>
                {/* Two rows beside the bars. One alone in its row fills it, with its name in it. */}
                <Arrives order={2} side={-1} style={[styles.column, places.beside.length === 1 && styles.centred]}>
                  {places.beside.map((ids) =>
                    ids.length > 1 ? (
                      <View key={ids[0]} style={styles.pair}>
                        {ids.map((id) => (
                          <View key={id} style={cellOf}>{round(id, size, room)}</View>
                        ))}
                      </View>
                    ) : (
                      <View key={ids[0]} style={{ height: cellH }}>{tile(ids[0], [pane, { height: size, borderRadius: size / 2 }], true)}</View>
                    ),
                  )}
                </Arrives>
                <View style={styles.bars}>
                  <Arrives order={2} side={0.4} style={cellOf}>
                    <Slider
                      accessibilityLabel="Brightness"
                      orientation="vertical"
                      value={state.brightness}
                      onChange={(v) => drag('brightness', v)}
                      onEnd={lifted}
                      onLongPress={() => setHeld('brightness')}
                      icon={() => <Ionicons name="sunny" size={28} color="#E6A400" />}
                      trackColor={pane.backgroundColor}
                      fillColor={LIT}
                      style={bars}
                    />
                    <NameUnder room={room}>Brightness</NameUnder>
                  </Arrives>
                  {media && (
                    <Arrives order={2} side={1} style={cellOf}>
                      <View ref={volumeBar} collapsable={false}>
                        <Slider
                          accessibilityLabel="Media volume"
                          orientation="vertical"
                          value={partOf(media)}
                          onChange={setMedia}
                          onEnd={lifted}
                          onLongPress={openVolume}
                          icon={() => <Ionicons name={media.level > media.min ? 'volume-high' : 'volume-mute'} size={28} color="#0A84FF" />}
                          trackColor={pane.backgroundColor}
                          fillColor={LIT}
                          style={bars}
                        />
                      </View>
                      <NameUnder room={room}>Volume</NameUnder>
                    </Arrives>
                  )}
                </View>
              </View>
            </View>
            <View style={lies ? styles.side : styles.lower}>
              {lies && corners}
              <Shortcuts row={row} pages={places.pages} wide={wide} column={column} gap={GRID_GAP} down={ROW_GAP} apart={lies ? wide + HALVES : window.width} ends={false} page={Math.max(1, Math.min(places.pages.length, at))} spot={(id) => round(id, size, room)} />
            </View>
          </Animated.View>
          {(beside || face !== 'main') && (
            <Animated.View {...unseen(face === 'music')} style={[styles.next, slides.music]}>
              <View onLayout={(e) => grown('music', e.nativeEvent.layout.height)} style={lies ? styles.wide : styles.single}>
                <MusicPage look={pane} low={lies} level={media ? partOf(media) : null} onLevel={setMedia} onLevelEnd={lifted} onOutput={() => press('output')} />
              </View>
            </Animated.View>
          )}
          {(beside || face !== 'main') && (
            <Animated.View {...unseen(face === 'links')} style={[styles.next, slides.links]}>
              <View onLayout={(e) => grown('links', e.nativeEvent.layout.height)} style={lies ? styles.flat : [styles.links, styles.single]}>
                {!lies && link('airplane')}
                <View style={[styles.squares, lies && styles.across]}>{['wifi', 'hotspot', 'mobileData', 'bluetooth'].map((id) => link(id, true))}</View>
                {lies && link('airplane')}
                {link('location')}
                {link('vpn')}
                {state.nfc !== null && link('nfc')}
              </View>
            </Animated.View>
          )}
        </Rising>
        {popup}
        {/* Over the page, which stays as it is under it. */}
        <Said text={ask ? '' : message} />
        {asked && <Rising style={styles.said}>{asked}</Rising>}
      </Pressable>
      {lies && (
        <Arrives order={2} side={1}>
          <Rail face={face} onChange={setFace} />
        </Arrives>
      )}
    </Animated.View>
  );
}

/** Something to be done in a while, unless it is called off. */
class Later {
  private timer?: ReturnType<typeof setTimeout>;
  in(ms: number, what: () => void) {
    this.off();
    this.timer = setTimeout(what, ms);
  }
  off() {
    clearTimeout(this.timer);
  }
}

/** So much later than the centre the pages beside it are made, in ms. */
const BESIDE_MS = 600;
/** How long a press may take in the phone's own quick settings before the page tells what the phone says again. */
const HOPED_MS = 6000;
/** Google's code scanner stands in front by then, on a slow phone too. */
const NO_SCANNER_MS = 6000;
/** The phone's recorder may count down first, and there is a second way to it. */
const RECORD_MS = 12000;
/** Android has a small pop-up with the switch in it for these. */
const WITH_POPUP = ['wifi', 'mobileData', 'nfc', 'bluetooth'];

/** One line about what was pressed: it comes and goes softly, and moves nothing. */
function Said({ text }: { text: string }) {
  const [last, setLast] = useState(text);
  if (text && text !== last) setLast(text);
  return (
    <Fading shown={!!text} style={styles.said}>
      <View style={styles.saying} accessibilityLiveRegion="polite">
        {!!last && <Text style={styles.message}>{last}</Text>}
      </View>
    </Fading>
  );
}

const styles = themed(() => ({
  said: { position: 'absolute', left: 0, right: 0, top: 46, zIndex: 5, elevation: 5 },
  saying: { alignSelf: 'center', maxWidth: '100%', borderRadius: 22, paddingHorizontal: 18, paddingVertical: 12, backgroundColor: 'rgba(24,30,46,0.94)' },
  // No side padding of its own: the centre around it already has one, and two left a wide empty strip.
  page: { flexGrow: 1, gap: GRID_GAP },
  face: { flexGrow: 1, gap: GRID_GAP },
  // The pages side by side; those after the first lie over it, a screen further on.
  deck: { flexGrow: 1 },
  next: { position: 'absolute', left: 0, right: 0, top: 0 },
  upper: { gap: GRID_GAP },
  lower: { flexGrow: 1, gap: GRID_GAP },
  // On a screen that lies on its side. A page of shortcuts on its way goes out of sight at the edge of its half.
  halves: { flexDirection: 'row', gap: HALVES },
  half: { flex: 1, minWidth: 0, gap: GRID_GAP },
  // The names under the outer buttons are a little wider than those.
  side: { flex: 1, minWidth: 0, gap: GRID_GAP, overflow: 'hidden', marginHorizontal: -OVER, paddingHorizontal: OVER },
  wide: { width: '100%', maxWidth: 560, alignSelf: 'center', justifyContent: 'center' },
  // What stands in one column is never wider than a phone held upright.
  single: { width: '100%', maxWidth: COLUMN, alignSelf: 'center' },
  message: { color: '#FFFFFF', fontSize: 13, textAlign: 'center' },
  messageOnLight: { color: INK },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: GRID_GAP },
  box: { flex: 1, borderRadius: 42, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'center', justifyContent: 'center', rowGap: ROW_GAP },
  inBox: { alignItems: 'center' },
  cell: { width: '48%' },
  column: { flex: 1, gap: ROW_GAP, justifyContent: 'space-between' },
  pair: { flexDirection: 'row', gap: GRID_GAP },
  centred: { justifyContent: 'center' },
  // The pages, and the small signs for them down the right edge.
  frame: { flexGrow: 1, flexDirection: 'row', gap: 6 },
  front: { flex: 1 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  corner: { width: CORNER, height: CORNER, borderRadius: CORNER / 2, alignItems: 'center', justifyContent: 'center' },
  cluster: { flexDirection: 'row', flexWrap: 'wrap', alignContent: 'space-between', justifyContent: 'space-between' },
  middle: { alignContent: 'center', alignItems: 'center', justifyContent: 'space-evenly' },
  // Alone in the second row: in its middle.
  third: { marginHorizontal: 'auto' },
  dot: { borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' },
  dotOn: { backgroundColor: '#2F95FF' },
  links: { gap: GRID_GAP },
  squares: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP },
  across: { flexGrow: 1, flexBasis: '100%' },
  flat: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP },
  beside: { flex: 1, minWidth: 0, flexDirection: 'row' },
  bars: { flex: 1, flexDirection: 'row', gap: GRID_GAP },
  more: { alignSelf: 'center', minHeight: 46, justifyContent: 'center', paddingHorizontal: space.xl, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.14)' },
  moreText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  sheet: { gap: space.md, padding: space.sm, borderRadius: 28, backgroundColor: PAGE },
  others: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: space.sm, paddingVertical: space.sm },
  dark: { paddingHorizontal: space.sm, borderRadius: 30, backgroundColor: '#3A2A38' },
  slider: { height: 44, borderRadius: 22 },
  sliderRow: { marginTop: space.sm },
}));
