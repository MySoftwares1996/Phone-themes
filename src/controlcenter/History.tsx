import { useDeferredValue, useMemo, useState } from 'react';
import { ToastAndroid, View } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { SearchBox } from '../components/help/AppList';
import { askChoice, Choice } from '../components/help/choice';
import { Go } from '../components/help/Go';
import { useClosePage, useOpenPage } from '../components/help/nav';
import { OneMoreStep } from '../components/help/service';
import { Card, DIM, Divider, Footer, Heading, Hero, INK, Row, SwitchRow, TINTS } from '../components/help/ui';
import { askToConfirm } from '../confirm';
import { Folding } from '../design/Folding';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';
import { space } from '../design/tokens';
import { themed } from '../pixel/md';
import { noted } from '../support/errorLog';
import { AppBadge } from './AppBadge';
import { changeHistory, correctHistory, loadHistory, saveHistorySettings, useHistory, useHistoryLoading } from './historyStore';
import {
  CATEGORIES, CATEGORY_NAMES, filterHistory, groupByApp, historyStats, KEEP_DAYS, PRIORITY_LABELS, PRIORITY_LEVELS, reminderTime, statistics,
  whenText, type Filter, type HistoryItem,
} from './logic';
import { controlCenter } from './native';

/** What to show: one of the kept views, or today's only. */
const SHOW = ['all', 'today', 'unread', 'pinned', 'important', 'archived'] as const;
type Show = (typeof SHOW)[number];
const SHOW_NAMES: Record<Show, string> = { all: 'Everything', today: 'Today', unread: 'Unread', pinned: 'Pinned', important: 'Important', archived: 'Archived' };
const ANY = ['', ...CATEGORIES] as const;
const ANY_PRIORITY = ['', ...PRIORITY_LEVELS] as const;
const ORDERS = ['newest', 'app'] as const;
/** More rows than this are reached by searching or filtering: the page draws them all at once. */
const PAGE_SIZE = 60;

export const keepsHistory = () => ({
  title: 'Save history',
  subtitle: 'Only on this phone',
  icon: 'time' as const,
  tint: TINTS.violet,
});

/** One saved notification in the list: who and when, what it says. */
function Entry({ item: n, now, onPress }: { item: HistoryItem; now: number; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.entry}>
      <AppBadge packageName={n.packageName} size={38} />
      <View style={styles.words}>
        <View style={styles.head}>
          <Text numberOfLines={1} style={styles.app}>{n.appName}</Text>
          <Text style={styles.when}>{whenText(n.postedAt, now)}</Text>
        </View>
        {!!n.title && <Text numberOfLines={1} style={styles.title}>{n.title}</Text>}
        {!!n.text && <Text numberOfLines={2} style={styles.text}>{n.text}</Text>}
      </View>
      {!n.viewed && <View accessibilityLabel="Unread" style={styles.dot} />}
    </Pressable>
  );
}

/** Settings → Notification Center → Notification history. */
export function History() {
  useHistoryLoading();
  const { items, now, access, stuck, settings } = useHistory();
  const open = useOpenPage();
  const [filters, setFilters] = useState(false);
  const [show, setShow] = useState<Show>('all');
  const [category, setCategory] = useState<Filter['category']>('');
  const [priority, setPriority] = useState<NonNullable<Filter['priority']>>('');
  const [order, setOrder] = useState<(typeof ORDERS)[number]>('newest');
  const [query, setQuery] = useState('');
  // Typing stays quick: the list follows a moment later.
  const wanted = useDeferredValue(query);
  const shown = useMemo(
    () => filterHistory(items, { view: show === 'today' ? 'all' : show, today: show === 'today', category, priority, query: wanted }, now),
    [items, show, category, priority, wanted, now],
  );
  const visible = shown.slice(0, PAGE_SIZE);
  const groups = order === 'app' ? groupByApp(visible) : [{ packageName: '', appName: '', items: visible }];
  const unread = historyStats(items, now).unread;
  const chosen = [show !== 'all' && SHOW_NAMES[show], category && CATEGORY_NAMES[category], priority && PRIORITY_LABELS[priority]].filter(Boolean).join(', ');
  return (
    <>
      <Card icons>
        <SwitchRow
          {...keepsHistory()}
          value={settings.record}
          onValueChange={(record) => {
            saveHistorySettings({ record });
            loadHistory();
          }}
        />
        {settings.record && !access && (
          <OneMoreStep subtitle="Tap, then turn on “Phone Themes widgets” in Android’s notification access" onPress={() => void LauncherKit?.requestNotificationAccess()} />
        )}
      </Card>
      {(settings.record || items.length > 0) && (
        <>
          <SearchBox value={query} onChange={setQuery} label="Search history" />
          <Card>
            <Row
              title="Show"
              value={chosen || 'Everything'}
              onPress={() => setFilters(!filters)}
              chevron
            />
            <Folding open={filters}>
              <Divider />
              <Choice title="Which ones" options={SHOW} value={show} name={(s) => SHOW_NAMES[s]} onChange={setShow} />
              <Divider />
              <Choice title="Kind" options={ANY} value={category} name={(c) => (c ? CATEGORY_NAMES[c] : 'Any')} onChange={setCategory} />
              <Divider />
              <Choice title="Priority" options={ANY_PRIORITY} value={priority} name={(p) => (p ? PRIORITY_LABELS[p] : 'Any')} onChange={setPriority} />
              <Divider />
              <Choice title="Order" options={ORDERS} value={order} name={(o) => (o === 'app' ? 'By app' : 'Newest first')} onChange={setOrder} />
            </Folding>
          </Card>
          {stuck && <Footer>That did not work. Try again.</Footer>}
          {shown.length === 0 ? (
            <Hero icon={items.length ? 'search' : 'time'} tint={TINTS.grey} title={items.length ? 'Nothing found' : 'Nothing saved yet'} note={items.length ? 'Try another word, or show everything.' : 'New notifications will be kept here.'} />
          ) : (
            groups.map((g) => (
              <View key={g.packageName} style={styles.group}>
                {!!g.appName && <Heading>{`${g.appName} · ${g.items.length}`}</Heading>}
                <Card>
                  {g.items.map((n) => (
                    <Entry
                      key={n.id}
                      item={n}
                      now={now}
                      onPress={() => {
                        open('entry', n.id);
                        if (!n.viewed) void changeHistory('read', n.id);
                      }}
                    />
                  ))}
                </Card>
              </View>
            ))
          )}
          {shown.length > PAGE_SIZE && <Footer>{`The newest ${PAGE_SIZE} of ${shown.length}. Search to find older ones.`}</Footer>}
        </>
      )}
      {!settings.record && <Footer>Codes and passwords are hidden before anything is kept.</Footer>}
      <Card>
        {unread > 0 && <Row title="Mark all as read" onPress={() => void changeHistory('readAll')} />}
        <Go page="stats" title="Statistics" />
        <Go page="rules" title="Rules" subtitle="Pin, sort or alert by app and words" />
        <Go page="historyOptions" title="History settings" />
      </Card>
    </>
  );
}

const remindAt = { 'In 1 hour': () => Date.now() + 3_600_000, 'Tomorrow 9 am': () => reminderTime(Date.now(), 1, 9, 0) } as const;
const REMIND = Object.keys(remindAt) as (keyof typeof remindAt)[];

/** One saved notification, with everything that can be done with it. */
export function HistoryEntry({ at }: { at: number }) {
  const { items, now, settings } = useHistory();
  const close = useClosePage();
  // Kept while the page leaves, once it is deleted.
  const found = items.find((x) => x.id === at);
  const [last, setLast] = useState(found);
  if (found && found !== last) setLast(found);
  const n = found ?? last;
  if (!n) return <Hero icon="time" tint={TINTS.grey} title="No longer here" />;
  const never = settings.excluded.includes(n.packageName);
  const remind = (when: number) =>
    controlCenter
      ?.saveReminderAsync(JSON.stringify({ id: 0, title: (n.title || n.text || n.appName).slice(0, 80), note: `From ${n.appName}`, priority: 'normal', repeat: 'none', startAt: when, dueAt: when, done: false }))
      .then(() => ToastAndroid.show(`Reminder set for ${whenText(when, Date.now())}`, ToastAndroid.SHORT))
      .catch(noted('history'));
  return (
    <>
      <Card>
        <View style={styles.whole}>
          <View style={styles.head}>
            <AppBadge packageName={n.packageName} size={30} />
            <Text numberOfLines={1} style={styles.app}>{n.appName}</Text>
            <Text style={styles.when}>{whenText(n.postedAt, now)}</Text>
          </View>
          {!!n.title && <Text selectable style={styles.bigTitle}>{n.title}</Text>}
          {!!n.text && <Text selectable style={styles.bigText}>{n.text}</Text>}
        </View>
      </Card>
      <Card icons>
        <Row title={`Open ${n.appName}`} icon="open" tint={TINTS.blue} onPress={() => controlCenter?.openHistory(n.id)} />
        <Row
          title="Remind me"
          icon="alarm"
          tint={TINTS.orange}
          onPress={() => askChoice({ title: 'Remind me', options: REMIND.map((name) => ({ name })), at: -1, onPick: (i) => void remind(remindAt[REMIND[i]]()) })}
          chevron
        />
        <SwitchRow title="Pinned" icon="pin" tint={TINTS.red} value={n.pinned} onValueChange={(on) => void changeHistory('pin', n.id, on)} />
        <SwitchRow title="Archived" icon="archive" tint={TINTS.violet} value={n.archived} onValueChange={(on) => void changeHistory('archive', n.id, on)} />
      </Card>
      <Card>
        <Choice title="Kind" options={CATEGORIES} value={n.category} name={(c) => CATEGORY_NAMES[c]} onChange={(category) => correctHistory(n.id, { category })} />
        <Choice
          title="Priority"
          options={PRIORITY_LEVELS}
          value={n.priority ?? 'normal'}
          name={(p) => PRIORITY_LABELS[p]}
          onChange={(priority) => {
            // "Important" is saved with the entry itself: take it off too when it is set lower.
            if (priority === 'normal' || priority === 'low') void changeHistory('important', n.id, false);
            correctHistory(n.id, { priority });
          }}
        />
      </Card>
      <Card>
        <SwitchRow
          title="Never save this app"
          value={never}
          onValueChange={(on) => saveHistorySettings({ excluded: on ? [...settings.excluded, n.packageName] : settings.excluded.filter((p) => p !== n.packageName) })}
        />
        <Row
          title="Delete"
          danger
          onPress={() => {
            void changeHistory('delete', n.id);
            close();
          }}
        />
      </Card>
    </>
  );
}

/** Settings → … → History settings: how long, which apps, and away with it. */
export function HistoryOptions() {
  const { items, settings } = useHistory();
  const nameOf = (p: string) => items.find((n) => n.packageName === p)?.appName ?? p;
  return (
    <>
      <Card>
        <Choice
          title="Keep for"
          options={KEEP_DAYS}
          value={settings.retentionDays as (typeof KEEP_DAYS)[number]}
          name={(d) => (d ? `${d} days` : 'Always')}
          onChange={(retentionDays) => {
            saveHistorySettings({ retentionDays });
            loadHistory();
          }}
        />
      </Card>
      <Footer>Pinned ones are kept whatever their age. History is never sent anywhere or backed up.</Footer>
      {settings.excluded.length > 0 && (
        <>
          <Heading>Never saved</Heading>
          <Card>
            {settings.excluded.map((p) => (
              <SwitchRow key={p} title={nameOf(p)} label={`Never save ${nameOf(p)}`} value onValueChange={() => saveHistorySettings({ excluded: settings.excluded.filter((x) => x !== p) })} />
            ))}
          </Card>
        </>
      )}
      <Card>
        <Row
          title="Delete all history"
          danger
          onPress={() => askToConfirm({ title: 'Delete all history?', body: 'Every saved notification is removed, pinned ones too.', action: 'Delete', onYes: () => void changeHistory('clear') })}
        />
      </Card>
    </>
  );
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Settings → … → Statistics: how many, from which apps, of which kinds. */
export function Statistics() {
  const { items, now } = useHistory();
  const s = statistics(items, now);
  const rows = (list: [string, number][]) => (
    <Card>
      {list.map(([name, n]) => (
        <Row key={name} title={name} value={String(n)} />
      ))}
    </Card>
  );
  return (
    <>
      {rows([['Today', s.today], ['Last 7 days', s.week], ['Last 30 days', s.month], ['Important', s.important]])}
      <Heading>Day by day</Heading>
      {rows(s.byDay.map((d) => [DAYS[new Date(d.at).getDay()], d.count]))}
      {s.month > 0 && <Heading>Busiest apps</Heading>}
      {s.month > 0 && rows(s.byApp)}
      {s.month > 0 && <Heading>By kind</Heading>}
      {s.month > 0 && rows(s.byCategory.map(([c, n]) => [CATEGORY_NAMES[c], n]))}
      <Footer>Counted from the newest 500 saved notifications.</Footer>
    </>
  );
}

const styles = themed(() => ({
  group: { gap: space.lg },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 13 },
  words: { flex: 1, minWidth: 0, gap: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  app: { flex: 1, color: DIM, fontSize: 14, fontWeight: '600' },
  when: { color: DIM, fontSize: 13 },
  title: { color: INK, fontSize: 16, fontWeight: '600' },
  text: { color: DIM, fontSize: 14.5, lineHeight: 19 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: TINTS.blue },
  whole: { paddingVertical: 18, gap: 8 },
  bigTitle: { color: INK, fontSize: 20, lineHeight: 26, fontWeight: '700' },
  bigText: { color: INK, fontSize: 16, lineHeight: 23 },
}));
