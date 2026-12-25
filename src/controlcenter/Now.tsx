import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SoftPressable as Pressable } from '../design/SoftPressable';
import { LauncherKit, type AppNotification } from '../../modules/launcher-kit';
import { Card } from '../components/help/ui';
import { Text, TextInput } from '../design/systemFont';
import { space } from '../design/tokens';
import { AppBadge } from './Entry';
import { glass, readGlass } from './glass';
import { HoldPopup, PopupLabel, PopupLink } from './HoldPopup';
import { ago } from './logic';
import { muteApp, unmuteApp, useMutedApps } from './muted';
import { controlCenter, readSaved } from './native';
import { Button, local } from './parts';
import { Soft } from './Soft';
import { SwipeAway } from './SwipeAway';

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
      {result ? <Text style={styles.faint}>{result}</Text> : null}
    </>
  );
}

/** What is on the phone at this moment, by app: tap to open, swipe to the side to clear. */
/**
 * Android ignores a request to remove a running service or a pinned reminder, but it does let a notification reader
 * snooze it, which takes it off the phone's panel too. A day, after which it comes back if it is still true.
 */
const PUT_AWAY_MINUTES = 24 * 60;

const CALL = /^(hang ?up|end( call)?|answer|decline)$/i;
const CALL_OR_ALARM = /(incallui|dialer|telecom|deskclock|alarmclock)/i;

/** A call, an alarm or the music that is playing: "Clear all" leaves these; only a swipe of their own takes them off. */
export function isLive(n: AppNotification, playing: string | undefined): boolean {
  if (n.clearable) return false;
  return n.packageName === playing || CALL_OR_ALARM.test(n.packageName) || !!n.actions?.some((a) => CALL.test(a.title.trim()));
}

export function Now({ items, onOpened, onHistory }: { items: AppNotification[]; onOpened: () => void; onHistory?: () => void }) {
  const [access, setAccess] = useState(() => !!LauncherKit?.hasNotificationAccess());
  const [now, setNow] = useState(() => Date.now());
  // The same glass as Control Center, at the strength chosen there.
  const [pane] = useState(() => glass(readGlass(readSaved('glass'))));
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
  const muted = useMutedApps();
  const shown = items.filter((n) => !cleared.includes(id(n)) && !muted.some((m) => m.packageName === n.packageName));
  // The notification being held, or 'blocked' for the list of blocked apps.
  const [held, setHeld] = useState<AppNotification | 'blocked' | null>(null);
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

  const date = new Date(now);
  const clearable = shown.filter((n) => !isLive(n, playing()));
  const clock = (
    <View style={styles.clock}>
      <Text style={styles.date}>{date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'long' }).replace(',', '')}</Text>
      <Text style={styles.time} numberOfLines={1} adjustsFontSizeToFit>
        {date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }).replace(/\s?[ap]\.?m\.?$/i, '')}
      </Text>
    </View>
  );
  const heading = (
    <View style={styles.bar}>
      <Text accessibilityRole="header" numberOfLines={1} style={styles.heading}>Notification Center</Text>
      {access && clearable.length > 0 && (
        <Soft accessibilityRole="button" accessibilityLabel="Clear all" hitSlop={8} onPress={() => clear(clearable)} style={[styles.clearAll, pane]}>
          <Text style={styles.actionText}>Clear all</Text>
        </Soft>
      )}
    </View>
  );

  /** One app's card. Touch and hold, or tap the stack under it, for its buttons and the rest. */
  const card = (group: AppNotification[]) => {
    const app = group[0];
    const open = expanded.includes(app.packageName);
    const name = app.appName ?? app.packageName;
    const toggle = () => setExpanded(open ? expanded.filter((p) => p !== app.packageName) : [...expanded, app.packageName]);
    // One card on show (closed, or the app's only one) slides as a whole; opened with several, each slides alone.
    const solo = !open || group.length === 1;
    const entry = (n: AppNotification) => (
      <View style={styles.item}>
        <View style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Touch and hold for more, swipe sideways to clear"
            accessibilityActions={[{ name: 'clear', label: 'Clear' }]}
            onAccessibilityAction={(e) => e.nativeEvent.actionName === 'clear' && clear(solo ? group : [n])}
            style={[styles.row, styles.press]}
            onPress={() => {
              if (LauncherKit?.openNotification?.(n.key)) onOpened();
            }}
            onLongPress={() => setHeld(n)}
          >
            <AppBadge packageName={app.packageName} size={38} />
            <View style={styles.words}>
              <View style={styles.titleRow}>
                <Text style={styles.title} numberOfLines={1}>{n.title || name}</Text>
                <Text style={styles.faint}>{ago(n.postTime, now)}</Text>
              </View>
              {/* Closed, the lines run on, so a short first one ("Hi,") does not use up the room. */}
              {n.text ? <Text style={styles.text} numberOfLines={open ? undefined : 2}>{open ? n.text : n.text.replace(/\s*\n\s*/g, ' ')}</Text> : null}
            </View>
          </Pressable>
          {/* The arrow opens the whole message and its buttons; tapping the words still opens the app. */}
          <Soft accessibilityRole="button" accessibilityLabel={`${open ? 'Hide' : 'Show'} details of ${n.title || name}`} accessibilityState={{ expanded: open }} hitSlop={10} onPress={toggle} style={styles.arrow}>
            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color="#FFFFFF" />
          </Soft>
        </View>
        {open && <Actions n={n} onSnoozed={() => gone([n])} />}
      </View>
    );
    const box = (
      <View style={[styles.card, pane]}>
        {solo
          ? entry(app)
          : group.map((n) => (
              <SwipeAway key={id(n)} onClear={() => clear([n])}>
                {entry(n)}
              </SwipeAway>
            ))}
          {open && group.length > 1 && (
            <Soft accessibilityRole="button" accessibilityLabel={`Clear ${name}`} onPress={() => clear(group)} style={styles.action}>
              <Text style={styles.actionText}>{`Clear all from ${name}`}</Text>
            </Soft>
          )}
      </View>
    );
    return (
      <View key={app.packageName}>
        {solo ? (
          <SwipeAway key={id(app)} onClear={() => clear(group)}>
            {box}
          </SwipeAway>
        ) : (
          box
        )}
        {/* The edges of the ones underneath, as a stack of cards shows them. */}
        {!open && group.length > 1 && (
          <Pressable accessibilityRole="button" accessibilityLabel={`${name}, ${group.length}`} hitSlop={8} onPress={toggle}>
            <View style={[styles.under, pane, styles.underEdge]} />
            {group.length > 2 && <View style={[styles.under, pane, styles.underEdge, styles.underTwo]} />}
          </Pressable>
        )}
      </View>
    );
  };

  const popup =
    held === 'blocked' ? (
      <HoldPopup title="Blocked apps" onClose={() => setHeld(null)}>
        {muted.length === 0 && <PopupLabel>None.</PopupLabel>}
        {muted.map((m) => (
          <PopupLink key={m.packageName} title={`Show ${m.name} again`} onPress={() => unmuteApp(m.packageName)} />
        ))}
      </HoldPopup>
    ) : held ? (
      <HoldPopup title={held.title || held.appName || 'Notification'} onClose={() => setHeld(null)}>
        {held.clearable && !!controlCenter?.snoozeNotification && (
          <PopupLink
            title="Snooze 1 hour"
            onPress={() => {
              if (controlCenter?.snoozeNotification?.(held.key, 60)) gone([held]);
              setHeld(null);
            }}
          />
        )}
        <PopupLink
          title={`Block ${held.appName || 'this app'} here`}
          onPress={() => {
            muteApp(held.packageName, held.appName || held.packageName);
            setHeld(null);
          }}
        />
        <PopupLabel>Blocked apps are left out of the Notification Center and lock screen. Their notifications stay on the phone.</PopupLabel>
      </HoldPopup>
    ) : null;

  if (!access) {
    return (
      <View style={styles.page}>
        {clock}
        {heading}
        <Card>
          <View style={local.block}>
            <Text style={local.text}>To show your notifications here, turn on “Phone Themes widgets” in Android’s Notification access.</Text>
            <Button title="Open notification access" onPress={() => void LauncherKit?.requestNotificationAccess()} />
          </View>
        </Card>
      </View>
    );
  }
  return (
    <View style={styles.page}>
      {clock}
      {heading}
      {shown.length === 0 && <Text style={styles.empty}>No notifications.</Text>}
      {byApp(shown).map(card)}
      {/* Said only beside a "Clear all" that leaves something behind. */}
      {clearable.length > 0 && clearable.length < shown.length && <Text style={styles.empty}>Clear all keeps calls, alarms and the music that is playing.</Text>}
      {muted.length > 0 && (
        <Pressable accessibilityRole="button" accessibilityLabel="Blocked apps" hitSlop={10} onPress={() => setHeld('blocked')}>
          <Text style={styles.history}>{`Blocked apps (${muted.length})`}</Text>
        </Pressable>
      )}
      {popup}
      <Pressable accessibilityRole="button" accessibilityLabel="Show history" hitSlop={10} onPress={onHistory} style={[styles.historyButton, pane]}>
        <Text style={styles.actionText}>History</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, gap: space.md },
  clock: { alignItems: 'center' },
  date: { color: 'rgba(255,255,255,0.92)', fontSize: 19, fontWeight: '600' },
  // Tall numerals, as on an iPhone's lock screen.
  time: { color: 'rgba(255,255,255,0.82)', fontSize: 108, fontWeight: '600', lineHeight: 118, transform: [{ scaleY: 1.2 }], marginVertical: 10 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.xs },
  heading: { flex: 1, color: '#FFFFFF', fontSize: 19, fontWeight: '500' },
  clearAll: { minHeight: 32, justifyContent: 'center', paddingHorizontal: space.md, borderRadius: 16 },
  empty: { color: '#FFFFFF', fontSize: 13, textAlign: 'center' },
  history: { color: 'rgba(255,255,255,0.7)', fontSize: 11, textAlign: 'center' },
  card: { padding: space.md, gap: space.sm, borderRadius: 28 },
  under: { height: 8, marginHorizontal: 16, borderBottomLeftRadius: 18, borderBottomRightRadius: 18 },
  underEdge: { borderTopWidth: 0 },
  underTwo: { marginHorizontal: 32 },
  historyButton: { alignSelf: 'center', minHeight: 32, justifyContent: 'center', paddingHorizontal: space.lg, borderRadius: 16 },
  item: { gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  press: { flex: 1, minWidth: 0 },
  arrow: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' },
  words: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { flex: 1, color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  faint: { color: 'rgba(255,255,255,0.6)', fontSize: 11 },
  text: { color: '#FFFFFF', fontSize: 12, lineHeight: 16 },
  action: { alignSelf: 'flex-start', minHeight: 30, maxWidth: '100%', justifyContent: 'center', paddingHorizontal: space.md, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.16)' },
  actionText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
});
