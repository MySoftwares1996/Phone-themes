import { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, View } from 'react-native';

import { Chips } from '../components/help/homeScreen';
import { Card, Heading, Row } from '../components/help/ui';
import { Toggle } from '../components/Toggle';
import { useBackLayer } from '../backStack';
import { askToConfirm } from '../confirm';
import { Text, TextInput } from '../design/systemFont';
import { LauncherKit } from '../../modules/launcher-kit';
import { noted } from '../support/errorLog';
import {
  CATEGORIES, CATEGORY_NAMES, filterHistory, historyStats, KEEP_DAYS, readCcSettings, VIEWS, whenText,
  type CcSettings, type Filter, type HistoryItem,
} from './logic';
import { controlCenter, readSaved, writeSaved } from './native';
import { Button, local, Note } from './parts';
import { Rules } from './Rules';

type Cc = NonNullable<typeof controlCenter>;

const VIEW_NAMES = { all: 'All', unread: 'Unread', pinned: 'Pinned', important: 'Important', archived: 'Archived' };
const ANY = ['', ...CATEGORIES] as const;
const DAYS = [false, true] as const;
/** More rows than this are reached by searching or filtering: the page draws them all at once. */
const PAGE_SIZE = 60;

export function History({ cc }: { cc: Cc }) {
  const [settings, setSettings] = useState(() => readCcSettings(readSaved('settings')));
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [filter, setFilter] = useState<Filter>({ view: 'all', category: '', today: false, query: '' });
  const [openId, setOpenId] = useState<number | null>(null);
  const [page, setPage] = useState<'list' | 'rules' | 'privacy'>('list');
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

  const change = (action: string, id = 0, on = false) => cc.changeHistoryAsync(action, id, on).then(load).catch(noted('history'));

  if (page === 'rules') return <Rules apps={items} onClose={() => setPage('list')} />;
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

  const shown = filterHistory(items, filter, now);
  const stats = historyStats(items, now);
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
      <Note>{`Today ${stats.today} · Unread ${stats.unread} · Important ${stats.important}`}</Note>
      <TextInput accessibilityLabel="Search history" value={filter.query} onChangeText={(query) => setFilter({ ...filter, query })} placeholder="Search" style={local.field} />
      <Chips options={VIEWS} value={filter.view} onChange={(view) => setFilter({ ...filter, view })} label={(v) => VIEW_NAMES[v]} />
      <Chips options={ANY} value={filter.category} onChange={(category) => setFilter({ ...filter, category })} label={(c) => (c ? CATEGORY_NAMES[c] : 'Any kind')} />
      <Chips options={DAYS.map(String)} value={String(filter.today)} onChange={(t) => setFilter({ ...filter, today: t === 'true' })} label={(t) => (t === 'true' ? 'Today only' : 'Any day')} />
      {shown.length === 0 ? (
        <Note>Nothing to show.</Note>
      ) : (
        <Card>
          {shown.slice(0, PAGE_SIZE).map((n) => (
            <View key={n.id}>
              <Pressable accessibilityRole="button" onPress={() => { setOpenId(openId === n.id ? null : n.id); if (!n.viewed) void change('read', n.id); }} style={local.block}>
                <Text style={local.text} numberOfLines={1}>{`${n.viewed ? '' : '● '}${n.pinned ? '📌 ' : ''}${n.important ? '★ ' : ''}${n.appName} · ${whenText(n.postedAt, now)}`}</Text>
                {n.title ? <Text style={local.text} numberOfLines={openId === n.id ? undefined : 1}>{n.title}</Text> : null}
                {n.text ? <Text style={local.text} numberOfLines={openId === n.id ? undefined : 2}>{n.text}</Text> : null}
              </Pressable>
              {openId === n.id && (
                <View style={[local.actions, local.block]}>
                  <Button title="Open" onPress={() => cc.openHistory(n.id)} />
                  <Button title={n.pinned ? 'Unpin' : 'Pin'} quiet onPress={() => void change('pin', n.id, !n.pinned)} />
                  <Button title={n.important ? 'Not important' : 'Important'} quiet onPress={() => void change('important', n.id, !n.important)} />
                  <Button title={n.archived ? 'Unarchive' : 'Archive'} quiet onPress={() => void change('archive', n.id, !n.archived)} />
                  <Button title="Delete" quiet onPress={() => void change('delete', n.id)} />
                  <Button title="Never save this app" quiet onPress={() => save({ excluded: [...new Set([...settings.excluded, n.packageName])] })} />
                </View>
              )}
            </View>
          ))}
        </Card>
      )}
      {shown.length > PAGE_SIZE && <Note>{`Showing the newest ${PAGE_SIZE} of ${shown.length}. Search or filter to find older ones.`}</Note>}
      {stats.unread > 0 && <Button title="Mark all as read" quiet onPress={() => void change('readAll')} />}
      <Card>
        <Row title="Rules" subtitle="Mark, sort or alert by app and words" onPress={() => setPage('rules')} chevron />
        <Row title="History settings" subtitle="Privacy, how long, delete" onPress={() => setPage('privacy')} chevron />
      </Card>
    </>
  );
}
