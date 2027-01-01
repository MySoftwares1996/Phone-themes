import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';

import { controlCenter } from '../../controlcenter/native';
import { usePhoneState } from '../../controlcenter/phoneState';
import {
  DAY_NAMES, DAYS, FOCUS_LOOKS, FOCUSES, HALF_HOURS, HOMES, PEOPLE, PEOPLE_NAMES, readFocus, saveFocus, turnFocus, untilWords, useFocus, type FocusMode,
} from '../../focus';
import { clockOf } from '../../night';
import { WALLPAPERS } from '../../wallpaper/wallpapers';
import { beginOwnHome } from '../../widgets/widgetLayout';
import { Choice } from './choice';
import { Go } from './Go';
import { OneMoreStep } from './service';
import { Card, Footer, Heading, SwitchRow, TINTS } from './ui';

const HOME_NAMES = { same: 'As always', own: 'Its own page' };

const Allow = () =>
  usePhoneState()?.canDnd === false ? (
    <Card icons>
      <OneMoreStep subtitle="Tap, then allow Do not disturb for Phone Themes" onPress={() => controlCenter?.openAccess('dnd')} />
    </Card>
  ) : null;

/** Settings → Focus. */
export function FocusSettings() {
  const on = useFocus();
  const all = readFocus();
  const words = (id: (typeof FOCUSES)[number]) => (on?.mode === id ? untilWords(on) : all[id].auto ? `From ${clockOf(all[id].from)}` : 'Off');
  return (
    <>
      <Allow />
      <Card icons>
        {FOCUSES.map((id, i) => (
          <Go key={id} page="focusMode" at={i} title={FOCUS_LOOKS[id].name} value={words(id)} icon={FOCUS_LOOKS[id].icon} tint={FOCUS_LOOKS[id].color} />
        ))}
      </Card>
      <Footer>Only the people you choose get through. All others stay silent in the Notification Center. Alarms always ring. Also in the Control Center: the Focus button.</Footer>
    </>
  );
}

export const focusTitle = (at: number) => FOCUS_LOOKS[FOCUSES[at] ?? 'work'].name;

const Swatch = ({ id }: { id: string }) => {
  const colors = WALLPAPERS.find((w) => w.id === id)?.colors;
  return colors ? <LinearGradient colors={[colors[0], colors[colors.length - 1]]} style={{ width: 34, height: 34, borderRadius: 11 }} /> : null;
};

/** One of the four: who gets through, its wallpaper and its hours. */
export function FocusModePage({ at }: { at: number }) {
  const id = FOCUSES[at] ?? 'work';
  const on = useFocus();
  const [mode, setMode] = useState(() => readFocus()[id]);
  const change = (part: Partial<FocusMode>) => {
    const next = { ...mode, ...part };
    setMode(next);
    saveFocus({ ...readFocus(), [id]: next });
  };
  const { name, icon, color } = FOCUS_LOOKS[id];
  const lit = on?.mode === id;
  return (
    <>
      <Allow />
      <Card icons>
        <SwitchRow title={name} subtitle={lit ? untilWords(on) : undefined} icon={icon} tint={color} value={lit} onValueChange={(v) => turnFocus(v ? id : null)} />
      </Card>
      <Heading>Who gets through</Heading>
      <Card>
        <Choice title="Calls" options={PEOPLE} value={mode.calls} name={(p) => PEOPLE_NAMES[p]} note="Favourites are the starred contacts." onChange={(calls) => change({ calls })} />
        <Choice title="Messages" options={PEOPLE} value={mode.texts} name={(p) => PEOPLE_NAMES[p]} note="Of apps that tell Android who has written." onChange={(texts) => change({ texts })} />
        <SwitchRow title="Two calls in a row" subtitle="Whoever calls twice in 15 minutes gets through" value={mode.twice} onValueChange={(twice) => change({ twice })} />
      </Card>
      <Heading>Looks like</Heading>
      <Card>
        <Choice
          title="Wallpaper"
          note="On the home and the lock screen while it is on."
          options={['', ...WALLPAPERS.map((w) => w.id)]}
          value={mode.wallpaper}
          name={(w) => WALLPAPERS.find((o) => o.id === w)?.name ?? 'As always'}
          picture={(w) => <Swatch id={w} />}
          onChange={(wallpaper) => change({ wallpaper })}
        />
        <Choice
          title="Home screen"
          note={`Its own page: the widgets and icons you want to see while ${name} is on.`}
          options={HOMES}
          value={mode.home}
          name={(h) => HOME_NAMES[h]}
          onChange={(home) => {
            if (home === 'own') beginOwnHome(id);
            change({ home });
          }}
        />
      </Card>
      {mode.home === 'own' && <Footer>{`It begins as your usual home screen. Turn ${name} on, then touch and hold the home screen to arrange it. Your usual one stays as it is.`}</Footer>}
      <Heading>By itself</Heading>
      <Card icons>
        <SwitchRow title="At a set time" icon="time" tint={TINTS.orange} value={mode.auto} onValueChange={(auto) => change({ auto })} />
        {mode.auto && <Choice title="From" icon="play" tint={TINTS.green} options={HALF_HOURS} value={mode.from} name={clockOf} onChange={(from) => change({ from })} />}
        {mode.auto && <Choice title="To" icon="stop" tint={TINTS.red} options={HALF_HOURS} value={mode.to} name={clockOf} onChange={(to) => change({ to })} />}
        {mode.auto && <Choice title="Days" icon="calendar" tint={TINTS.blue} options={DAYS} value={mode.days} name={(d) => DAY_NAMES[d]} onChange={(days) => change({ days })} />}
      </Card>
      <Footer>Switched off by hand, it comes again at its next time.</Footer>
    </>
  );
}
