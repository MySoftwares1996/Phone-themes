import { useState } from 'react';

import { LauncherKit } from '../../../modules/launcher-kit';
import { controlCenter } from '../../controlcenter/native';
import { hasDialer } from '../../dialer/native';
import type { useOtaUpdates } from '../../hooks/useOtaUpdates';
import { launchIntent } from '../../launch';
import { isLockOn, setLockOn } from '../../lockscreen/config';
import { useLauncherSettings } from '../../settings/LauncherSettings';
import { THEMES } from '../../settings/themes';
import { noted } from '../../support/errorLog';
import { Toggle } from '../Toggle';
import { Appearance } from './appearance';
import { useSwitches } from './charging';
import type { SettingsPage } from './search';
import { ReportRow, UpdatesRow } from './sections';
import { Card, Footer, Heading, Row, TINTS } from './ui';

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
  const [lockOn, setLock] = useState(isLockOn);
  const lock = !!LauncherKit?.supportsLockScreen?.();
  // In Bank mode the service is off on purpose, so that is said instead.
  const needs = !switches.bank.on && (switches.swipe.needs || switches.animation?.needs || switches.reminder?.needs);

  // With one centre off, its side of the top swipe opens Android's; with both off there is nothing to catch.
  const centre = (key: 'notificationCenter' | 'controlCenter') => (on: boolean) => {
    const next = { ...settings, [key]: on };
    update({ [key]: on });
    LauncherKit?.setSetting('topSwipe', next.notificationCenter || next.controlCenter ? 'on' : 'off');
  };
  /** A line with a switch at its end. */
  const line = (title: string, icon: Parameters<typeof Row>[0]['icon'], tint: string, value: boolean, change: (on: boolean) => void) => (
    // The whole line flips the switch, as on an iPhone; the switch itself is still there to see.
    <Row title={title} icon={icon} tint={tint} onPress={() => change(!value)} right={<Toggle label={title} value={value} onValueChange={change} />} />
  );
  return (
    <>
      <Card icons>
        <Row title="Phone Themes" subtitle="Version and updates" icon="layers" tint={TINTS.violet} onPress={() => onOpen('about')} chevron />
      </Card>
      <Appearance />

      <Heading>On or off</Heading>
      <Card icons>
        {controlCenter && line('Notification Center', 'notifications', TINTS.orange, settings.notificationCenter, centre('notificationCenter'))}
        {controlCenter && line('Control Center', 'options', TINTS.grey, settings.controlCenter, centre('controlCenter'))}
        {lock && line('Lock screen', 'lock-closed', TINTS.violet, lockOn, (on) => {
          setLockOn(on);
          setLock(on);
          if (on && switches.bank.on) LauncherKit?.openLockServiceSettings();
        })}
        {line('App drawer', 'apps', TINTS.blue, settings.appDrawer, (appDrawer) => update({ appDrawer }))}
        {hasDialer && line('Dialer', 'call', TINTS.green, settings.dialer, (dialer) => update({ dialer }))}
      </Card>
      {!settings.appDrawer && <Footer>Swipe up does nothing now. Open apps with the Search button, which stays on the home screen.</Footer>}
      {hasDialer && !settings.dialer && (
        <>
          <Card>
            <Row title="Default phone app" subtitle="If calls still show this app’s screen" onPress={() => void launchIntent('android.settings.MANAGE_DEFAULT_APPS_SETTINGS').catch(noted('default apps'))} chevron />
          </Card>
          <Footer>The phone button opens your phone’s own dialer.</Footer>
        </>
      )}

      <Heading>Screens</Heading>
      <Card icons>
        <Row title="Themes" value={THEMES[settings.theme].name} icon="color-palette" tint={TINTS.blue} onPress={() => onOpen('themes')} chevron />
        <Row title="Home screen" icon="home" tint={TINTS.violet} onPress={() => onOpen('home')} chevron />
        {lock && <Row title="Customize lock screen" icon="brush" tint={TINTS.orange} onPress={() => onOpen('lock')} chevron />}
        <Row title="Add widgets" icon="add" tint={TINTS.green} onPress={onAddWidgets} chevron />
      </Card>

      {controlCenter && (
        <>
          <Heading>Panels</Heading>
          <Card icons>
            <Row title="Control Center buttons" icon="options" tint={TINTS.grey} onPress={() => onOpen('control')} chevron />
            <Row title="Notification options" icon="notifications" tint={TINTS.orange} onPress={() => onOpen('alerts')} chevron />
            <Row title="Notification history" icon="time" tint={TINTS.violet} onPress={() => onOpen('history')} chevron />
            <Row title="Reminders" icon="alarm" tint={TINTS.blue} onPress={() => onOpen('reminders')} chevron />
            {line('Swipe from the top', 'arrow-down', TINTS.green, switches.swipe.on, switches.swipe.press)}
          </Card>
        </>
      )}

      <Heading>Phone</Heading>
      <Card icons>
        {controlCenter && line('Bank mode', 'business', TINTS.blue, switches.bank.on, switches.bank.press)}
        {switches.animation && line('Charging animation', 'flash', TINTS.green, switches.animation.on, switches.animation.press)}
        {switches.reminder && line('Remind me at 80%', 'battery-half', TINTS.green, switches.reminder.on, switches.reminder.press)}
        <Row title="Phone check" value={needed ? `${needed} to fix` : 'All good'} icon={needed ? 'alert' : 'checkmark'} tint={needed ? TINTS.orange : TINTS.green} onPress={() => onOpen('check')} chevron />
      </Card>
      {needs && (
        <>
          <Card>
            <Row title="One more step" subtitle={`Tap, then ${ACCESS}`} onPress={() => LauncherKit?.openLockServiceSettings()} chevron />
          </Card>
        </>
      )}
      {controlCenter && switches.bank.on && <Footer>Bank mode is on: the top swipe and lock screen are paused.</Footer>}

      <Heading>More</Heading>
      <Card icons>
        <Row title="Save and restore" value={saved} icon="save" tint={TINTS.blue} onPress={() => onOpen('save')} chevron />
        {updates.supported && <UpdatesRow updates={updates} />}
        <ReportRow />
      </Card>
    </>
  );
}
