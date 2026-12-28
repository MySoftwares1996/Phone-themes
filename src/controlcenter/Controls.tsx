import Ionicons from '@expo/vector-icons/Ionicons';
import { themed } from '../pixel/md';
import { useCallback, useEffect, useState } from 'react';
import { AppState, PermissionsAndroid, Pressable, ScrollView, ToastAndroid, useWindowDimensions, View } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { Card, FILL, Heading, INK, PAGE, Row } from '../components/help/ui';
import { openApp } from '../components/InstalledAppIcon';
import { Slider } from '../components/Slider';
import { ease } from '../design/ease';
import { Text } from '../design/systemFont';
import { space } from '../design/tokens';
import { useInstalledApps } from '../hooks/useInstalledApps';
import { setKept } from '../settings/kept';
import { noted } from '../support/errorLog';
import { glass, readGlass } from './glass';
import { HoldPopup, PopupLink, PopupSwitch } from './HoldPopup';
import { HoldStage, StageBar, TorchStage } from './HoldStage';
import { gigabytes, readCcSettings, TIMEOUTS, timeoutName } from './logic';
import { controlCenter, readSaved, writeSaved, type PhoneState } from './native';
import { MusicCard } from './MusicCard';
import { Button, local, Note, Pills } from './parts';
import { faceAt, faces, LinkTile, MusicPage, Rail, type Face } from './CcFaces';
import { Soft } from './Soft';
import { useStepBack } from './useStepBack';
import { LIT, Picture, PillTile, RoundTile, type TileLook } from './TileViews';
import { CONTROLS, DEFAULT_TILES, PAY_SCANNERS } from './tiles';
import { TileEditor } from './Tiles';
import { ToolSheet, type Sheet } from './ToolSheet';

type Cc = NonNullable<typeof controlCenter>;
type Ask = 'write' | 'dnd' | 'service';

const RINGER = ['Ring', 'Vibrate', 'Silent'];
const VOLUME_NAMES = { media: 'Media', ring: 'Ring', notification: 'Notifications', alarm: 'Alarm' };
const NETWORK = { none: 'No network', wifi: 'Wi-Fi', mobile: 'Mobile data', other: 'Connected' };
const SIGNAL = ['very weak', 'weak', 'fair', 'good', 'strong'];
const TEXT_SIZES = [0.85, 1, 1.15, 1.3] as const;
const TEXT_SIZE_NAMES: Record<number, string> = { 0.85: 'Small', 1: 'Normal', 1.15: 'Large', 1.3: 'Largest' };
const NEEDS_WRITE = ['rotation', 'autoBrightness', 'touchSounds', 'touchVibration', 'dialTones'];
/** Held, these open a pop-up here; every other tile opens its page in the phone's settings. */
const HAS_POPUP = ['torch', 'wifi', 'bluetooth', 'mobileData'] as const;
type Held = 'brightness' | 'volume' | (typeof HAS_POPUP)[number];
const HELD_TITLES: Record<Held, string> = { brightness: 'Brightness', volume: 'Sound', torch: 'Torch', wifi: 'Wi-Fi', bluetooth: 'Bluetooth', mobileData: 'Mobile data' };
const NEEDS_SERVICE = ['lockNow', 'screenshot', 'powerMenu'];
const ASK: Record<Ask, string> = {
  write: 'For brightness, rotation, screen timeout, text size and touch sounds, Android needs you to allow “Modify system settings” for Phone Themes.',
  dnd: 'For Do not disturb and silent, Android needs you to allow “Do Not Disturb access” for Phone Themes.',
  service: 'For this, turn on “Phone Themes swipe and lock screen” under Accessibility.',
};

/** Shortcuts per page: four columns of four rows, as it fits the screen above the home bar. The rest go on further pages. */
const PER_PAGE = 16;
/** Everyday shortcuts, put after one's own chosen ones once (the owner asked); taken off again with + like any other. */
const MORE_SHORTCUTS = ['ringer', 'camera', 'calculator', 'alarms', 'screenshot', 'lockNow', 'location', 'dnd'];
/** Those on the small icon pages as they were shown to the owner. */
const PAGE_SHORTCUTS = ['calendar', 'timer', 'cast', 'darkMode', 'note', 'clipboard', 'makeQr', 'nfc', 'emergency', 'dataUsage', 'wallpaper', 'storage'];
export function withMoreShortcuts() {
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
  switch (id) {
    case 'torch':
      return state.hasTorch ? switched(state.torch) : missing;
    case 'ringer':
      return { ...base, name: RINGER[state.ringer], icon: state.ringer === 0 ? 'notifications' : state.ringer === 1 ? 'phone-portrait' : 'notifications-off', on: state.ringer !== 0, state: 'Tap to change' };
    case 'dnd':
      return switched(state.dnd);
    case 'rotation':
      return switched(state.rotation);
    case 'autoBrightness':
      return switched(state.autoBrightness);
    case 'touchSounds':
      return switched(!!state.touchSounds);
    case 'touchVibration':
      return switched(!!state.touchVibration);
    case 'dialTones':
      return switched(!!state.dialTones);
    case 'bluetooth':
      return { ...base, on: state.bluetooth === true, state: state.bluetooth === null ? 'Not on this phone' : state.bluetooth ? 'On' : 'Off' };
    case 'wifi':
      return { ...base, on: state.wifi === true, state: onOff(state.wifi) };
    case 'nfc':
      return state.nfc === null ? missing : { ...base, on: state.nfc, state: onOff(state.nfc) };
    case 'mobileData':
      return { ...base, on: state.mobileData === true, state: onOff(state.mobileData) };
    case 'airplane':
      return { ...base, on: state.airplane, state: onOff(state.airplane) };
    case 'location':
      return { ...base, on: state.location === true, state: onOff(state.location) };
    case 'batterySaver':
      return { ...base, on: state.batterySaver, state: onOff(state.batterySaver) };
    case 'darkMode':
      return { ...base, on: state.darkMode === true, state: onOff(state.darkMode) };
    case 'hotspot':
    case 'nightLight':
      return { ...base, on: false, state: 'Tap to switch' };
    case 'vpn':
      return { ...base, on: !!state.vpn, state: `${state.vpn ? 'On' : 'Off'} ›` };
    case 'bankMode':
      // Lit while the Accessibility switch is off, which is what banking apps ask for.
      return { ...base, on: !state.service, state: state.service ? 'Tap for bank apps' : 'On · tap to end' };
    case 'record':
      return state.canRecord === false ? { ...missing, state: 'Needs Android 10' } : { ...base, on: !!state.recording, state: state.recording ? 'Recording · tap to stop' : 'Press' };
  }
  if (NEEDS_SERVICE.includes(id)) return { ...base, on: false, state: state.service ? 'Press' : 'Needs Accessibility' };
  return { ...base, on: false, state: control.kind === 'page' ? 'Settings ›' : 'Open' };
}

/** The phone's state, read again every second while the page is open and the app is in front. */
function usePhoneState(cc: Cc) {
  const [state, setState] = useState<PhoneState>(() => cc.getState());
  // The same readings keep the same object, so that the page is not drawn again every second.
  const read = useCallback(() => {
    const next = cc.getState();
    setState((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
  }, [cc]);
  useEffect(() => {
    const timer = setInterval(() => AppState.currentState !== 'background' && read(), 1000);
    return () => clearInterval(timer);
  }, [read]);
  return [state, read] as const;
}

export function Controls({ cc, onClose }: {
  cc: Cc;
  /** Closes the panel, so that a screenshot is of the screen behind it. */
  onClose?: () => void;
}) {
  const [state, read] = usePhoneState(cc);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState(false);
  // The shortcuts as they were when editing began, for Cancel.
  const [tilesBefore, setTilesBefore] = useState<string[]>([]);
  const [more, setMore] = useState(false);
  const [held, setHeld] = useState<Held | null>(null);
  const [strength, setStrength] = useState(0);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  // The width the page has: with a large display size there are fewer points across, and everything shrinks to fit.
  const window = useWindowDimensions();
  const [laid, setLaid] = useState(0);
  // Which of the three pages is on show.
  const [face, setFace] = useState<Face>('main');
  // Which page of shortcuts is on show, when there are more than fit on one.
  const [restPage, setRestPage] = useState(0);
  const turn = (to: Face) => {
    ease();
    setFace(to);
  };
  // Back goes a step, the nearest first: a tool's sheet, then the editor or the further settings.
  const back = useCallback(() => {
    if (sheet) return setSheet(null);
    setEditing(false);
    setMore(false);
    setFace('main');
  }, [sheet]);
  useStepBack(editing || more || !!sheet || face !== 'main', back);
  // A swipe up or down on the panel turns the page; not while something else is on show.
  const paged = !editing && !more && !sheet && !held;
  useEffect(() => {
    if (!paged) return;
    faces.turn = (way) => {
      const to = faceAt(face, way);
      if (to === face) return false;
      turn(to);
      return true;
    };
    return () => {
      faces.turn = null;
    };
  });
  const [settings, setSettings] = useState(withMoreShortcuts);
  const [device] = useState(() => cc.getDevice?.());
  const [paired, setPaired] = useState<string[] | null>(() => cc.getBluetoothDevices?.() ?? null);
  const { apps } = useInstalledApps();
  const appName = (pkg: string) => apps.find((a) => a.packageName === pkg)?.label ?? 'App';
  const [strengthOfGlass, setGlass] = useState(() => readGlass(readSaved('glass')));
  const save = (tiles: string[]) => setSettings(saveTiles(tiles));

  const set = useCallback(
    (name: string, value: number) => {
      const result = cc.set(name, value);
      setAsk(result === 'needs_write' ? 'write' : result === 'needs_dnd' ? 'dnd' : null);
      setMessage(
        result === 'failed' ? 'The phone did not allow that change.'
        : result === 'dnd_elsewhere' ? 'Do not disturb was switched on somewhere else. Switch it off there, or in the phone’s settings.'
        : '',
      );
      read();
      return result;
    },
    [cc, read],
  );
  /** While a slider is dragged: only the change itself. The phone is read once the finger lifts. */
  const drag = (name: string, value: number) => {
    const result = cc.set(name, value);
    if (result === 'needs_write') setAsk('write');
    else if (result === 'needs_dnd') setAsk('dnd');
    // What has to be allowed is said on the page, under the pop-up.
    if (result === 'needs_write' || result === 'needs_dnd') setHeld(null);
  };
  const open = (page: string) => {
    if (!cc.openPage(page)) setMessage('This phone has no such settings page.');
  };
  const act = (name: string, value = 0, after?: () => void) => {
    const result = cc.action(name, value);
    setAsk(result === 'needs_service' ? 'service' : null);
    setMessage(result === 'failed' ? 'The phone could not do that.' : result === 'unsupported' ? 'This phone cannot do that.' : '');
    if (result === 'ok') after?.();
    read();
    return result;
  };

  /** For what Android lets no app switch: its quick settings are opened and the switch pressed there. */
  const quick = (id: string) => {
    const result = cc.quickTap?.(id);
    // An older app that has no button for this one opens its settings page instead.
    if (result === undefined || result === 'unsupported') return open(CONTROLS.find((c) => c.id === id)?.page ?? id);
    setAsk(result === 'needs_service' ? 'service' : null);
    if (result === 'failed') setMessage('The phone could not do that.');
  };

  const bluetooth = () => {
    // Off: pressed in quick settings, as Android gives apps no other way. On: Android's own small "Allow" box.
    if (state.bluetooth) return quick('bluetooth');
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
    if (id.startsWith('app:')) return openApp(id.slice(4), { onOpened: onClose });
    switch (id) {
      case 'torch':
        return state.hasTorch ? set('torch', state.torch ? 0 : 1) : setMessage('This phone has no torch.');
      case 'ringer': {
        const next = (state.ringer + 1) % 3;
        // Silent is left out until it is allowed, so that the button never stops on vibrate.
        return set('ringer', next === 2 && !state.canDnd ? 0 : next);
      }
      case 'dnd':
      case 'rotation':
      case 'autoBrightness':
      case 'touchSounds':
      case 'touchVibration':
      case 'dialTones':
        return set(id, state[id] ? 0 : 1);
      case 'bluetooth':
        return bluetooth();
      // Android's own small pop-up over this screen, with the switch in it: no quick settings, no settings page.
      case 'wifi':
      case 'mobileData':
      case 'nfc':
        return open(id);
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
        // The phone's own recorder, where its switch can be pressed; else this app's, which Android asks about first.
        {
          const result = cc.quickTap?.('record');
          if (result === 'ok') return setAsk(null);
          return void act('recordStart');
        }
      case 'screenshot':
        return void act('screenshot', 0, onClose);
      case 'bankMode': {
        // A plain on and off button.
        if (!state.service) {
          // Android lets no app switch this on by itself: its own page is opened, one tap from done.
          LauncherKit?.openLockServiceSettings();
          ToastAndroid.show('Turn on “Phone Themes swipe and lock screen” to end Bank mode.', ToastAndroid.LONG);
          return onClose?.();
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
        if (LauncherKit?.openShortcut?.(pay.app, 'scan')) return onClose?.();
        // No "Scan" shortcut to be had: the app itself, where Scan is on the first screen.
        return openApp(pay.app, { onOpened: onClose });
      }
      case 'timer':
        return void act('timer', 5, () => setMessage('A 5 minute timer has started in the clock app.'));
      case 'scanQr':
        return void cc.scanCodeAsync().then((text) => text && setSheet({ kind: 'scanned', text }), (e) => {
          noted('controls')(e);
          // Google's scanner won't run here: the phone's own camera reads codes too.
          if (act('camera') === 'ok') setMessage('Point the camera at the code.');
        });
      case 'makeQr':
      case 'clipboard':
      case 'note':
        return setSheet({ kind: id });
    }
    const control = CONTROLS.find((c) => c.id === id);
    if (control?.kind === 'page' || control?.kind === 'panel') return open(control.page ?? id);
    act(id);
  };
  /** Touch and hold: a pop-up with more for that control, or else the phone's own page for it. */
  const hold = (id: string) => {
    const popup = HAS_POPUP.find((h) => h === id);
    if (popup) return setHeld(popup);
    const page = CONTROLS.find((c) => c.id === id)?.page;
    if (page) open(page);
  };

  const pane = glass(strengthOfGlass);
  const tile = (id: string, style?: typeof pane, badge?: string) => <PillTile tile={look(id, state, appName)} look={style} badge={badge} onPress={() => press(id)} onLongPress={() => hold(id)} />;
  const round = (id: string, size?: number, colored?: boolean) => (
    <RoundTile key={id} tile={look(id, state, appName)} look={pane} size={size} colored={colored} onPress={() => press(id)} onLongPress={() => hold(id)} />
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

  // Shown at the top, and again under More, where the top is out of sight.
  const notices = (onDark: boolean) => (
    <>
      {ask && (
        <Card>
          <View style={local.block}>
            <Text style={local.text}>{ASK[ask]}</Text>
            <View style={local.actions}>
              <Button
                title="Open the setting"
                onPress={() => {
                  if (ask === 'service') LauncherKit?.openLockServiceSettings();
                  else cc.openAccess(ask);
                  setAsk(null);
                }}
              />
              <Button title="Not now" quiet onPress={() => setAsk(null)} />
            </View>
          </View>
        </Card>
      )}
      {message ? <Text style={[styles.message, !onDark && styles.messageOnLight]}>{message}</Text> : null}
    </>
  );

  if (editing) {
    return (
      <View style={styles.sheet}>
        {/* Above the long list: pressed from under it, the further settings opened scrolled to their end. */}
        <Button title="More settings" quiet onPress={() => { setEditing(false); setMore(true); }} />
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
          onCancel={() => {
            save(tilesBefore);
            setEditing(false);
          }}
          onDone={() => setEditing(false)}
        />
      </View>
    );
  }
  if (sheet) {
    return (
      <View style={styles.sheet}>
        <ToolSheet sheet={sheet} cc={cc} onClose={() => setSheet(null)} />
      </View>
    );
  }

  const volume = (v: PhoneState['volumes'][number]) => (
    <View key={v.name} style={styles.sliderRow}>
      <Slider
        accessibilityLabel={`${VOLUME_NAMES[v.name]} volume`}
        value={v.max > v.min ? (v.level - v.min) / (v.max - v.min) : 0}
        onChange={(p) => {
          const level = Math.round(v.min + p * (v.max - v.min));
          if (level !== v.level) drag(v.name, level);
        }}
        onEnd={read}
        icon={() => <Ionicons name={v.name === 'alarm' ? 'alarm' : v.name === 'ring' ? 'call' : 'notifications'} size={20} color={INK} />}
        trackColor={FILL}
        fillColor="#A8D1FF"
        style={styles.slider}
      />
    </View>
  );
  const media = state.volumes.find((v) => v.name === 'media');
  const volumeOf = (v: NonNullable<typeof media>) => (v.max > v.min ? (v.level - v.min) / (v.max - v.min) : 0);
  const setMedia = (p: number) => {
    if (!media) return;
    const level = Math.round(media.min + p * (media.max - media.min));
    if (level !== media.level) drag('media', level);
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
          onEnd={read}
          buttons={[
            stageButton('darkMode', leaving('darkMode')),
            { ...stageButton('nightLight', leaving('nightLight')), icon: 'moon' },
            stageButton('autoBrightness', () => change('autoBrightness', state.autoBrightness ? 0 : 1)),
          ]}
        />
      </HoldStage>
    ) : held === 'volume' && media ? (
      <HoldStage onClose={() => setHeld(null)}>
        <StageBar
          label="Media level"
          icon="volume-high"
          value={volumeOf(media)}
          onChange={setMedia}
          onEnd={read}
          buttons={[
            stageButton('ringer', () => press('ringer')),
            stageButton('dnd', () => change('dnd', state.dnd ? 0 : 1)),
            { ...stageButton('output', leaving('output'), 'Output'), state: 'Speaker or headset' },
          ]}
        />
      </HoldStage>
    ) : held === 'torch' ? (
      <HoldStage onClose={() => setHeld(null)}>
        {state.hasTorch ? <TorchStage at={torchAt} steps={strengthNames} onChange={setTorch} /> : <Text style={styles.message}>This phone has no torch.</Text>}
      </HoldStage>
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
        <PopupLink
          title={`Open ${HELD_TITLES[held]} settings`}
          onPress={() => {
            setHeld(null);
            open(CONTROLS.find((c) => c.id === held)?.page ?? held);
          }}
        />
      </HoldPopup>
    ) : null;

  const others = CONTROLS.filter((c) => !settings.tiles.includes(c.id));
  // As on an iPhone: the connections in one box, rotation, Do not disturb and the ringer beside the bars, and all
  // the rest round, in pages underneath. What was removed with + is left out.
  const has = (id: string) => settings.tiles.includes(id);
  const connections = ['airplane', 'hotspot', 'wifi'].filter(has);
  const small = ['mobileData', 'bluetooth', 'vpn', 'location'].filter((id) => has(id) || id === 'vpn' || id === 'location');
  const beside = ['rotation', 'dnd'].filter(has);
  // A button for something this phone says it does not have (NFC) is left off rather than shown faded.
  const rest = settings.tiles.filter((id) => id !== 'ringer' && !connections.includes(id) && !small.includes(id) && !beside.includes(id) && !(id === 'nfc' && state.nfc === null));
  const wide = laid || window.width - 60;
  const half = (wide - 14) / 2;
  // The height of the two boxes and the two bars, and the size of a button in each place.
  const tall = Math.round(Math.min(158, Math.max(128, half)));
  const sizes = {
    box: Math.min(62, Math.floor(half / 2) - 12),
    pair: Math.min(70, Math.floor(half / 2) - 10),
    grid: Math.min(70, Math.floor(wide / 4) - 8),
    bar: Math.min(70, Math.floor(half / 2) - 10),
  };
  const bars = [styles.bar, { width: sizes.bar, height: tall, borderRadius: sizes.bar / 2 }, pane];
  const restPages = Array.from({ length: Math.max(1, Math.ceil(rest.length / PER_PAGE)) }, (_, i) => rest.slice(i * PER_PAGE, (i + 1) * PER_PAGE));
  const onRestPage = Math.min(restPage, restPages.length - 1);

  // Further settings are a view of their own: under the tiles they opened out of sight.
  if (more) {
    return (
      <View style={[styles.page, styles.sheet]}>
        <Soft accessibilityRole="button" onPress={() => setMore(false)} style={styles.more}>
          <Text style={styles.moreText}>Close more settings</Text>
        </Soft>
          {notices(false)}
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
      </View>
    );
  }

  const link = (id: string, big?: boolean) => (
    <LinkTile key={id} tile={look(id, state, appName)} look={pane} big={big} onPress={() => press(id)} onLongPress={() => hold(id)} />
  );
  const corner = (label: string, icon: 'add' | 'power', onPress: () => void) => (
    <Soft accessibilityRole="button" accessibilityLabel={label} hitSlop={10} onPress={onPress} style={[styles.corner, pane]}>
      <Ionicons name={icon} size={20} color="#FFFFFF" />
    </Soft>
  );
  return (
    <View style={styles.frame}>
      {/* Press and hold any empty space to edit, as well as the + at the top. */}
      <Pressable testID="controls-page" accessible={false} collapsable={false} onLongPress={beginEditing} onLayout={(e) => setLaid(e.nativeEvent.layout.width)} style={[styles.page, styles.front]}>
        <View style={styles.top}>
          {corner('Edit controls', 'add', beginEditing)}
          {corner('Power menu', 'power', () => press('powerMenu'))}
        </View>
        {notices(true)}
        {face === 'main' && (
          <>
            <View style={styles.row}>
              <View style={[styles.box, { height: tall }, pane]}>
                {connections.map((id) => round(id, sizes.box, true))}
                <Soft accessibilityRole="button" accessibilityLabel="More connections" onPress={() => turn('links')} onLongPress={() => turn('links')} style={[styles.cluster, { width: sizes.box, height: sizes.box }]}>
                  {small.map((id) => {
                    const t = look(id, state, appName);
                    return (
                      <View key={id} style={[styles.dot, { width: sizes.box / 2 - 5, height: sizes.box / 2 - 5 }, t.on && styles.dotOn]}>
                        <Picture tile={t} size={Math.round(sizes.box / 5)} color="#FFFFFF" />
                      </View>
                    );
                  })}
                </Soft>
              </View>
              <MusicCard look={pane} height={tall} onOpen={() => turn('music')} />
            </View>
            <View style={styles.row}>
              <View style={styles.column}>
                <View style={styles.pair}>
                  {beside.filter((id) => id === 'rotation').map((id) => round(id, sizes.pair))}
                  {/* The bell is always there, as on an iPhone. */}
                  {round('ringer', sizes.pair)}
                </View>
                {beside.includes('dnd') && <View style={styles.ring}>{tile('dnd', pane, '#5E5CE6')}</View>}
              </View>
              <View style={styles.bars}>
                <Slider
                  accessibilityLabel="Brightness"
                  orientation="vertical"
                  value={state.brightness}
                  onChange={(v) => drag('brightness', v)}
                  onEnd={read}
                  onLongPress={() => setHeld('brightness')}
                  icon={() => <Ionicons name="sunny" size={28} color="#E6A400" />}
                  trackColor={pane.backgroundColor}
                  fillColor={LIT}
                  style={bars}
                />
                {media && (
                  <Slider
                    accessibilityLabel="Media volume"
                    orientation="vertical"
                    value={volumeOf(media)}
                    onChange={setMedia}
                    onEnd={read}
                    onLongPress={() => setHeld('volume')}
                    icon={() => <Ionicons name={media.level > media.min ? 'volume-high' : 'volume-mute'} size={28} color="#0A84FF" />}
                    trackColor={pane.backgroundColor}
                    fillColor={LIT}
                    style={bars}
                  />
                )}
              </View>
            </View>
            {/* Swipe sideways for the next page of shortcuts; the dots show which page is on show. With one page there is
                nothing to swipe to, and Android's list would still keep the finger from the panel, which goes to the other
                centre. So would its empty part below the shortcuts: it is only as tall as they are. */}
            <View style={styles.rest}>
              <ScrollView
                horizontal
                pagingEnabled
                nestedScrollEnabled
                scrollEnabled={restPages.length > 1}
                showsHorizontalScrollIndicator={false}
                style={[styles.shortcuts, { width: wide }]}
                // Back from another page of the panel: where it was left, as the dots say.
                contentOffset={{ x: onRestPage * wide, y: 0 }}
                onMomentumScrollEnd={(e) => setRestPage(Math.round(e.nativeEvent.contentOffset.x / wide))}
                accessibilityLabel={`Shortcuts, page ${onRestPage + 1} of ${restPages.length}`}
              >
                {restPages.map((page, p) => (
                  <View key={p} style={[styles.grid, { width: wide }]}>
                    {page.map((id) => (
                      <View key={id} style={styles.spot}>{round(id, sizes.grid)}</View>
                    ))}
                  </View>
                ))}
              </ScrollView>
            </View>
            {restPages.length > 1 && (
              <View style={styles.pageDots}>
                {restPages.map((_, p) => (
                  <View key={p} style={[styles.pageDot, p === onRestPage && styles.pageDotOn]} />
                ))}
              </View>
            )}
          </>
        )}
        {face === 'music' && (
          <MusicPage look={pane} level={media ? volumeOf(media) : null} onLevel={setMedia} onLevelEnd={read} onOutput={() => press('output')} />
        )}
        {face === 'links' && (
          <View style={styles.links}>
            {link('airplane')}
            <View style={styles.squares}>{['wifi', 'hotspot', 'mobileData', 'bluetooth'].map((id) => link(id, true))}</View>
            {link('location')}
            {link('vpn')}
            {state.nfc !== null && link('nfc')}
          </View>
        )}
        {popup}
      </Pressable>
      <Rail face={face} onChange={turn} />
    </View>
  );
}

const styles = themed(() => ({
  // No side padding of its own: the centre around it already has one, and two left a wide empty strip.
  page: { flexGrow: 1, gap: 14 },
  message: { color: '#FFFFFF', fontSize: 13, textAlign: 'center' },
  messageOnLight: { color: INK },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 14 },
  box: { flex: 1, height: 158, borderRadius: 34, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'center', justifyContent: 'space-evenly', rowGap: 8 },
  cell: { width: '48%' },
  column: { flex: 1, gap: 14, justifyContent: 'space-between' },
  pair: { flexDirection: 'row', justifyContent: 'space-evenly' },
  ring: { height: 72, justifyContent: 'center' },
  // The pages, and the small signs for them down the right edge.
  frame: { flexGrow: 1, flexDirection: 'row', gap: 6 },
  front: { flex: 1 },
  top: { flexDirection: 'row', justifyContent: 'space-between' },
  corner: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  cluster: { flexDirection: 'row', flexWrap: 'wrap', alignContent: 'space-between', justifyContent: 'space-between', padding: 3 },
  dot: { borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' },
  dotOn: { backgroundColor: '#2F95FF' },
  rest: { flexGrow: 1 },
  shortcuts: { flexGrow: 0 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 16 },
  pageDots: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 4 },
  pageDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.35)' },
  pageDotOn: { backgroundColor: '#FFFFFF' },
  spot: { width: '25%', alignItems: 'center' },
  links: { gap: 14 },
  squares: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14 },
  bars: { flex: 1, flexDirection: 'row', justifyContent: 'space-evenly' },
  bar: { width: 70, height: 158, borderRadius: 35 },
  more: { alignSelf: 'center', minHeight: 40, justifyContent: 'center', paddingHorizontal: space.xl, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.14)' },
  moreText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  sheet: { gap: space.md, padding: space.sm, borderRadius: 28, backgroundColor: PAGE },
  others: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: space.sm, paddingVertical: space.sm },
  dark: { paddingHorizontal: space.sm, borderRadius: 24, backgroundColor: '#13293C' },
  slider: { height: 44, borderRadius: 22 },
  sliderRow: { marginTop: space.sm },
}));
