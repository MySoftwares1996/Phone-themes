import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';

import { ACCENT, Card, FILL, Heading, INK, Row } from '../components/help/ui';
import { Slider } from '../components/Slider';
import { Toggle } from '../components/Toggle';
import { Text } from '../design/systemFont';
import { space } from '../design/tokens';
import { Device } from './Device';
import { BLOCK_NAMES, gigabytes, readCcSettings, TILE_NAMES, TIMEOUTS, timeoutName, type Block, type CcSettings, type PageTile, type TileId } from './logic';
import { controlCenter, readSaved, writeSaved, type PhoneState, type SetResult } from './native';
import { Button, local, Note, Pills } from './parts';
import { TileEditor } from './Tiles';

type Cc = NonNullable<typeof controlCenter>;
type Ask = 'write' | 'dnd';

const RINGER = ['Ring', 'Vibrate', 'Silent'];
const VOLUME_NAMES = { media: 'Media', ring: 'Ring', notification: 'Notifications', alarm: 'Alarm' };
const NETWORK = { none: 'No network', wifi: 'Wi-Fi', mobile: 'Mobile data', other: 'Connected' };
const PAGE_ICONS: Record<PageTile, ComponentProps<typeof Ionicons>['name']> = {
  wifi: 'wifi', bluetooth: 'bluetooth', mobileData: 'cellular', hotspot: 'radio', airplane: 'airplane', location: 'location',
  nfc: 'card', batterySaver: 'battery-half', darkMode: 'contrast', sound: 'volume-high', display: 'sunny', battery: 'battery-charging',
  storage: 'server', apps: 'apps', permissions: 'shield-checkmark', accessibility: 'accessibility', security: 'lock-closed',
  date: 'calendar', about: 'information-circle',
};
const onOff = (v: boolean | null) => (v === null ? undefined : v ? 'On' : 'Off');
const ASK: Record<Ask, string> = {
  write: 'To change brightness, rotation and screen timeout, Android needs you to allow “Modify system settings” for Phone Themes. It is used for those three only.',
  dnd: 'For Do not disturb and silent, Android needs you to allow “Do Not Disturb access” for Phone Themes.',
};

function Tile({ icon, label, on, onPress }: { icon: ComponentProps<typeof Ionicons>['name']; label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[styles.tile, on && styles.tileOn]}
    >
      <Ionicons name={icon} size={22} color={on ? '#FFFFFF' : INK} />
      <Text numberOfLines={2} style={[styles.tileText, on && styles.tileTextOn]}>
        {label}
      </Text>
    </Pressable>
  );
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

export function Controls({ cc }: { cc: Cc }) {
  const [state, read] = usePhoneState(cc);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [message, setMessage] = useState('');
  const [arranging, setArranging] = useState(false);
  const [editingTiles, setEditingTiles] = useState(false);
  const [settings, setSettings] = useState(() => readCcSettings(readSaved('settings')));
  const save = (patch: Partial<CcSettings>) => {
    // Read again first: the Notifications tab changes the same settings.
    const next = { ...readCcSettings(readSaved('settings')), ...patch };
    writeSaved('settings', next);
    setSettings(next);
  };

  const set = useCallback(
    (name: string, value: number) => {
      const result: SetResult = cc.set(name, value);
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

  const nextRinger = () => {
    const next = (state.ringer + 1) % 3;
    // Silent is left out until it is allowed, so that the button never stops on vibrate.
    set('ringer', next === 2 && !state.canDnd ? 0 : next);
  };

  const tile = (id: TileId) => {
    switch (id) {
      case 'torch':
        return state.hasTorch ? <Tile key={id} icon="flashlight" label="Torch" on={state.torch} onPress={() => set('torch', state.torch ? 0 : 1)} /> : null;
      case 'ringer':
        return <Tile key={id} icon={state.ringer === 0 ? 'notifications' : state.ringer === 1 ? 'phone-portrait' : 'notifications-off'} label={RINGER[state.ringer]} on={state.ringer !== 0} onPress={nextRinger} />;
      case 'dnd':
        return <Tile key={id} icon="moon" label="Do not disturb" on={state.dnd} onPress={() => set('dnd', state.dnd ? 0 : 1)} />;
      case 'rotation':
        return <Tile key={id} icon="sync" label="Auto rotate" on={state.rotation} onPress={() => set('rotation', state.rotation ? 0 : 1)} />;
      default:
        return <Tile key={id} icon={PAGE_ICONS[id]} label={`${TILE_NAMES[id]} ›`} on={false} onPress={() => open(id)} />;
    }
  };

  const blocks: Record<Block, ReactNode> = {
    battery: (
      <Card>
        <Row title="Battery" value={state.battery === null ? '—' : `${state.battery}%${state.charging ? ' charging' : ''}`} />
        {(state.health !== null || state.temperature !== null) && (
          <Row title="Battery health" value={[state.health, state.temperature === null ? null : `${state.temperature.toFixed(0)}°C`].filter(Boolean).join(', ')} />
        )}
        <Row title="Network" value={state.network === 'none' ? NETWORK.none : `${NETWORK[state.network]}${state.internet ? '' : ', no internet'}`} />
      </Card>
    ),
    switches: (
      <>
        <View style={local.grid}>{settings.tiles.map(tile)}</View>
        <Button title="Add or remove tiles" quiet onPress={() => setEditingTiles(true)} />
      </>
    ),
    brightness: (
      <>
        <Heading>Screen</Heading>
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
          </View>
          <Row title="Automatic brightness" right={<Toggle label="Automatic brightness" value={state.autoBrightness} onValueChange={(v) => set('autoBrightness', v ? 1 : 0)} />} />
          <View style={local.block}>
            <Text style={styles.label}>Screen off after</Text>
            <Pills options={TIMEOUTS} value={state.timeout as (typeof TIMEOUTS)[number]} onChange={(v) => set('timeout', v)} label={timeoutName} />
          </View>
        </Card>
      </>
    ),
    sound: (
      <>
        <Heading>Volume</Heading>
        <Card>
          {state.volumes.map((v) => (
            <View key={v.name} style={local.block}>
              <Text style={styles.label}>{VOLUME_NAMES[v.name]}</Text>
              <Slider
                accessibilityLabel={`${VOLUME_NAMES[v.name]} volume`}
                value={v.max > v.min ? (v.level - v.min) / (v.max - v.min) : 0}
                onChange={(p) => {
                  const level = Math.round(v.min + p * (v.max - v.min));
                  if (level !== v.level) set(v.name, level);
                }}
                icon={() => <Ionicons name="volume-medium" size={20} color={INK} />}
                trackColor={FILL}
                fillColor="#A8D1FF"
                style={styles.slider}
              />
            </View>
          ))}
        </Card>
      </>
    ),
    shortcuts: (
      <>
        <Heading>Phone settings</Heading>
        <Note>Android lets only you switch these. Each opens the phone’s own page.</Note>
        <Card>
          <Row title="Wi-Fi" value={onOff(state.wifi)} onPress={() => open('wifi')} chevron />
          <Row title="Bluetooth" value={onOff(state.bluetooth)} onPress={() => open('bluetooth')} chevron />
          <Row title="Mobile data" onPress={() => open('mobileData')} chevron />
          <Row title="Hotspot" onPress={() => open('hotspot')} chevron />
          <Row title="Aeroplane mode" value={onOff(state.airplane)} onPress={() => open('airplane')} chevron />
          <Row title="Location" value={onOff(state.location)} onPress={() => open('location')} chevron />
          {state.nfc !== null && <Row title="NFC" value={onOff(state.nfc)} onPress={() => open('nfc')} chevron />}
          <Row title="Battery saver" value={onOff(state.batterySaver)} onPress={() => open('batterySaver')} chevron />
          <Row title="Dark mode" onPress={() => open('darkMode')} chevron />
          <Row title="Sound" onPress={() => open('sound')} chevron />
          <Row title="About phone" onPress={() => open('about')} chevron />
        </Card>
      </>
    ),
    storage: (
      <Card>
        <Row title="Storage" value={`${gigabytes(state.storageFree)} free of ${gigabytes(state.storageTotal)}`} onPress={() => open('storage')} chevron />
      </Card>
    ),
  };

  if (editingTiles) {
    return <TileEditor tiles={settings.tiles} onChange={(tiles) => save({ tiles })} onDone={() => setEditingTiles(false)} />;
  }

  if (arranging) {
    const shown = readCcSettings(settings);
    return (
      <>
        <Card>
          {shown.order.map((b, i) => (
            <Row
              key={b}
              title={BLOCK_NAMES[b]}
              right={
                <View style={styles.arrange}>
                  {i > 0 && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Move ${BLOCK_NAMES[b]} up`}
                      hitSlop={8}
                      onPress={() => {
                        const order = [...shown.order];
                        [order[i - 1], order[i]] = [order[i], order[i - 1]];
                        save({ order });
                      }}
                    >
                      <Ionicons name="arrow-up" size={20} color={ACCENT} />
                    </Pressable>
                  )}
                  <Toggle
                    label={`Show ${BLOCK_NAMES[b]}`}
                    value={!shown.hidden.includes(b)}
                    onValueChange={(on) => save({ hidden: on ? shown.hidden.filter((h) => h !== b) : [...shown.hidden, b] })}
                  />
                </View>
              }
            />
          ))}
        </Card>
        <Button title="Done" onPress={() => setArranging(false)} />
      </>
    );
  }

  return (
    <>
      {ask && (
        <Card>
          <View style={local.block}>
            <Text style={styles.label}>{ASK[ask]}</Text>
            <View style={local.actions}>
              <Button title="Open the setting" onPress={() => { cc.openAccess(ask); setAsk(null); }} />
              <Button title="Not now" quiet onPress={() => setAsk(null)} />
            </View>
          </View>
        </Card>
      )}
      {message ? <Note>{message}</Note> : null}
      {settings.order.filter((b) => !settings.hidden.includes(b)).map((b) => <View key={b} style={styles.group}>{blocks[b]}</View>)}
      <Button title="Arrange" quiet onPress={() => setArranging(true)} />
      <Device cc={cc} />
    </>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.md },
  tile: { flexBasis: '48%', flexGrow: 1, minHeight: 76, borderRadius: 24, backgroundColor: '#FFFFFF', padding: space.md, gap: space.xs, justifyContent: 'center' },
  tileOn: { backgroundColor: ACCENT },
  tileText: { color: INK, fontSize: 14, fontWeight: '600' },
  tileTextOn: { color: '#FFFFFF' },
  slider: { height: 44, borderRadius: 22 },
  label: { color: INK, fontSize: 14 },
  arrange: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
