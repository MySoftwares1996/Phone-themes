import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { LauncherKit, type AppNotification } from '../../modules/launcher-kit';
import { Card, INK } from '../components/help/ui';
import { Text, TextInput } from '../design/systemFont';
import { space } from '../design/tokens';
import { AppBadge } from './Entry';
import { whenText } from './logic';
import { controlCenter } from './native';
import { Button, local, Note } from './parts';

const CHAT_APPS = ['com.whatsapp', 'com.whatsapp.w4b', 'org.telegram.messenger', 'com.google.android.apps.messaging', 'org.thoughtcrime.securesms'];
const BANK = /debited|credited|\bbank\b|\bupi\b|a\/c|₹|\brs\.? ?\d/i;
const IMPORTANT = /suspicious|sign[- ]?in|\botp\b|one[- ]time|password|due (today|tomorrow)|missed call|security/i;

export const FILTERS = ['all', 'important', 'bank', 'chats'] as const;
export type NowFilter = (typeof FILTERS)[number];
const FILTER_NAMES: Record<NowFilter, string> = { all: 'All', important: 'Important', bank: 'Bank', chats: 'Chats' };

export function matches(n: AppNotification, filter: NowFilter): boolean {
  const words = `${n.title}\n${n.text}`;
  if (filter === 'important') return IMPORTANT.test(words);
  if (filter === 'bank') return BANK.test(words);
  if (filter === 'chats') return CHAT_APPS.includes(n.packageName) || !!n.actions?.some((a) => a.reply);
  return true;
}

/** Apps in the order of their newest notification. */
export function byApp(items: AppNotification[]): AppNotification[][] {
  const groups = new Map<string, AppNotification[]>();
  for (const n of items) groups.set(n.packageName, [...(groups.get(n.packageName) ?? []), n]);
  return [...groups.values()];
}

/** The sending app's own buttons, an answer typed here where it allows one, and snooze. */
function Actions({ n, onSnoozed }: { n: AppNotification; onSnoozed: () => void }) {
  const [replying, setReplying] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [result, setResult] = useState('');
  const cc = controlCenter;
  if (!cc?.notificationAction) return null;
  const press = (index: number, reply: string) => {
    const done = cc.notificationAction(n.key, index, reply);
    setResult(done ? (reply ? 'Sent' : '') : 'The app did not accept that.');
    if (done) {
      setReplying(null);
      setText('');
    }
  };
  const chip = (key: string | number, title: string, onPress: () => void) => (
    <Pressable key={key} accessibilityRole="button" hitSlop={6} onPress={onPress} style={styles.action}>
      <Text numberOfLines={1} style={styles.actionText}>{title}</Text>
    </Pressable>
  );
  return (
    <>
      <View style={local.actions}>
        {(n.actions ?? []).map((a) => chip(a.index, a.title, () => (a.reply ? setReplying(a.index) : press(a.index, ''))))}
        {n.clearable && chip('snooze', 'Snooze 1 hour', () => cc.snoozeNotification(n.key, 60) && onSnoozed())}
      </View>
      {replying !== null && (
        <>
          <TextInput accessibilityLabel="Your reply" placeholder="Your reply" value={text} onChangeText={setText} style={local.field} />
          <Button title="Send" onPress={() => text.trim() && press(replying, text.trim())} />
        </>
      )}
      {result ? <Note>{result}</Note> : null}
    </>
  );
}

/** What is on the phone at this moment, by app: tap to open, or clear. */
/**
 * Android ignores a request to remove a running service or a pinned reminder, but it does let a notification reader
 * snooze it, which takes it off the phone's panel too. A day, after which it comes back if it is still true.
 */
const PUT_AWAY_MINUTES = 24 * 60;

const CALL = /^(hang ?up|end( call)?|answer|decline)$/i;
const CALL_OR_ALARM = /(incallui|dialer|telecom|deskclock|alarmclock)/i;

/** A call, an alarm or the music that is playing: "Clear all" leaves these; only their own Clear takes them off. */
export function isLive(n: AppNotification, playing: string | undefined): boolean {
  if (n.clearable) return false;
  return n.packageName === playing || CALL_OR_ALARM.test(n.packageName) || !!n.actions?.some((a) => CALL.test(a.title.trim()));
}

export function Now({ items, onOpened, onCount }: { items: AppNotification[]; onOpened: () => void; onCount?: (n: number) => void }) {
  const [access, setAccess] = useState(() => !!LauncherKit?.hasNotificationAccess());
  const [now, setNow] = useState(() => Date.now());
  const [filter, setFilter] = useState<NowFilter>('all');
  const [expanded, setExpanded] = useState<string[]>([]);
  // Cleared here: gone at once, without waiting for the phone to say so.
  const [cleared, setCleared] = useState<string[]>([]);
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
      setAccess(!!LauncherKit?.hasNotificationAccess());
    }, 2000);
    return () => clearInterval(timer);
  }, []);

  const id = (n: AppNotification) => `${n.key} ${n.postTime}`;
  const present = items.filter((n) => !cleared.includes(id(n)));
  const shown = present.filter((n) => matches(n, filter));
  useEffect(() => onCount?.(present.length), [onCount, present.length]);
  const gone = (list: AppNotification[]) => setCleared((before) => [...before, ...list.map(id)]);
  const clear = (list: AppNotification[]) => {
    const removable = list.filter((n) => n.clearable);
    removable.forEach((n) => LauncherKit?.dismissNotification?.(n.key));
    gone(removable);
    // These leave the list when the phone says they have gone: if it refuses, they stay on show.
    list.filter((n) => !n.clearable).forEach((n) => controlCenter?.snoozeNotification?.(n.key, PUT_AWAY_MINUTES));
  };

  // The app whose music is playing this moment.
  const playing = () => {
    const music = LauncherKit?.getNowPlaying?.();
    return music?.playing ? music.packageName : undefined;
  };

  if (!access) {
    return (
      <Card>
        <View style={local.block}>
          <Text style={local.text}>To show your notifications here, turn on “Phone Themes widgets” in Android’s Notification access.</Text>
          <Button title="Open notification access" onPress={() => void LauncherKit?.requestNotificationAccess()} />
        </View>
      </Card>
    );
  }
  return (
    <>
      {present.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.chipRow}>
          {FILTERS.map((f) => {
            const n = present.filter((x) => matches(x, f)).length;
            if (f !== 'all' && n === 0 && filter !== f) return null;
            return (
              <Pressable key={f} accessibilityRole="button" accessibilityState={{ selected: filter === f }} onPress={() => setFilter(f)} style={[styles.chip, filter === f && styles.chipOn]}>
                <Text style={[styles.chipText, filter === f && styles.chipTextOn]}>{`${FILTER_NAMES[f]} ${n}`}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      {shown.length === 0 && <Note>No notifications.</Note>}
      {byApp(shown).map((group) => {
        const app = group[0];
        const open = expanded.includes(app.packageName);
        const name = app.appName ?? app.packageName;
        return (
          <Card key={app.packageName}>
            <View style={styles.group}>
              <View style={styles.head}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${name}, ${group.length}`}
                  accessibilityState={{ expanded: open }}
                  onPress={() => setExpanded(open ? expanded.filter((p) => p !== app.packageName) : [...expanded, app.packageName])}
                  style={[styles.head, styles.words]}
                >
                  <AppBadge packageName={app.packageName} size={22} />
                  <Text numberOfLines={1} style={styles.app}>{name}</Text>
                  <Text style={styles.count}>{group.length}</Text>
                  <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color="#6B6B70" />
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={`Clear ${name}`} hitSlop={8} onPress={() => clear(group)} style={styles.action}>
                  <Text style={styles.actionText}>Clear</Text>
                </Pressable>
              </View>
              {(open ? group : group.slice(0, 1)).map((n) => (
                <View key={id(n)} style={styles.item}>
                  <View style={styles.row}>
                    <Pressable
                      accessibilityRole="button"
                      style={styles.words}
                      onPress={() => {
                        if (LauncherKit?.openNotification?.(n.key)) onOpened();
                      }}
                    >
                      <View style={styles.titleRow}>
                        <Text style={styles.title} numberOfLines={1}>{n.title || name}</Text>
                        <Text style={styles.count}>{whenText(n.postTime, now).replace(/^Today /, '')}</Text>
                      </View>
                      {n.text ? <Text style={styles.text} numberOfLines={open ? 6 : 1}>{n.text}</Text> : null}
                    </Pressable>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Clear ${n.title}`} hitSlop={10} onPress={() => clear([n])}>
                      <Ionicons name="close" size={16} color={INK} />
                    </Pressable>
                  </View>
                  <Actions n={n} onSnoozed={() => gone([n])} />
                </View>
              ))}
            </View>
          </Card>
        );
      })}
      {shown.length > 0 && <Button title="Clear all" quiet onPress={() => clear(shown.filter((n) => !isLive(n, playing())))} />}
      {shown.some((n) => isLive(n, playing())) && <Note>Clear all keeps calls, alarms and the music that is playing.</Note>}
    </>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexGrow: 0 },
  chips: { gap: space.sm },
  chip: { minHeight: 36, justifyContent: 'center', paddingHorizontal: space.md, borderRadius: 18, backgroundColor: '#FFFFFF' },
  chipOn: { backgroundColor: '#000000' },
  chipText: { color: INK, fontSize: 12, fontWeight: '700' },
  chipTextOn: { color: '#FFFFFF' },
  group: { paddingVertical: space.sm, gap: space.xs },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  app: { flex: 1, color: INK, fontSize: 12, fontWeight: '800' },
  count: { color: '#6B6B70', fontSize: 11 },
  item: { gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  words: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { flexShrink: 1, color: INK, fontSize: 13, fontWeight: '700' },
  text: { color: INK, fontSize: 12, lineHeight: 16 },
  action: { minHeight: 30, maxWidth: '100%', justifyContent: 'center', paddingHorizontal: space.md, borderRadius: 15, backgroundColor: '#EDEDF2' },
  actionText: { color: INK, fontSize: 12, fontWeight: '600' },
});
