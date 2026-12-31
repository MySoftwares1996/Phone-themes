import { CLEAR_STYLES, type ClearStyle } from '../../controlcenter/ClearButton';
import { CLOCK, loadNc, saveNc, type NcLook } from '../../controlcenter/NcLook';
import { unmuteApp, useMutedApps } from '../../controlcenter/muted';
import { useSaved } from '../../controlcenter/useSaved';
import { useLauncherSettings } from '../../settings/LauncherSettings';
import { setKept, useKept } from '../../settings/kept';
import { AppList, SmallIcon } from './AppList';
import { Choice } from './choice';
import { Go } from './Go';
import { KeptSwitch, OneMoreStep, useService } from './service';
import { Card, Footer, Hero, Row, SwitchRow, TINTS } from './ui';

const CLEAR_IDS = CLEAR_STYLES.map((c) => c.id);

/** How the Notification Center looks, the same on this page and the ones under it. */
const useLook = () => useSaved<NcLook>('ncLook', loadNc, saveNc);

/** One of the two centres, on or off. With one off, its side of the top swipe opens Android's own. */
export function CentreSwitch({ which }: { which: 'notificationCenter' | 'controlCenter' }) {
  const { settings, update } = useLauncherSettings();
  const mine = which === 'notificationCenter';
  return (
    <SwitchRow
      title={mine ? 'Notification Center' : 'Control Center'}
      subtitle={`Swipe down on the ${mine ? 'left' : 'right'}`}
      icon={mine ? 'notifications' : 'options'}
      tint={mine ? TINTS.red : TINTS.grey}
      value={settings[which]}
      onValueChange={(on) => {
        const next = { ...settings, [which]: on };
        update({ [which]: on });
        // Only the last one off, or the first one on, changes the swipe: switched off by hand, it stays off.
        const was = settings.notificationCenter || settings.controlCenter;
        const is = next.notificationCenter || next.controlCenter;
        if (was !== is) setKept('topSwipe', is ? 'on' : 'off');
      }}
    />
  );
}

/** The swipe from the top edge over every app, for both centres. */
export function AnywhereSwitch() {
  const [allowed] = useService();
  const on = useKept('topSwipe') !== 'off';
  return (
    <>
      <KeptSwitch name="topSwipe" service title="In every app" subtitle="Swipe down from the top edge" icon="arrow-down" tint={TINTS.blue} />
      {on && !allowed && <OneMoreStep />}
    </>
  );
}

/** Settings → Notification Center. */
export function NotificationSettings() {
  const { settings } = useLauncherSettings();
  const [look, change] = useLook();
  const muted = useMutedApps();
  return (
    <>
      <Card icons>
        <CentreSwitch which="notificationCenter" />
        <AnywhereSwitch />
      </Card>
      {!settings.notificationCenter && <Footer>Your phone’s own notifications open instead.</Footer>}
      <Card icons>
        <SwitchRow title="Large clock" icon="time" tint={TINTS.violet} value={look.clock > 0} onValueChange={(on) => change({ ...look, clock: on ? CLOCK.usual : 0 })} />
        <SwitchRow title="Group by app" icon="layers" tint={TINTS.orange} value={look.stack} onValueChange={(stack) => change({ ...look, stack })} />
        <Choice title="Clear button" icon="close-circle" tint={TINTS.grey} options={CLEAR_IDS} value={look.clear} name={(id) => CLEAR_STYLES.find((c) => c.id === id)!.label} onChange={(clear: ClearStyle) => change({ ...look, clear })} />
      </Card>
      <Card icons>
        <Go page="words" title="Hide message words" value={look.hidden.length ? String(look.hidden.length) : 'None'} icon="eye-off" tint={TINTS.dark} />
        <Go page="blocked" title="Blocked apps" value={muted.length ? String(muted.length) : 'None'} icon="remove-circle" tint={TINTS.red} />
      </Card>
      <Card icons>
        <Go page="history" title="Notification history" icon="time" tint={TINTS.violet} />
        <Go page="reminders" title="Reminders" icon="alarm" tint={TINTS.blue} />
      </Card>
    </>
  );
}

/** The apps whose words are left out in the Notification Center. */
export function HiddenWords() {
  const [look, change] = useLook();
  return (
    <AppList
      ticks
      note="Ticked apps show only that something came, not what it says."
      chosen={look.hidden}
      onPress={(pkg) => change({ ...look, hidden: look.hidden.includes(pkg) ? look.hidden.filter((p) => p !== pkg) : [...look.hidden, pkg] })}
    />
  );
}

/** Apps blocked from the Notification Center and the lock screen; a switch brings one back. */
export function BlockedApps() {
  const muted = useMutedApps();
  return (
    <>
      {muted.length > 0 ? (
        <>
          <Card icons>
            {muted.map((m) => (
              <Row key={m.packageName} title={m.name} value="Show again" left={<SmallIcon packageName={m.packageName} />} onPress={() => unmuteApp(m.packageName)} />
            ))}
          </Card>
          <Footer>Tap an app to see its notifications again.</Footer>
        </>
      ) : (
        <Hero icon="remove-circle" tint={TINTS.red} title="No blocked apps" note="To block an app, touch and hold one of its notifications." />
      )}
    </>
  );
}
