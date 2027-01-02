import { useMemo } from 'react';
import { View } from 'react-native';

import { LauncherKit } from '../../../modules/launcher-kit';
import { Text } from '../../design/systemFont';
import { useInstalledApps } from '../../hooks/useInstalledApps';
import { themed } from '../../pixel/md';
import { DIALER_ID, MESSAGES_ID } from '../../recents';
import { BAR_CHOICES, BATTERY_SIZES, PILL_KINDS, PLACES, ROOM_KINDS, showInPill, useBarLook, usePillApps, type BarLook, type PillKind, type RoomKind } from '../../settings/barLook';
import { setKept, useKept } from '../../settings/kept';
import { BEHIND_CHOICES, BEHIND_KEY, BEHIND_NAMES, behindOf } from '../WallpaperStrip';
import { SmallIcon } from './AppList';
import { Choice } from './choice';
import { Go } from './Go';
import { OneMoreStep, StatusBarSwitch, useService } from './service';
import { CARD, Card, Footer, Heading, Hero, INK, SwitchRow, TINTS, type IconName } from './ui';

const GROUND: Record<BarLook['ground'], string> = { screen: 'Like the screen', black: 'Always black' };
const PERCENT: Record<BarLook['percent'], string> = { off: 'Off', in: 'Inside', out: 'Outside' };
const APPS: Record<BarLook['apps'], string> = { capsule: 'Glass capsule', stacked: 'Stacked', count: 'Number only', off: 'Off' };
const SIZE: Record<BarLook['size'], string> = { small: 'Small', normal: 'Normal', large: 'Large' };
const PLACE: Record<number, string> = { [-4]: 'Highest', [-2]: 'Higher', 0: 'Normal', 2: 'Lower', 4: 'Lowest' };
const PILL: Record<BarLook['pill'], string> = { always: 'Always', busy: 'When in use', off: 'Off' };
const LENGTH: Record<BarLook['length'], string> = { short: 'Short', normal: 'Normal', long: 'Long' };
const EDGE: Record<BarLook['edge'], string> = { off: 'None', thin: 'Thin', strong: 'Strong' };
const TAP: Record<BarLook['tap'], string> = { card: 'The card', app: 'The app' };
const KINDS: Record<PillKind, { title: string; icon: IconName; tint: string }> = {
  music: { title: 'Music', icon: 'musical-notes', tint: TINTS.red },
  calls: { title: 'Phone calls', icon: 'call', tint: TINTS.green },
  timers: { title: 'Timers and recordings', icon: 'timer', tint: TINTS.orange },
  downloads: { title: 'Downloads', icon: 'arrow-down-circle', tint: TINTS.blue },
  directions: { title: 'Directions', icon: 'navigate', tint: TINTS.cyan },
  live: { title: 'Food, cabs and scores', icon: 'fast-food', tint: TINTS.yellow },
  battery: { title: 'Low battery', icon: 'battery-dead', tint: TINTS.red },
};

const ROOM: Record<RoomKind, { title: string; subtitle: string; icon: IconName; tint: string }> = {
  hot: { title: 'Phone is hot', subtitle: 'Until it has cooled down', icon: 'thermometer', tint: TINTS.red },
  offline: { title: 'No internet', subtitle: 'Wi-Fi is on, but nothing loads', icon: 'cloud-offline', tint: TINTS.orange },
  missed: { title: 'Missed calls', subtitle: 'Until you have seen them', icon: 'call', tint: TINTS.red },
  event: { title: 'Next event', subtitle: 'One hour before it', icon: 'calendar', tint: TINTS.red },
  buds: { title: 'Earbuds low', subtitle: 'Under 20%', icon: 'headset', tint: TINTS.orange },
  charge: { title: 'Charging time', subtitle: 'How long until it is full', icon: 'flash', tint: TINTS.green },
  alarm: { title: 'Next alarm', subtitle: '8 hours before it', icon: 'alarm', tint: TINTS.orange },
  rain: { title: 'Rain is coming', subtitle: 'In the next 4 hours', icon: 'rainy', tint: TINTS.cyan },
  storage: { title: 'Storage nearly full', subtitle: 'Under 2 GB free', icon: 'server', tint: TINTS.orange },
  data: { title: 'Data used today', subtitle: 'Only on mobile data', icon: 'swap-vertical', tint: TINTS.blue },
  steps: { title: 'Steps', subtitle: 'From 10,000 on', icon: 'footsteps', tint: TINTS.green },
  weather: { title: 'Weather', subtitle: 'Where Location is allowed', icon: 'partly-sunny', tint: TINTS.yellow },
};

/** The top of the home screen as each choice shows it. */
function GroundPicture({ of }: { of: BarLook['ground'] }) {
  return (
    <View style={styles.screen}>
      <View style={[styles.bar, of === 'black' && styles.black]}>
        <View style={styles.time} />
        <View style={styles.pill} />
        <View style={styles.cell} />
      </View>
    </View>
  );
}

/** The battery as each choice shows it. */
function BatteryPicture({ percent, size = 'normal' }: { percent: BarLook['percent']; size?: BarLook['battery'] }) {
  const k = BATTERY_SIZES[size];
  return (
    <View style={styles.battery}>
      {percent === 'out' && <Text style={styles.number}>80%</Text>}
      <View style={[styles.shape, { width: 34 * k, height: 18 * k, borderRadius: 6 * k }]}>
        <View style={styles.level} />
        {percent === 'in' && <Text style={[styles.number, styles.inside, { fontSize: 13 * k, lineHeight: 17 * k }]}>80</Text>}
      </View>
      <View style={[styles.nub, { width: 3 * k, height: 7 * k }]} />
    </View>
  );
}

const TILES = [TINTS.green, TINTS.blue, TINTS.red];

/** The apps with a notification as each choice shows them. */
function IconsPicture({ look }: { look: BarLook['apps'] }) {
  const stacked = look === 'stacked';
  return (
    <View style={styles.icons}>
      {look === 'count' && <View style={styles.count}><Text style={styles.many}>3</Text></View>}
      {(stacked || look === 'capsule') && (
        <View style={stacked ? styles.stack : styles.capsule}>
          {TILES.map((colour, i) => <View key={colour} style={[styles.tile, stacked && styles.behind, { backgroundColor: colour, zIndex: 3 - i, marginLeft: i === 0 ? 0 : stacked ? -9 : 3 }]} />)}
        </View>
      )}
    </View>
  );
}

/** Settings → iPhone status bar. The bar itself is at the top of the screen all the while and shows each choice. */
/** The wallpaper itself, or a colour, behind the clock and battery on the App drawer and the Settings pages. */
function BehindTheBar() {
  const behind = behindOf(useKept(BEHIND_KEY));
  return (
    <Card icons>
      <Choice
        title="Behind the bar"
        subtitle="App drawer and Settings"
        note="Wallpaper: the top of your wallpaper stands behind the clock and battery, so it always matches."
        icon="image"
        tint={TINTS.blue}
        options={BEHIND_CHOICES}
        value={behind}
        name={(b) => BEHIND_NAMES[b]}
        onChange={(b) => setKept(BEHIND_KEY, b)}
      />
    </Card>
  );
}

export function StatusBarSettings() {
  const on = useKept('statusBar') !== 'off';
  const [allowed] = useService();
  const [look, change] = useBarLook();
  return (
    <>
      <Card icons>
        <StatusBarSwitch />
        {on && !allowed && <OneMoreStep />}
      </Card>
      <BehindTheBar />
      {on && (
        <>
          <Card icons>
            {!!LauncherKit?.supportsBlackBar?.() && (
              <Choice title="Background" icon="contrast" tint={TINTS.dark} options={BAR_CHOICES.ground} value={look.ground} name={(g) => GROUND[g]} picture={(g) => <GroundPicture of={g} />} onChange={(ground) => change({ ground })} />
            )}
            <Choice
              title="Battery percentage"
              icon="battery-half"
              tint={TINTS.green}
              options={BAR_CHOICES.percent}
              value={look.percent}
              name={(p) => PERCENT[p]}
              picture={(p) => <BatteryPicture percent={p} />}
              onChange={(percent) => change({ percent })}
            />
            {!!LauncherKit?.supportsBatterySize?.() && (
              <Choice
                title="Battery size"
                icon="battery-full"
                tint={TINTS.green}
                options={BAR_CHOICES.battery}
                value={look.battery}
                name={(b) => SIZE[b]}
                picture={(b) => <BatteryPicture percent={look.percent === 'in' ? 'in' : 'off'} size={b} />}
                onChange={(battery) => change({ battery })}
              />
            )}
            <Choice title="Notification icons" icon="notifications" tint={TINTS.red} options={BAR_CHOICES.apps} value={look.apps} name={(a) => APPS[a]} picture={(a) => <IconsPicture look={a} />} onChange={(apps) => change({ apps })} />
            <SwitchRow title="Internet speed" subtitle="KB/s beside the signal" icon="speedometer" tint={TINTS.blue} value={look.speed} onValueChange={(speed) => change({ speed })} />
            {!!LauncherKit?.supportsBluetoothBattery?.() && (
              <SwitchRow title="Bluetooth battery" subtitle="Shows while connected" icon="bluetooth" tint={TINTS.blue} value={look.bluetooth} onValueChange={(bluetooth) => change({ bluetooth })} />
            )}
            <SwitchRow title="Second SIM" subtitle="Shows its signal too" icon="cellular" tint={TINTS.teal} value={look.second} onValueChange={(second) => change({ second })} />
            {!!LauncherKit?.supportsBarRoom?.() && <Go page="barRoom" title="Empty space" value={look.room ? 'Automatic' : 'Off'} icon="sparkles" tint={TINTS.violet} />}
          </Card>
          <Card icons>
            <Choice title="Size" icon="text" tint={TINTS.violet} options={BAR_CHOICES.size} value={look.size} name={(s) => SIZE[s]} onChange={(size) => change({ size })} />
            <Choice
              title="Height"
              note="Choose a lower one if the front camera sticks out under the black pill."
              icon="swap-vertical"
              tint={TINTS.cyan}
              options={PLACES}
              value={look.down as (typeof PLACES)[number]}
              name={(p) => PLACE[p]}
              onChange={(down) => change({ down })}
            />
            <Go page="pill" title="Black pill" value={PILL[look.pill]} icon="ellipse" tint={TINTS.dark} />
          </Card>
          <Footer>The bar at the top of the screen shows each choice at once.</Footer>
        </>
      )}
    </>
  );
}

/** Settings → iPhone status bar → Empty space: what may stand there, in the order of its importance. */
export function BarRoomSettings() {
  const [look, change] = useBarLook();
  return (
    <>
      <Card icons>
        <SwitchRow title="Fill the empty space" subtitle="With what is useful just now" icon="sparkles" tint={TINTS.violet} value={look.room} onValueChange={(room) => change({ room })} />
      </Card>
      {look.room && (
        <>
          <Heading>Most important first</Heading>
          <Card icons>
            {ROOM_KINDS.map((kind) => (
              <SwitchRow
                key={kind}
                {...ROOM[kind]}
                value={!look.leaves.includes(kind)}
                onValueChange={(shown) => change({ leaves: ROOM_KINDS.filter((k) => (k === kind ? !shown : look.leaves.includes(k))) })}
              />
            ))}
          </Card>
          <Footer>One at a time, and only while there is room for it. The last four take turns. A tap on it opens it.</Footer>
        </>
      )}
    </>
  );
}

/** Settings → iPhone status bar → Black pill. */
export function PillSettings() {
  const [look, change] = useBarLook();
  const { hidden } = usePillApps();
  return (
    <>
      <Card icons>
        <Choice
          title="Show the pill"
          note="“When in use”: it comes when something runs, such as music or a timer."
          icon="eye"
          tint={TINTS.blue}
          options={BAR_CHOICES.pill}
          value={look.pill}
          name={(p) => PILL[p]}
          onChange={(pill) => change({ pill })}
        />
        {look.pill !== 'off' && <Choice title="Length" icon="resize" tint={TINTS.violet} options={BAR_CHOICES.length} value={look.length} name={(l) => LENGTH[l]} onChange={(length) => change({ length })} />}
        {look.pill !== 'off' && <Choice title="Light edge" icon="ellipse-outline" tint={TINTS.grey} options={BAR_CHOICES.edge} value={look.edge} name={(e) => EDGE[e]} onChange={(edge) => change({ edge })} />}
        {look.pill !== 'off' && (
          <Choice
            title="A tap opens"
            note="With “The app”, touch and hold opens the card."
            icon="finger-print"
            tint={TINTS.orange}
            options={BAR_CHOICES.tap}
            value={look.tap}
            name={(t) => TAP[t]}
            onChange={(tap) => change({ tap })}
          />
        )}
      </Card>
      {look.pill !== 'off' && (
        <>
          <Heading>What it shows</Heading>
          <Card icons>
            {PILL_KINDS.filter((kind) => kind !== 'battery' || LauncherKit?.supportsLowBattery?.()).map((kind) => (
              <SwitchRow
                key={kind}
                {...KINDS[kind]}
                value={!look.hides.includes(kind)}
                onValueChange={(shown) => change({ hides: PILL_KINDS.filter((k) => (k === kind ? !shown : look.hides.includes(k))) })}
              />
            ))}
          </Card>
          <Card icons>
            <Go page="pillApps" title="Apps" value={hidden.length ? `${hidden.length} off` : 'All'} icon="apps" tint={TINTS.cyan} />
          </Card>
        </>
      )}
    </>
  );
}

/** Settings → iPhone status bar → Black pill → Apps: those that were in it so far, each with a switch. */
export function PillApps() {
  const { seen, hidden } = usePillApps();
  const { apps } = useInstalledApps();
  const names = useMemo(() => new Map([...apps.map((a) => [a.packageName, a.label] as const), [DIALER_ID, 'Phone'], [MESSAGES_ID, 'Messages']]), [apps]);
  // The one that was in it last comes first. An app that is gone from the phone has no name.
  const listed = [...new Set([...[...seen].reverse(), ...hidden])].filter((p) => names.has(p));
  if (!listed.length) return <Hero icon="apps" tint={TINTS.cyan} title="No app yet" note="Every app that has been in the pill is listed here." />;
  return (
    <>
      <Card icons>
        {listed.map((p) => (
          <SwitchRow key={p} title={names.get(p)!} left={<SmallIcon packageName={p} />} value={!hidden.includes(p)} onValueChange={(on) => showInPill(p, on)} />
        ))}
      </Card>
      <Footer>Apps are listed here once they have been in the pill.</Footer>
    </>
  );
}

const styles = themed(() => ({
  screen: { width: 74, height: 40, borderRadius: 9, overflow: 'hidden', backgroundColor: '#8E4A5E' },
  bar: { height: 15, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  black: { backgroundColor: '#000' },
  time: { width: 11, height: 4, borderRadius: 2, backgroundColor: '#fff' },
  pill: { width: 20, height: 7, borderRadius: 4, borderWidth: 0.6, borderColor: 'rgba(255,255,255,0.4)', backgroundColor: '#000' },
  cell: { width: 9, height: 5, borderRadius: 1.6, backgroundColor: '#fff' },
  battery: { width: 74, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 3 },
  shape: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: `${INK}55` },
  level: { position: 'absolute', left: 0, top: 0, bottom: 0, width: '80%', backgroundColor: INK },
  nub: { marginLeft: -1, borderTopRightRadius: 3, borderBottomRightRadius: 3, backgroundColor: `${INK}55` },
  number: { color: INK, fontSize: 14, fontWeight: '600' },
  inside: { color: CARD, fontWeight: '700' },
  icons: { width: 74, alignItems: 'flex-end' },
  stack: { flexDirection: 'row' },
  capsule: { flexDirection: 'row', padding: 5, borderRadius: 14, borderWidth: 1, borderColor: `${INK}30`, backgroundColor: `${INK}18` },
  tile: { width: 17, height: 17, borderRadius: 5 },
  behind: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: CARD },
  count: { minWidth: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: INK },
  many: { color: CARD, fontSize: 14, fontWeight: '700' },
}));
