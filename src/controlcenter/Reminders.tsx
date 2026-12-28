import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, PermissionsAndroid, Platform, View } from 'react-native';

import { Choice } from '../components/help/choice';
import { Wheel, Wheels } from '../components/help/Wheel';
import { useClosePage, useOpenPage } from '../components/help/nav';
import { OneMoreStep } from '../components/help/service';
import { ACCENT, Card, DIM, Footer, Heading, Hero, INK, Row, styles as ui, TINTS } from '../components/help/ui';
import { askToConfirm } from '../confirm';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { Text, TextInput } from '../design/systemFont';
import { themed } from '../pixel/md';
import { noted } from '../support/errorLog';
import { canSaveReminder, PRIORITIES, reminderSave, reminderShown, reminderTime, REPEATS, whenText, type Reminder, type ReminderWhen } from './logic';
import { controlCenter, getReminders } from './native';
import { Button } from './parts';

const REPEAT_NAMES = { none: 'Never', daily: 'Every day', weekly: 'Every week', monthly: 'Every month' };
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const PRIORITY_NAMES = { low: 'Low', normal: 'Normal', high: 'High' };

/** The reminders, once for the list and the page of one of them. */
let kept: Reminder[] = [];
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
const load = () =>
  getReminders()
    .then((items) => {
      kept = items;
      listeners.forEach((l) => l());
    })
    .catch(noted('reminders'));
const useReminders = () => useSyncExternalStore(subscribe, () => kept);

const askToDelete = (r: Reminder, done?: () => void) =>
  askToConfirm({ title: 'Delete this reminder?', body: r.title, action: 'Delete', onYes: () => void controlCenter?.changeReminderAsync('delete', r.id).then(load).then(done).catch(noted('reminders')) });

/** Settings → Notification Center → Reminders. */
export function Reminders() {
  const cc = controlCenter!;
  const items = useReminders();
  const open = useOpenPage();
  const [now, setNow] = useState(() => Date.now());
  const [access, setAccess] = useState(() => cc.reminderAccess());
  // Done that did not go through is said, not only logged.
  const [stuck, setStuck] = useState(false);
  const look = useCallback(() => {
    setNow(Date.now());
    setAccess(cc.reminderAccess());
    void load();
  }, [cc]);
  useEffect(() => {
    const first = setTimeout(look, 0);
    const timer = setInterval(() => AppState.currentState !== 'background' && look(), 15_000);
    const front = AppState.addEventListener('change', (s) => s === 'active' && look());
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      front.remove();
    };
  }, [look]);

  const allow = async () => {
    if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
      const answer = await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS');
      // Refused for good: only the app's info page can change it now.
      if (answer !== 'granted') cc.openPage('appInfo');
    }
    look();
  };
  const done = (r: Reminder) => {
    setStuck(false);
    cc.changeReminderAsync('done', r.id).then(load).catch((e: unknown) => {
      noted('reminders')(e);
      setStuck(true);
    });
  };

  const sorted = [...items].sort((a, b) => Number(a.done) - Number(b.done) || (a.dueAt ?? a.startAt) - (b.dueAt ?? b.startAt));
  const when = (r: Reminder) =>
    [
      r.done ? 'Done' : r.dueAt === null ? `Rang ${whenText(r.startAt, now)}` : whenText(r.dueAt, now),
      r.repeat !== 'none' && REPEAT_NAMES[r.repeat],
      r.priority === 'high' && 'High priority',
    ].filter(Boolean).join(' · ');
  return (
    <>
      <Card icons>
        <Row title="New reminder" icon="add" tint={TINTS.green} onPress={() => open('reminder', 0)} chevron />
        {!access.notify && <OneMoreStep subtitle="Tap to allow notifications, or no reminder can ring" onPress={() => void allow()} />}
      </Card>
      {sorted.length > 0 && (
        <Card icons>
          {sorted.map((r) => (
            <Row
              key={r.id}
              title={r.title}
              subtitle={when(r)}
              // The round tick marks it done from the list, as in an iPhone's Reminders.
              left={
                <Pressable accessibilityRole="checkbox" accessibilityLabel={`Done: ${r.title}`} accessibilityState={{ checked: r.done }} disabled={r.done} hitSlop={12} onPress={() => done(r)}>
                  <Ionicons name={r.done ? 'checkmark-circle' : 'ellipse-outline'} size={32} color={r.done ? ACCENT : DIM} />
                </Pressable>
              }
              onPress={() => open('reminder', r.id)}
              chevron
            />
          ))}
        </Card>
      )}
      {stuck && <Footer>That did not work. Try again.</Footer>}
      {!access.exact && <Footer>This phone has not allowed exact alarms, so a reminder may ring a few minutes late.</Footer>}
      {sorted.length > 0 ? (
        <Footer>Tap the circle when it is done.</Footer>
      ) : (
        <Hero icon="alarm" tint={TINTS.blue} title="No reminders" note="On an Oppo phone, allow auto-start for Phone Themes so that they ring on time." />
      )}
    </>
  );
}

/** "Today", "Tomorrow", then "Wed 30 Dec". */
const dayName = (days: number, now: number) => {
  if (days < 2) return days ? 'Tomorrow' : 'Today';
  const d = new Date(reminderTime(now, days, 12, 0));
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
};
const ringsAt = (at: number, now: number) => {
  const text = whenText(at, now);
  return `Rings ${text[0].toLowerCase()}${text.slice(1)}`;
};

type Draft = Pick<Reminder, 'title' | 'note' | 'priority' | 'repeat'> & ReminderWhen;

/** One reminder: what, when and how often. 0 is a new one, an hour from now on the next five minutes. */
export function ReminderPage({ at }: { at: number }) {
  const cc = controlCenter!;
  const close = useClosePage();
  const items = useReminders();
  const [now] = useState(() => Date.now());
  // As it was when the page opened: what is on the phone may change underneath.
  const [from] = useState<Reminder | null>(() => items.find((r) => r.id === at) ?? null);
  const [opened] = useState(() => reminderShown(from, now));
  const [draft, setDraft] = useState<Draft>(() => ({ title: from?.title ?? '', note: from?.note ?? '', priority: from?.priority ?? 'normal', repeat: from?.repeat ?? 'none', ...opened }));
  const [failed, setFailed] = useState('');
  const saving = useRef(false);
  // Two wheels may come to rest at once: each changes its own part of what is there then.
  const set = (patch: Partial<Draft>) => setDraft((was) => ({ ...was, ...patch }));
  // Every five minutes, and the reminder's own minute when it is another one.
  const [minutes] = useState(() => [...new Set([...Array.from({ length: 12 }, (_, i) => i * 5), opened.minute])].sort((x, y) => x - y));
  const { startAt, dueAt } = reminderSave(from, draft, opened, draft.repeat, now);
  const ok = canSaveReminder(draft.title, dueAt, draft.repeat, now);

  const save = () => {
    if (saving.current) return;
    saving.current = true;
    setFailed('');
    const reminder: Reminder = { id: from?.id ?? 0, title: draft.title.trim(), note: draft.note.trim(), priority: draft.priority, repeat: draft.repeat, startAt, dueAt, done: false };
    // Left open until it is saved, so that a failure does not lose the words.
    cc.saveReminderAsync(JSON.stringify(reminder))
      .then(() => {
        close();
        void load();
      })
      .catch((e: unknown) => {
        noted('reminders')(e);
        setFailed('The reminder could not be saved. Try again.');
      })
      .finally(() => {
        saving.current = false;
      });
  };
  const act = (action: string) =>
    cc.changeReminderAsync(action, from!.id).then(load).then(close).catch((e: unknown) => {
      noted('reminders')(e);
      setFailed('That did not work. Try again.');
    });

  return (
    <>
      <Card>
        <TextInput accessibilityLabel="Reminder" value={draft.title} onChangeText={(title) => set({ title })} placeholder="Remind me to…" placeholderTextColor={DIM} style={styles.title} />
        <TextInput accessibilityLabel="Note" value={draft.note} onChangeText={(note) => set({ note })} placeholder="Note (optional)" placeholderTextColor={DIM} style={styles.note} multiline />
      </Card>
      <Heading>When</Heading>
      <Card>
        <Wheels>
          <Wheel label="Day" wide count={Math.max(366, draft.days + 1)} at={draft.days} show={(d) => dayName(d, now)} onChange={(days) => set({ days })} />
          <Wheel label="Hour" count={12} at={draft.hour % 12} show={(h) => String(h || 12)} onChange={(h) => set({ hour: h + (draft.hour < 12 ? 0 : 12) })} />
          <Wheel label="Minute" count={minutes.length} at={minutes.indexOf(draft.minute)} show={(i) => String(minutes[i]).padStart(2, '0')} onChange={(i) => set({ minute: minutes[i] })} />
          <Wheel label="Morning or afternoon" count={2} at={draft.hour < 12 ? 0 : 1} show={(i) => (i ? 'pm' : 'am')} onChange={(i) => set({ hour: (draft.hour % 12) + i * 12 })} />
        </Wheels>
        <Choice title="Repeat" options={REPEATS} value={draft.repeat} name={(v) => REPEAT_NAMES[v]} onChange={(repeat) => set({ repeat })} />
        <Choice title="Priority" options={PRIORITIES} value={draft.priority} name={(v) => PRIORITY_NAMES[v]} onChange={(priority) => set({ priority })} />
      </Card>
      <View style={styles.foot}>
        <Text style={ui.rowSubtitle}>{failed || (ok ? ringsAt(dueAt, now) : draft.title.trim() ? 'Choose a time still to come.' : 'Type what to remind you of.')}</Text>
      </View>
      <Button title="Save" disabled={!ok} onPress={save} />
      {from && (
        <Card>
          {!from.done && <Row title="Mark as done" onPress={() => void act('done')} />}
          {/* Snooze only once it has rung, or it would move a time still to come. */}
          {!from.done && (from.dueAt === null || from.repeat !== 'none') && <Row title="Snooze 10 min" onPress={() => void act('snooze')} />}
          <Row title="Delete reminder" danger onPress={() => askToDelete(from, close)} />
        </Card>
      )}
    </>
  );
}

const styles = themed(() => ({
  title: { color: INK, fontSize: 18, fontWeight: '600', paddingVertical: 16 },
  note: { color: INK, fontSize: 16, minHeight: 52, paddingVertical: 14 },
  foot: { alignItems: 'center', marginTop: -4 },
}));
