import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useState } from 'react';
import { AppState, PermissionsAndroid, StyleSheet, View } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { Card, FILL, Heading, INK, Row } from '../components/help/ui';
import { openApp } from '../components/InstalledAppIcon';
import { Slider } from '../components/Slider';
import { Text, TextInput } from '../design/systemFont';
import { space } from '../design/tokens';
import { useInstalledApps } from '../hooks/useInstalledApps';
import { noted } from '../support/errorLog';
import { gigabytes, readCcSettings, TIMEOUTS, timeoutName } from './logic';
import { controlCenter, readSaved, writeSaved, type PhoneState } from './native';
import { Button, local, Note, Pills } from './parts';
import { LargeTile, SmallTile, type TileLook } from './TileViews';
import { CONTROLS, searchControls } from './tiles';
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
const NEEDS_SERVICE = ['lockNow', 'screenshot', 'powerMenu'];
const ASK: Record<Ask, string> = {
  write: 'For brightness, rotation, screen timeout, text size and touch sounds, Android needs you to allow “Modify system settings” for Phone Themes.',
  dnd: 'For Do not disturb and silent, Android needs you to allow “Do Not Disturb access” for Phone Themes.',
  service: 'For screenshot, lock and the power menu, turn on “Phone Themes swipe and lock screen” under Accessibility.',
};

/** How one control stands right now, read from the phone: never a guess. */
export function look(id: string, state: PhoneState, appName: (pkg: string) => string): TileLook {
  const control = CONTROLS.find((c) => c.id === id);
  if (!control) {
    const name = appName(id.slice(4));
    return { id, name, label: name, icon: null, color: '#0A6FE8', state: 'Open', on: false };
  }
  const base = { id, name: control.name, label: control.short ?? control.name, icon: control.icon, color: control.color };
  const onOff = (v: boolean | null | undefined, after = '') => (v === null || v === undefined ? `Android ${after ? 'panel' : 'settings'} ›` : `${v ? 'On' : 'Off'}${after}`);
  const switched = (on: boolean) => ({ ...base, on, state: NEEDS_WRITE.includes(id) && !state.canWrite ? 'Needs permission' : on ? 'On' : 'Off' });
  const missing = { ...base, on: false, dim: true, state: 'Not on this phone' };
  switch (id) {
    case 'torch':
      return state.hasTorch ? switched(state.torch) : missing;
    case 'ringer':
      return { ...base, name: RINGER[state.ringer], label: RINGER[state.ringer], icon: state.ringer === 0 ? 'notifications' : state.ringer === 1 ? 'phone-portrait' : 'notifications-off', on: state.ringer !== 0, state: 'Tap to change' };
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
      return { ...base, on: state.wifi === true, state: onOff(state.wifi, ' · panel ›') };
    case 'nfc':
      return state.nfc === null ? missing : { ...base, on: state.nfc, state: onOff(state.nfc, ' · panel ›') };
    case 'mobileData':
      return { ...base, on: state.network === 'mobile', state: 'Android panel ›' };
    case 'airplane':
      return { ...base, on: state.airplane, state: `${state.airplane ? 'On' : 'Off'} ›` };
    case 'location':
      return { ...base, on: state.location === true, state: state.location === null ? 'Settings ›' : `${state.location ? 'On' : 'Off'} ›` };
    case 'batterySaver':
      return { ...base, on: state.batterySaver, state: `${state.batterySaver ? 'On' : 'Off'} ›` };
    case 'vpn':
      return { ...base, on: !!state.vpn, state: `${state.vpn ? 'On' : 'Off'} ›` };
    case 'record':
      return state.canRecord === false ? { ...missing, state: 'Needs Android 10' } : { ...base, on: !!state.recording, state: state.recording ? 'Recording · tap to stop' : 'Press' };
  }
  if (NEEDS_SERVICE.includes(id)) return { ...base, on: false, state: state.service ? 'Press' : 'Needs Accessibility' };
  return { ...base, on: false, state: control.kind === 'page' ? 'Settings ›' : 'Open' };
}

/** The phone's state, read again every second while the page is open and the app is in front. */
function usePhoneState(cc: Cc) {
  const [state, setState] = useState<PhoneState>(() => cc.getState());
  const read = useCallback(() => setState(cc.getState()), [cc]);
  useEffect(() => {
    const timer = setInterval(() => AppState.currentState !== 'background' && read(), 1000);
    return () => clearInterval(timer);
  }, [read]);
  return [state, read] as const;
}

export function Controls({ cc, searching = false, onSearched, onClose }: {
  cc: Cc;
  searching?: boolean;
  onSearched?: () => void;
  /** Closes the panel, so that a screenshot is of the screen behind it. */
  onClose?: () => void;
}) {
  const [state, read] = usePhoneState(cc);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState(false);
  const [more, setMore] = useState(false);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [query, setQuery] = useState('');
  const [settings, setSettings] = useState(() => readCcSettings(readSaved('settings')));
  const [device] = useState(() => cc.getDevice?.());
  const [paired, setPaired] = useState<string[] | null>(() => cc.getBluetoothDevices?.() ?? null);
  const { apps } = useInstalledApps();
  const appName = (pkg: string) => apps.find((a) => a.packageName === pkg)?.label ?? 'App';

  const save = (patch: { large: string[]; small: string[] }) => {
    // Read again first: the Notifications tab changes the same settings.
    const next = { ...readCcSettings(readSaved('settings')), ...patch };
    writeSaved('settings', next);
    setSettings(next);
  };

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
    },
    [cc, read],
  );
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

  const bluetooth = () => {
    if (state.bluetooth) return open('bluetooth');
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
      case 'record':
        return void act(state.recording ? 'recordStop' : 'recordStart');
      case 'screenshot':
        return void act('screenshot', 0, onClose);
      case 'timer':
        return void act('timer', 5, () => setMessage('A 5 minute timer has started in the clock app.'));
      case 'scanQr':
        return void cc.scanCodeAsync().then((text) => text && setSheet({ kind: 'scanned', text }), (e) => {
          noted('controls')(e);
          setMessage('The scanner is not available on this phone.');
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
  /** Touch and hold: the phone's own page for that control. */
  const hold = (id: string) => {
    const page = CONTROLS.find((c) => c.id === id)?.page;
    if (page) open(page);
  };

  const tile = (id: string, size: 'large' | 'small') => {
    const View_ = size === 'large' ? LargeTile : SmallTile;
    return <View_ key={id} tile={look(id, state, appName)} onPress={() => press(id)} onLongPress={() => hold(id)} />;
  };

  const notices = (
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
      {message ? <Note>{message}</Note> : null}
    </>
  );

  if (editing) {
    return <TileEditor large={settings.large} small={settings.small} onChange={save} onDone={() => setEditing(false)} />;
  }
  if (sheet) return <ToolSheet sheet={sheet} cc={cc} onClose={() => setSheet(null)} />;
  if (searching) {
    const found = searchControls(query);
    return (
      <>
        <TextInput accessibilityLabel="Search controls" placeholder="Search controls" value={query} onChangeText={setQuery} style={local.field} autoFocus />
        {notices}
        <View style={styles.larges}>{found.map((c) => tile(c.id, 'large'))}</View>
        {found.length === 0 && <Note>No control by that name.</Note>}
        <Button title="Done" quiet onPress={() => { setQuery(''); onSearched?.(); }} />
      </>
    );
  }

  const volume = (v: PhoneState['volumes'][number]) => (
    <View key={v.name} style={styles.sliderRow}>
      <Slider
        accessibilityLabel={`${VOLUME_NAMES[v.name]} volume`}
        value={v.max > v.min ? (v.level - v.min) / (v.max - v.min) : 0}
        onChange={(p) => {
          const level = Math.round(v.min + p * (v.max - v.min));
          if (level !== v.level) set(v.name, level);
        }}
        icon={() => <Ionicons name={v.name === 'media' ? 'volume-high' : v.name === 'alarm' ? 'alarm' : v.name === 'ring' ? 'call' : 'notifications'} size={20} color={INK} />}
        trackColor={FILL}
        fillColor="#A8D1FF"
        style={styles.slider}
      />
    </View>
  );
  const others = CONTROLS.filter((c) => !settings.large.includes(c.id) && !settings.small.includes(c.id));
  const stats: [string, string][] = [
    [state.battery === null ? '—' : `${state.battery}%`, state.charging ? 'Charging' : 'Battery'],
    ...(device ? [[gigabytes(device.ramFree), 'RAM free'] as [string, string]] : []),
    [gigabytes(state.storageFree), 'Storage free'],
  ];

  return (
    <>
      {notices}
      <View style={styles.larges}>{settings.large.map((id) => tile(id, 'large'))}</View>
      <Card>
        <View style={local.block}>
          <Slider
            accessibilityLabel="Brightness"
            value={state.brightness}
            onChange={(v) => set('brightness', v)}
            icon={() => <Ionicons name="sunny" size={20} color={INK} />}
            trackColor={FILL}
            fillColor="#FFD60A"
            style={styles.slider}
          />
          {state.volumes.filter((v) => v.name === 'media').map(volume)}
        </View>
      </Card>
      <Card>
        <View style={styles.smalls}>
          {settings.small.map((id) => tile(id, 'small'))}
          <SmallTile
            tile={{ id: 'more', name: more ? 'Less' : 'More', label: more ? 'Less' : 'More', icon: more ? 'chevron-up' : 'grid', color: '#0A6FE8', state: '', on: false }}
            onPress={() => setMore(!more)}
          />
        </View>
      </Card>

      {more && (
        <>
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
          <Card>
            <View style={styles.smalls}>{others.map((c) => tile(c.id, 'small'))}</View>
          </Card>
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
          <Note>Touch and hold a tile for its page in the phone’s settings.</Note>
        </>
      )}

      <Card>
        <View style={styles.stats}>
          {stats.map(([value, label]) => (
            <View key={label} style={styles.stat}>
              <Text style={styles.statValue} numberOfLines={1}>{value}</Text>
              <Text style={styles.statLabel}>{label}</Text>
            </View>
          ))}
        </View>
      </Card>
      <Button title="Edit tiles" quiet onPress={() => setEditing(true)} />
    </>
  );
}

const styles = StyleSheet.create({
  larges: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: space.sm },
  smalls: { flexDirection: 'row', flexWrap: 'wrap', paddingVertical: space.sm, marginHorizontal: -space.sm },
  slider: { height: 44, borderRadius: 22 },
  sliderRow: { marginTop: space.sm },
  stats: { flexDirection: 'row', paddingVertical: space.md },
  stat: { flex: 1, alignItems: 'center' },
  statValue: { color: INK, fontSize: 16, fontWeight: '800' },
  statLabel: { color: '#6B6B70', fontSize: 11 },
});
