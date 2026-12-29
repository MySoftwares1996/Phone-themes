import { useEffect, useRef, useState } from 'react';
import { AppState, type ViewInstance } from 'react-native';

import { LauncherKit } from '../../../modules/launcher-kit';
import { askToConfirm } from '../../confirm';
import { Button } from '../../controlcenter/parts';
import { BarWords } from '../../design/BarWords';
import { loadEmergency } from '../../emergency';
import { DEFAULT_LOCK, editorAsked, editorOpened, loadLock, removeScreen, saveLock, type NotePrivacy, type NoteStyle } from '../../lockscreen/config';
import { LockEditor, type FindSmall, type Small } from '../../lockscreen/LockEditor';
import { SavedScreens } from '../../lockscreen/SavedScreens';
import { rereadLock, useLock, useScreens } from '../../lockscreen/useLock';
import { useKept } from '../../settings/kept';
import { Choice } from './choice';
import { Go } from './Go';
import { KeptSwitch, OneMoreStep, useService } from './service';
import { Card, Row, SwitchRow, TINTS } from './ui';

const SHOW = ['stack', 'list', 'count'] as const;
const SHOW_NAMES: Record<NoteStyle, string> = { stack: 'Grouped by app', list: 'One by one', count: 'Only how many' };
const LOCKED = ['hide', 'show', 'none'] as const;
const LOCKED_NAMES: Record<NotePrivacy, string> = { hide: 'Hide the words', show: 'Show everything', none: 'Show nothing' };

/** Settings → Lock screen: on or off, how it looks (in an editor of its own) and what it shows. */
export function LockScreenSettings() {
  const on = useKept('lockScreenOn') === 'on';
  const card = useKept('emergencyCard');
  const [allowed] = useService();
  const { screens, at } = useScreens();
  const [lock, change] = useLock();
  const [notes, setNotes] = useState(() => !!LauncherKit?.hasNotificationAccess());
  // Asked for by touch and hold on the lock screen: the editor is open at once.
  const [editing, setEditing] = useState(editorAsked);
  // The editor grows out of the small picture, wherever on the page that is now.
  const small = useRef<ViewInstance>(null);
  const [from, setFrom] = useState<Small | null>(null);
  const find: FindSmall = (then) => {
    if (small.current) small.current.measureInWindow((x, y, width) => then(width > 0 ? { x, y, width } : null));
    else then(null);
  };
  const edit = () =>
    find((at) => {
      setFrom(at);
      setEditing(true);
    });
  useEffect(() => {
    if (editing) editorOpened();
  }, [editing]);
  // Back from one of Android's settings pages: look again.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setNotes(!!LauncherKit?.hasNotificationAccess()));
    return () => sub.remove();
  }, []);

  return (
    <>
      <SavedScreens onEdit={edit} small={small} />
      <Button title="Customize" onPress={edit} />
      <Card icons>
        <KeptSwitch name="lockScreenOn" off service title="Lock screen" subtitle="Your PIN or fingerprint stays" icon="lock-closed" tint={TINTS.orange} />
        {on && !allowed && <OneMoreStep />}
        {on && !notes && <OneMoreStep title="Show notifications" subtitle="Tap to allow notification access" onPress={() => LauncherKit?.requestNotificationAccess()} />}
      </Card>
      <Card icons>
        <Go page="lockNotes" title="Notifications" value={lock.privacy === 'none' ? 'Off' : 'On'} icon="notifications" tint={TINTS.red} />
        <SwitchRow title="Darker at night" subtitle="From 8 pm to 6 am" icon="moon" tint={TINTS.violet} value={lock.nightDim} onValueChange={(nightDim) => change({ nightDim })} />
        <SwitchRow title="Night clock" subtitle="While charging, after 8 pm" icon="battery-charging" tint={TINTS.green} value={lock.glance} onValueChange={(glance) => change({ glance })} />
        <Go page="emergency" title="Emergency card" value={card && loadEmergency().on ? 'On' : 'Off'} icon="medkit" tint={TINTS.red} />
      </Card>
      <Card>
        {screens.length > 1 && (
          <Row
            title="Delete this lock screen"
            danger
            onPress={() =>
              askToConfirm({
                title: 'Delete this lock screen?',
                body: 'Its clock, widgets and wallpaper go. Your other ones stay.',
                action: 'Delete',
                onYes: () => {
                  removeScreen(at);
                  rereadLock();
                },
              })
            }
          />
        )}
        <Row
          title="Reset this lock screen"
          danger
          onPress={() =>
            askToConfirm({
              title: 'Reset this lock screen?',
              body: 'Its clock, widgets and wallpaper go back to how they came. Your photo stays.',
              action: 'Reset',
              onYes: () => {
                const { photo, cutout } = loadLock();
                saveLock({ ...DEFAULT_LOCK, photo, cutout });
                rereadLock();
              },
            })
          }
        />
      </Card>
      {/* The editor is dark: light clock and battery over it. */}
      {editing && <BarWords />}
      {editing && (
        <LockEditor
          from={from}
          find={find}
          onClose={() => {
            setEditing(false);
            rereadLock();
          }}
        />
      )}
    </>
  );
}

/** Settings → Lock screen → Notifications. */
export function LockNotes() {
  const [lock, change] = useLock();
  return (
    <>
      <Card>
        <Choice title="Before unlocking" note="Anyone holding your phone can see the lock screen." options={LOCKED} value={lock.privacy} name={(p) => LOCKED_NAMES[p]} onChange={(privacy) => change({ privacy })} />
        {lock.privacy !== 'none' && <Choice title="Show them" options={SHOW} value={lock.notes} name={(n) => SHOW_NAMES[n]} onChange={(notes) => change({ notes })} />}
        <SwitchRow title="Darker cards" subtitle="Easier to read over a busy photo" value={lock.shade} onValueChange={(shade) => change({ shade })} />
      </Card>
      <Card>
        <SwitchRow title="Music player" value={lock.media} onValueChange={(media) => change({ media })} />
        {lock.media && <SwitchRow title="Large album cover" value={lock.bigMedia} onValueChange={(bigMedia) => change({ bigMedia })} />}
      </Card>
    </>
  );
}
