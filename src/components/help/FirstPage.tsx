import { useState } from 'react';

import { LauncherKit } from '../../../modules/launcher-kit';
import { Arrives } from '../../controlcenter/Arrives';
import { controlCenter } from '../../controlcenter/native';
import { useCallPermission } from '../../emergency';
import type { useOtaUpdates } from '../../hooks/useOtaUpdates';
import { setThemeMode, THEME_MODES, themeMode, type ThemeMode } from '../../pixel/scheme';
import { Keyboard } from '../../keyboard';
import { hasMessages, Native as Messages } from '../../messages/native';
import { useKept } from '../../settings/kept';
import { useLauncherSettings } from '../../settings/LauncherSettings';
import { THEMES } from '../../settings/themes';
import { Choice } from './choice';
import { Go } from './Go';
import { MOVES } from './movement';
import { savedWords } from './saveRestore';
import { UpdatesRow } from './sections';
import { BankSwitch, OneMoreStep, useService } from './service';
import { stepsLeft } from './setupCheck';
import { useOpenPage } from './nav';
import { FOCUS_LOOKS, hasFocus, useFocus } from '../../focus';
import { hasScreenTime } from '../../screenTime';
import { Card, TINTS } from './ui';

const MODES: Record<ThemeMode, string> = { light: 'Light', dark: 'Dark', auto: 'Automatic' };
const onOff = (on: boolean) => (on ? 'On' : 'Off');

/** Light, dark, or as the phone's own dark theme is. */
export function LightOrDark() {
  const [mode, setMode] = useState(themeMode);
  return (
    <Choice
      title="Light or dark"
      note="Automatic follows your phone’s dark mode."
      icon="contrast"
      tint={TINTS.dark}
      options={THEME_MODES}
      value={mode}
      name={(m) => MODES[m]}
      onChange={(next) => {
        setThemeMode(next);
        setMode(next);
      }}
    />
  );
}

/** Settings' first page: what there is, group by group. Everything else is one tap further. */
export function FirstPage({ updates }: { updates: ReturnType<typeof useOtaUpdates> }) {
  const open = useOpenPage();
  const { settings } = useLauncherSettings();
  // Drawn again on the way back from Android's settings, where a step may just have been taken.
  useService();
  const calls = useCallPermission();
  const steps = stepsLeft(calls.allowed);
  const lock = !!LauncherKit?.supportsLockScreen?.();
  const lockOn = useKept('lockScreenOn') === 'on';
  const barOn = useKept('statusBar') !== 'off';
  useKept('lastSaved');
  const focus = useFocus();
  return (
    <>
      {(steps > 0 || (updates.supported && updates.isUpdatePending)) && (
        <Arrives order={0} up><Card icons>
          {steps > 0 && <OneMoreStep title="Finish setup" subtitle={steps === 1 ? '1 step left' : `${steps} steps left`} onPress={() => open('check')} />}
          {updates.supported && updates.isUpdatePending && <UpdatesRow updates={updates} />}
        </Card></Arrives>
      )}
      <Arrives order={1} up><Card icons>
        <Go page="wallpaper" title="Wallpaper" icon="image" tint={TINTS.cyan} />
        <Go page="themes" title="Themes" value={THEMES[settings.theme].name} icon="color-palette" tint={TINTS.purple} />
        <LightOrDark />
        <Go page="movement" title="Movement and touch" value={MOVES[settings.movement]} icon="sparkles" tint={TINTS.pink} />
      </Card></Arrives>
      <Arrives order={2} up><Card icons>
        <Go page="home" title="Home screen" icon="home" tint={TINTS.blue} />
        <Go page="widgets" title="Widgets" icon="grid" tint={TINTS.orange} />
        {lock && <Go page="lock" title="Lock screen" value={onOff(lockOn)} icon="lock-closed" tint={TINTS.violet} />}
        {!!LauncherKit?.statusBarHeight && <Go page="statusBar" title="iPhone status bar" value={onOff(barOn)} icon="battery-half" tint={TINTS.dark} />}
      </Card></Arrives>
      {controlCenter && (
        <Arrives order={3} up><Card icons>
          <Go page="alerts" title="Notification Center" value={onOff(settings.notificationCenter)} icon="notifications" tint={TINTS.red} />
          <Go page="control" title="Control Center" value={onOff(settings.controlCenter)} icon="options" tint={TINTS.grey} />
          {hasFocus() && <Go page="focus" title="Focus" value={focus ? FOCUS_LOOKS[focus.mode].name : 'Off'} icon="moon" tint={TINTS.violet} />}
          {hasScreenTime() && <Go page="screenTime" title="Screen time" icon="hourglass" tint={TINTS.orange} />}
        </Card></Arrives>
      )}
      <Arrives order={4} up><Card icons>
        <Go page="calls" title="Phone calls" icon="call" tint={TINTS.green} />
        {hasMessages && <Go page="messages" title="Messages" value={onOff(Messages.isDefault())} icon="chatbubble" tint={TINTS.green} />}
        {Keyboard && <Go page="keyboard" title="Keyboard" value={onOff(Keyboard.state() === 'chosen')} icon="keypad" tint={TINTS.blue} />}
        {lock && <Go page="charging" title="Charging" icon="flash" tint={TINTS.yellow} />}
        {lock && <BankSwitch />}
      </Card></Arrives>
      <Arrives order={5} up><Card icons>
        <Go page="check" title="Phone check" value={steps ? `${steps} to do` : 'All good'} icon="checkmark-circle" tint={TINTS.green} />
        <Go page="save" title="Save and restore" value={savedWords()} icon="save" tint={TINTS.blue} />
        <Go page="about" title="About and updates" icon="information-circle" tint={TINTS.grey} />
      </Card></Arrives>
    </>
  );
}
