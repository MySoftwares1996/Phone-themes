import { useCallback, useEffect, useState, useRef } from 'react';
import { AppState, PermissionsAndroid, Platform, View } from 'react-native';

import { Chips } from '../components/help/homeScreen';
import { Card, Heading, Row } from '../components/help/ui';
import { useBackLayer } from '../backStack';
import { askToConfirm } from '../confirm';
import { Text, TextInput } from '../design/systemFont';
import { noted } from '../support/errorLog';
import { canSaveReminder, PRIORITIES, reminderSave, reminderShown, reminderTime, REPEATS, whenText, type Reminder, type ReminderWhen } from './logic';
import { controlCenter, getReminders } from './native';
import { Button, local, Note, Stepper } from './parts';

type Cc = NonNullable<typeof controlCenter>;

const REPEAT_NAMES = { none: 'Once', daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' };
const PRIORITY_NAMES = { low: 'Low', normal: 'Normal', high: 'High' };

type Draft = { id: number; title: string; note: string; priority: Reminder['priority']; repeat: Reminder['repeat']; from: Reminder | null; opened: ReminderWhen } & ReminderWhen;

/** A new reminder starts an hour from now, on the next five minutes. */
function draftOf(r: Reminder | null, now: number): Draft {
  const opened = reminderShown(r, now);
  return {
    id: r?.id ?? 0, title: r?.title ?? '', note: r?.note ?? '', priority: r?.priority ?? 'normal', repeat: r?.repeat ?? 'none',
    from: r, opened, ...opened,
  };
}

export function Reminders({ cc }: { cc: Cc }) {
  const [items, setItems] = useState<Reminder[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [access, setAccess] = useState(() => cc.reminderAccess());
  useBackLayer(!!draft, () => setDraft(null));
  const saving = useRef(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setNow(Date.now());
    setAccess(cc.reminderAccess());
    getReminders().then(setItems).catch(noted('reminders'));
  }, [cc]);
  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(() => AppState.currentState !== 'background' && load(), 15_000);
    const front = AppState.addEventListener('change', (s) => s === 'active' && load());
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      front.remove();
    };
  }, [load]);

  // Done, Snooze or Delete that did not go through is said, not only logged.
  const [stuck, setStuck] = useState(false);
  const change = (action: string, id: number) => {
    setStuck(false);
    return cc.changeReminderAsync(action, id).then(load).catch((e: unknown) => {
      noted('reminders')(e);
      setStuck(true);
    });
  };

  const allow = async () => {
    if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
      const answer = await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS');
      // Refused for good: only the app's info page can change it now.
      if (answer !== 'granted') cc.openPage('appInfo');
    }
    load();
  };

  if (draft) {
    const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
    const { startAt, dueAt } = reminderSave(draft.from, draft, draft.opened, draft.repeat, now);
    const ok = canSaveReminder(draft.title, dueAt, draft.repeat, now);
    return (
      <>
        <TextInput accessibilityLabel="Reminder" value={draft.title} onChangeText={(title) => set({ title })} placeholder="Remind me to…" style={local.field} />
        <TextInput accessibilityLabel="Note" value={draft.note} onChangeText={(note) => set({ note })} placeholder="Note (optional)" style={local.field} multiline />
        <Heading>When</Heading>
        <Card>
          <Stepper label="Day" value={draft.days} onChange={(days) => set({ days })} min={0} max={365} show={(d) => whenText(reminderTime(now, d, 12, 0), now).replace(/ 12:00 pm$/, '')} />
          <Stepper label="Hour" value={draft.hour} onChange={(hour) => set({ hour })} min={0} max={23} show={(h) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`} />
          <Stepper label="Minute" value={draft.minute} onChange={(minute) => set({ minute })} min={0} max={59} step={5} show={(m) => String(m).padStart(2, '0')} />
        </Card>
        <Heading>Repeat and priority</Heading>
        <Card>
          <View style={local.block}>
            <Text style={local.text}>Repeat</Text>
            <Chips options={REPEATS} value={draft.repeat} onChange={(repeat) => set({ repeat })} label={(v) => REPEAT_NAMES[v]} />
          </View>
          <View style={local.block}>
            <Text style={local.text}>Priority</Text>
            <Chips options={PRIORITIES} value={draft.priority} onChange={(priority) => set({ priority })} label={(v) => PRIORITY_NAMES[v]} />
          </View>
        </Card>
        <Note>{ok ? `Rings ${whenText(dueAt, now)}` : draft.title.trim() ? 'Choose a time still to come.' : 'Give it a name.'}</Note>
        <Button
          title="Save"
          disabled={!ok}
          onPress={() => {
            const reminder: Reminder = { id: draft.id, title: draft.title.trim(), note: draft.note.trim(), priority: draft.priority, repeat: draft.repeat, startAt, dueAt, done: false };
            if (saving.current) return;
            saving.current = true;
            setFailed(false);
            // Left open until it is saved: a failure used to lose the words without a sign.
            cc.saveReminderAsync(JSON.stringify(reminder))
              .then(() => {
                setDraft(null);
                load();
              })
              .catch((e: unknown) => {
                noted('reminders')(e);
                setFailed(true);
              })
              .finally(() => {
                saving.current = false;
              });
          }}
        />
        {failed && <Note>The reminder could not be saved. Try again.</Note>}
        <Button
          title="Cancel"
          quiet
          onPress={() => {
            setFailed(false);
            setDraft(null);
          }}
        />
      </>
    );
  }

  const sorted = [...items].sort((a, b) => Number(a.done) - Number(b.done) || (a.dueAt ?? a.startAt) - (b.dueAt ?? b.startAt));
  return (
    <>
      {!access.notify && (
        <Card>
          <View style={local.block}>
            <Text style={local.text}>Reminders need your OK to show notifications.</Text>
            <Button title="Allow notifications" onPress={() => void allow()} />
          </View>
        </Card>
      )}
      {!access.exact && <Note>This phone has not allowed exact alarms, so a reminder may ring a few minutes late.</Note>}
      {stuck && <Note>That did not work. Try again.</Note>}
      <Button title="New reminder" onPress={() => setDraft(draftOf(null, Date.now()))} />
      {sorted.length === 0 && <Note>No reminders yet. On Oppo phones, allow auto-start and unrestricted battery for Phone Themes so they ring on time.</Note>}
      {sorted.map((r) => (
        <Card key={r.id}>
          <Row
            title={r.title}
            subtitle={[
              r.done ? 'Done' : r.dueAt === null ? `Rang ${whenText(r.startAt, now)}` : whenText(r.dueAt, now),
              r.repeat === 'none' ? '' : REPEAT_NAMES[r.repeat],
              r.priority === 'normal' ? '' : `${PRIORITY_NAMES[r.priority]} priority`,
            ].filter(Boolean).join(' · ')}
            onPress={() => setDraft(draftOf(r, Date.now()))}
          />
          {r.note ? <Text style={[local.text, local.block]}>{r.note}</Text> : null}
          <View style={[local.actions, local.block]}>
            {!r.done && <Button title="Done" quiet onPress={() => void change('done', r.id)} />}
            {/* Snooze only once it has rung, or it would move a time still to come. */}
            {!r.done && (r.dueAt === null || r.repeat !== 'none') && <Button title="Snooze 10 min" quiet onPress={() => void change('snooze', r.id)} />}
            <Button title="Delete" quiet onPress={() => askToConfirm({ title: 'Delete this reminder?', body: r.title, action: 'Delete', onYes: () => void change('delete', r.id) })} />
          </View>
        </Card>
      ))}
    </>
  );
}
