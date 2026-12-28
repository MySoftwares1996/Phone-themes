import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import { Chips } from '../components/help/homeScreen';
import { Card, Heading, Row } from '../components/help/ui';
import { Toggle } from '../components/Toggle';
import { useBackLayer } from '../backStack';
import { askToConfirm } from '../confirm';
import { Text, TextInput } from '../design/systemFont';
import { space } from '../design/tokens';
import { LauncherKit } from '../../modules/launcher-kit';
import { noted } from '../support/errorLog';
import {
  CATEGORIES, CATEGORY_NAMES, decorate, filterHistory, groupByApp, historyStats, KEEP_DAYS, PRIORITY_LABELS, PRIORITY_LEVELS,
  readCcSettings, readOverrides, reminderTime, setOverride, VIEWS, whenText, type CcSettings, type Filter, type HistoryItem, type Override,
} from './logic';
import { controlCenter, readSaved, writeSaved } from './native';
import { Button, local, Note, Pills } from './parts';
import { Rules } from './Rules';
import { Statistics } from './Statistics';
import { Entry } from './Entry';

type Cc = NonNullable<typeof controlCenter>;

const VIEW_NAMES = { all: 'All', unread: 'Unread', pinned: 'Pinned', important: 'Important', archived: 'Archived' };
const ANY = ['', ...CATEGORIES] as const;
const ANY_PRIORITY = ['', ...PRIORITY_LEVELS] as const;
const ORDERS = ['newest', 'app'] as const;
const DAYS = [false, true] as const;
/** More rows than this are reached by searching or filtering: the page draws them all at once. */
const PAGE_SIZE = 60;

export function History({ cc }: { cc: Cc }) {
  const [settings, setSettings] = useState(() => readCcSettings(readSaved('settings')));
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [filter, setFilter] = useState<Filter>({ view: 'all', category: '', priority: '', today: false, query: '' });
  const [openId, setOpenId] = useState<number | null>(null);
  const [page, setPage] = useState<'list' | 'rules' | 'privacy' | 'stats'>('list');
  const [order, setOrder] = useState<(typeof ORDERS)[number]>('newest');
  const [overrides, setOverrides] = useState(() => readOverrides(readSaved('overrides')));
  const [reminded, setReminded] = useState('');
  const [filters, setFilters] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [access, setAccess] = useState(() => !!LauncherKit?.hasNotificationAccess());
  useBackLayer(page !== 'list', () => setPage('list'));

  const save = (patch: Partial<CcSettings>) => {
    const next = { ...readCcSettings(readSaved('settings')), ...patch };
    writeSaved('settings', next);
    setSettings(next);
  };

  const load = useCallback(() => {
    setNow(Date.now());
    setAccess(!!LauncherKit?.hasNotificationAccess());
    cc.getHistoryAsync().then(setItems).catch(noted('history'));
  }, [cc]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    // Also after a new notification (it is saved a moment later) and on coming back from Android's Settings.
    let later: ReturnType<typeof setTimeout> | undefined;
    const posted = LauncherKit?.addListener('onNotificationsChanged', () => {
      clearTimeout(later);
      later = setTimeout(load, 500);
    });
    const front = AppState.addEventListener('change', (s) => s === 'active' && load());
    return () => {
      clearTimeout(first);
      clearTimeout(later);
      posted?.remove();
      front.remove();
    };
  }, [load]);

  // A change that did not go through is said, not only logged.
  const [stuck, setStuck] = useState(false);
  const change = (action: string, id = 0, on = false) => {
    setStuck(false);
    return cc.changeHistoryAsync(action, id, on).then(load).catch((e: unknown) => {
      noted('history')(e);
      setStuck(true);
    });
  };

  const correct = (id: number, patch: Override) => {
    const next = setOverride(readOverrides(readSaved('overrides')), id, patch);
    writeSaved('overrides', next);
    setOverrides(next);
  };
  const remind = (n: HistoryItem, at: number) => {
    const title = (n.title || n.text || n.appName).slice(0, 80);
    const note = `From ${n.appName}`;
    cc.saveReminderAsync(JSON.stringify({ id: 0, title, note, priority: 'normal', repeat: 'none', startAt: at, dueAt: at, done: false }))
      .then(() => setReminded(`Reminder set for ${whenText(at, Date.now())}`))
      .catch(noted('history'));
  };
  const all = useMemo(() => decorate(items, overrides), [items, overrides]);
  // Typing stays quick: the list follows a moment later.
  const wanted = useDeferredValue(filter);
  const shown = useMemo(() => filterHistory(all, wanted, now), [all, wanted, now]);
  const stats = useMemo(() => historyStats(all, now), [all, now]);

  if (page === 'rules') return <Rules apps={items} onClose={() => setPage('list')} />;
  if (page === 'stats') return <Statistics items={all} now={now} onClose={() => setPage('list')} />;
  if (page === 'privacy') {
    const appName = (p: string) => items.find((n) => n.packageName === p)?.appName ?? p;
    return (
      <>
        <Card>
          <Row title="Save history" right={<Toggle label="Save history" value={settings.record} onValueChange={(record) => save({ record })} />} />
          <View style={local.block}>
            <Text style={local.text}>Keep it for</Text>
            <Chips options={KEEP_DAYS} value={settings.retentionDays as (typeof KEEP_DAYS)[number]} onChange={(retentionDays) => { save({ retentionDays }); load(); }} label={(d) => (d ? `${d} days` : 'Always')} />
          </View>
        </Card>
        <Note>History stays on this phone and is not backed up. One-time codes, passwords and long card or account numbers are hidden before saving. Pinned ones are kept whatever their age.</Note>
        {settings.excluded.length > 0 && (
          <>
            <Heading>Never saved from</Heading>
            <Card>
              {settings.excluded.map((p) => (
                <Row key={p} title={appName(p)} value="Allow again" onPress={() => save({ excluded: settings.excluded.filter((x) => x !== p) })} />
              ))}
            </Card>
          </>
        )}
        <Button
          title="Delete all history"
          quiet
          onPress={() => askToConfirm({ title: 'Delete all history?', body: 'Every saved notification is removed, pinned ones too.', action: 'Delete', onYes: () => void change('clear') })}
        />
        <Button title="Done" onPress={() => setPage('list')} />
      </>
    );
  }

  const visible = shown.slice(0, PAGE_SIZE);
  const groups = order === 'app' ? groupByApp(visible) : [{ packageName: '', appName: '', items: visible }];

  const entry = (n: HistoryItem) => (
    <View key={n.id}>
      <Entry
        packageName={n.packageName}
        head={`${n.viewed ? '' : '● '}${n.pinned ? '📌 ' : ''}${n.priority === 'critical' ? '❗ ' : n.important ? '★ ' : ''}${n.appName} · ${whenText(n.postedAt, now)}`}
        title={n.title}
        text={n.text}
        open={openId === n.id}
        onPress={() => {
          setReminded('');
          setOpenId(openId === n.id ? null : n.id);
          if (!n.viewed) void change('read', n.id);
        }}
      />
      {openId === n.id && (
        <View style={local.block}>
          <View style={local.actions}>
            <Button title="Open" onPress={() => cc.openHistory(n.id)} />
            <Button title={n.pinned ? 'Unpin' : 'Pin'} quiet onPress={() => void change('pin', n.id, !n.pinned)} />
            <Button title={n.archived ? 'Unarchive' : 'Archive'} quiet onPress={() => void change('archive', n.id, !n.archived)} />
            <Button title="Delete" quiet onPress={() => void change('delete', n.id)} />
          </View>
          <Text style={local.text}>Remind me</Text>
          <View style={local.actions}>
            <Button title="In 1 hour" quiet onPress={() => remind(n, Date.now() + 3_600_000)} />
            <Button title="Tomorrow 9 am" quiet onPress={() => remind(n, reminderTime(Date.now(), 1, 9, 0))} />
          </View>
          {reminded ? <Note>{reminded}</Note> : null}
          <Text style={local.text}>Kind</Text>
          <Pills options={CATEGORIES} value={n.category} onChange={(category) => correct(n.id, { category })} label={(c) => CATEGORY_NAMES[c]} />
          <Text style={local.text}>Priority</Text>
          <Pills
            options={PRIORITY_LEVELS}
            value={n.priority ?? 'normal'}
            onChange={(priority) => {
              // "Important" is saved with the entry itself: take it off too when it is set lower.
              if (priority === 'normal' || priority === 'low') void change('important', n.id, false);
              correct(n.id, { priority });
            }}
            label={(p) => PRIORITY_LABELS[p]}
          />
          {settings.excluded.includes(n.packageName) ? (
            <Note>{`${n.appName} is not saved any more. History settings can allow it again.`}</Note>
          ) : (
            <Button title="Never save this app" quiet onPress={() => save({ excluded: [...new Set([...settings.excluded, n.packageName])] })} />
          )}
        </View>
      )}
    </View>
  );
  return (
    <>
      {!access && (
        <Card>
          <View style={local.block}>
            <Text style={local.text}>To save notifications, turn on “Phone Themes widgets” in Android’s Notification access. It is the same switch the widgets use. If it is greyed out, open the app’s info page, tap the three dots and allow restricted settings.</Text>
            <Button title="Open notification access" onPress={() => void LauncherKit?.requestNotificationAccess()} />
          </View>
        </Card>
      )}
      {!settings.record && (
        <Card>
          <View style={local.block}>
            <Text style={local.text}>Keep a history of your notifications on this phone? Nothing is sent anywhere, and codes and passwords are hidden before saving.</Text>
            <Button title="Start saving" onPress={() => { save({ record: true }); load(); }} />
          </View>
        </Card>
      )}
      <View style={styles.figures}>
        {([['Today', stats.today], ['Unread', stats.unread], ['Important', stats.important]] as const).map(([name, count]) => (
          <View key={name} accessible accessibilityLabel={`${name}: ${count}`} style={styles.figure}>
            <Card>
              <Row title={String(count)} subtitle={name} />
            </Card>
          </View>
        ))}
      </View>
      <TextInput accessibilityLabel="Search history" value={filter.query} onChangeText={(query) => setFilter({ ...filter, query })} placeholder="Search" style={local.field} />
      <Pills options={VIEWS} value={filter.view} onChange={(view) => setFilter({ ...filter, view })} label={(v) => VIEW_NAMES[v]} />
      <Card>
        <Row title="Filters" subtitle="Kind, priority, today, by app" onPress={() => setFilters(!filters)} chevron />
      </Card>
      {filters && (
        <>
          <Heading>Kind</Heading>
          <Pills options={ANY} value={filter.category} onChange={(category) => setFilter({ ...filter, category })} label={(c) => (c ? CATEGORY_NAMES[c] : 'Any kind')} />
          <Heading>Priority</Heading>
          <Pills options={ANY_PRIORITY} value={filter.priority ?? ''} onChange={(priority) => setFilter({ ...filter, priority })} label={(p) => (p ? PRIORITY_LABELS[p] : 'Any')} />
          <Chips options={DAYS.map(String)} value={String(filter.today)} onChange={(t) => setFilter({ ...filter, today: t === 'true' })} label={(t) => (t === 'true' ? 'Today only' : 'Any day')} />
          <Chips options={ORDERS} value={order} onChange={setOrder} label={(o) => (o === 'app' ? 'By app' : 'Newest first')} />
        </>
      )}
      {stuck && <Note>That did not work. Try again.</Note>}
      {shown.length === 0 ? (
        <Note>Nothing to show.</Note>
      ) : (
        groups.map((g) => (
          <View key={g.packageName} style={styles.group}>
            {g.appName ? <Heading>{`${g.appName} (${g.items.length})`}</Heading> : null}
            <Card>{g.items.map(entry)}</Card>
          </View>
        ))
      )}
      {shown.length > PAGE_SIZE && <Note>{`Showing the newest ${PAGE_SIZE} of ${shown.length}. Search or filter to find older ones.`}</Note>}
      {stats.unread > 0 && <Button title="Mark all as read" quiet onPress={() => void change('readAll')} />}
      <Card>
        <Row title="Statistics" subtitle="Daily, weekly and monthly counts" onPress={() => setPage('stats')} chevron />
        <Row title="Rules" subtitle="Mark, sort or alert by app and words" onPress={() => setPage('rules')} chevron />
        <Row title="History settings" subtitle="Privacy, how long, delete" onPress={() => setPage('privacy')} chevron />
      </Card>
    </>
  );
}

const styles = StyleSheet.create({ group: { gap: space.md }, figures: { flexDirection: 'row', gap: space.sm }, figure: { flex: 1 } });
