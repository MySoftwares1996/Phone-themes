import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { View } from 'react-native';

import { LauncherKit } from '../../../modules/launcher-kit';
import { controlCenter } from '../../controlcenter/native';
import { SoftPressable as Pressable } from '../../design/SoftPressable';
import { Text } from '../../design/systemFont';
import { space } from '../../design/tokens';
import { themed } from '../../pixel/md';
import { hasDialer } from '../../dialer/native';
import type { useOtaUpdates } from '../../hooks/useOtaUpdates';
import { launchIntent } from '../../launch';
import { isLockOn } from '../../lockscreen/config';
import { useLauncherSettings } from '../../settings/LauncherSettings';
import { THEMES } from '../../settings/themes';
import { noted } from '../../support/errorLog';
import { Appearance } from './appearance';
import { useSwitches } from './charging';
import type { SettingsPage } from './search';
import { ReportRow, UpdatesRow } from './sections';
import { SwitchTile, Tile, TileGrid } from './tiles';
import { Card, CARD, DIM, Footer, Heading, INK, Row, TINTS } from './ui';

const ACCESS = 'turn on “Phone Themes swipe and lock screen” under Accessibility';

/** Settings' first page: everything as lists, group by group. */
export function Board({
  updates,
  needed,
  saved,
  onOpen,
  onAddWidgets,
}: {
  updates: ReturnType<typeof useOtaUpdates>;
  /** Things Phone check still wants. */
  needed: number;
  /** When a copy was last saved, in words. */
  saved: string;
  onOpen: (page: SettingsPage) => void;
  onAddWidgets: () => void;
}) {
  const switches = useSwitches();
  const { settings, update } = useLauncherSettings();
  const lock = !!LauncherKit?.supportsLockScreen?.();
  // In Bank mode the service is off on purpose, so that is said instead.
  const needs = !switches.bank.on && (switches.swipe.needs || switches.animation?.needs || switches.reminder?.needs);

  // With one centre off, its side of the top swipe opens Android's; with both off there is nothing to catch.
  const centre = (key: 'notificationCenter' | 'controlCenter') => (on: boolean) => {
    const next = { ...settings, [key]: on };
    const was = settings.notificationCenter || settings.controlCenter;
    const is = next.notificationCenter || next.controlCenter;
    update({ [key]: on });
    // Only the last one off, or the first one on, changes it: a swipe switched off by hand stays off.
    if (was !== is) LauncherKit?.setSetting('topSwipe', is ? 'on' : 'off');
  };
  /** A tile for a switch that works through the Accessibility permission. */
  const service = (title: string, icon: ComponentProps<typeof SwitchTile>['icon'], item: { on: boolean; needs: boolean; press: () => void }) => (
    <SwitchTile title={title} icon={icon} value={item.on} state={item.needs ? 'Needs permission' : undefined} onPress={item.press} />
  );
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Phone check" onPress={() => onOpen('check')} style={[local.banner, needed > 0 && local.warn]}>
        <View style={[local.dot, { backgroundColor: needed ? '#9A4D00' : '#17753A' }]}>
          <Ionicons name={needed ? 'alert' : 'checkmark'} size={22} color="#FFFFFF" />
        </View>
        <View style={local.words}>
          <Text style={local.bannerTitle}>{needed ? `${needed} to fix` : 'All good'}</Text>
          <Text style={local.bannerSub}>Phone check</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={DIM} />
      </Pressable>

      <Heading>Make it yours</Heading>
      <TileGrid>
        <Tile title="Themes" subtitle={THEMES[settings.theme].name} icon="color-palette" tint={TINTS.blue} onPress={() => onOpen('themes')} />
        <Tile title="Home screen" subtitle="Grid, icons, dock" icon="home" tint={TINTS.violet} onPress={() => onOpen('home')} />
        {lock && <Tile title="Lock screen" label="Customize lock screen" subtitle={isLockOn() ? 'On · clock, wallpaper' : 'Off'} icon="lock-closed" tint="#B4520A" onPress={() => onOpen('lock')} />}
        <Tile title="Widgets" label="Add widgets" subtitle="Add to home screen" icon="apps" tint="#17753A" onPress={onAddWidgets} />
      </TileGrid>

      <Heading>Switches</Heading>
      <TileGrid>
        {controlCenter && <SwitchTile title="Notification Center" icon="notifications" value={settings.notificationCenter} onPress={() => centre('notificationCenter')(!settings.notificationCenter)} />}
        {controlCenter && <SwitchTile title="Control Center" icon="options" value={settings.controlCenter} onPress={() => centre('controlCenter')(!settings.controlCenter)} />}
        <SwitchTile title="App drawer" icon="apps" value={settings.appDrawer} onPress={() => update({ appDrawer: !settings.appDrawer })} />
        {hasDialer && <SwitchTile title="Dialer" icon="call" value={settings.dialer} onPress={() => update({ dialer: !settings.dialer })} />}
        {controlCenter && service('Swipe from the top', 'arrow-down', switches.swipe)}
        {controlCenter && <SwitchTile title="Bank mode" icon="business" value={switches.bank.on} onPress={switches.bank.press} />}
        {switches.animation && service('Charging animation', 'flash', switches.animation)}
        {switches.reminder && service('Remind me at 80%', 'battery-half', switches.reminder)}
      </TileGrid>
      {!settings.appDrawer && <Footer>Swipe up does nothing now. Open apps with the Search button, which stays on the home screen.</Footer>}
      {needs && (
        <Card>
          <Row title="One more step" subtitle={`Tap, then ${ACCESS}`} onPress={() => LauncherKit?.openLockServiceSettings()} chevron />
        </Card>
      )}
      {controlCenter && switches.bank.on && <Footer>Bank mode is on: the top swipe and lock screen are paused.</Footer>}
      {hasDialer && !settings.dialer && (
        <>
          <Card>
            <Row title="Default phone app" subtitle="If calls still show this app’s screen" onPress={() => void launchIntent('android.settings.MANAGE_DEFAULT_APPS_SETTINGS').catch(noted('default apps'))} chevron />
          </Card>
          <Footer>The phone button opens your phone’s own dialer.</Footer>
        </>
      )}

      {controlCenter && (
        <>
          <Heading>Panels</Heading>
          <Card icons>
            <Row title="Control Center buttons" icon="options" tint={TINTS.grey} onPress={() => onOpen('control')} chevron />
            <Row title="Notification options" icon="notifications" tint={TINTS.orange} onPress={() => onOpen('alerts')} chevron />
            <Row title="Notification history" icon="time" tint={TINTS.violet} onPress={() => onOpen('history')} chevron />
            <Row title="Reminders" icon="alarm" tint={TINTS.blue} onPress={() => onOpen('reminders')} chevron />
          </Card>
        </>
      )}

      <Appearance />

      <Heading>App</Heading>
      <Card icons>
        <Row title="Save and restore" value={saved} icon="save" tint={TINTS.blue} onPress={() => onOpen('save')} chevron />
        <Row title="About and updates" icon="information-circle" tint={TINTS.violet} onPress={() => onOpen('about')} chevron />
        {updates.supported && updates.isUpdatePending && <UpdatesRow updates={updates} />}
        <ReportRow />
      </Card>
    </>
  );
}

const local = themed(() => ({
  banner: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: 24, padding: space.md, backgroundColor: CARD },
  warn: { borderWidth: 2, borderColor: '#FF9F0A' },
  dot: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1 },
  bannerTitle: { color: INK, fontSize: 16, fontWeight: '700' },
  bannerSub: { color: DIM, fontSize: 12 },
}));
