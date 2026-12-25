import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { LauncherKit, type AppNotification } from '../../modules/launcher-kit';
import { Card } from '../components/help/ui';
import { Text, TextInput } from '../design/systemFont';
import { space } from '../design/tokens';
import { AppBadge } from './Entry';
import { gigabytes, whenText } from './logic';
import { controlCenter } from './native';
import { Button, local } from './parts';
import { Soft } from './Soft';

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

export function Now({ items, onOpened, onHistory }: { items: AppNotification[]; onOpened: () => void; onHistory?: () => void }) {
  const [access, setAccess] = useState(() => !!LauncherKit?.hasNotificationAccess());
  const [now, setNow] = useState(() => Date.now());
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
  const shown = items.filter((n) => !cleared.includes(id(n)));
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
      <Text style={styles.date}>{date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'long' })}</Text>
      <Text style={styles.time} numberOfLines={1} adjustsFontSizeToFit>
        {date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }).replace(/\s?[ap]\.?m\.?$/i, '')}
      </Text>
    </View>
  );
  const heading = (
    <View style={styles.bar}>
      <Text accessibilityRole="header" numberOfLines={1} style={styles.heading}>Notification Center</Text>
      {access && clearable.length > 0 && (
        <Soft accessibilityRole="button" accessibilityLabel="Clear all" hitSlop={8} onPress={() => clear(clearable)} style={styles.circle}>
          <Ionicons name="close" size={16} color="#FFFFFF" />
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
    return (
      <View key={app.packageName}>
        <View style={styles.card}>
          {(open ? group : group.slice(0, 1)).map((n) => (
            <View key={id(n)} style={styles.item}>
              <Pressable
                accessibilityRole="button"
                accessibilityHint="Touch and hold for more"
                style={styles.row}
                onPress={() => {
                  if (LauncherKit?.openNotification?.(n.key)) onOpened();
                }}
                onLongPress={toggle}
              >
                <AppBadge packageName={app.packageName} size={36} />
                <View style={styles.words}>
                  <View style={styles.titleRow}>
                    <Text style={styles.title} numberOfLines={1}>{n.title || name}</Text>
                    <Text style={styles.faint}>{whenText(n.postTime, now).replace(/^Today /, '')}</Text>
                  </View>
                  {n.text ? <Text style={styles.text} numberOfLines={open ? 6 : 2}>{n.text}</Text> : null}
                </View>
              </Pressable>
              {open && (
                <>
                  <Actions n={n} onSnoozed={() => gone([n])} />
                  <View style={local.actions}>
                    <Soft accessibilityRole="button" accessibilityLabel={`Clear ${n.title}`} onPress={() => clear([n])} style={styles.action}>
                      <Text style={styles.actionText}>Clear</Text>
                    </Soft>
                  </View>
                </>
              )}
            </View>
          ))}
          {open && group.length > 1 && (
            <Soft accessibilityRole="button" accessibilityLabel={`Clear ${name}`} onPress={() => clear(group)} style={styles.action}>
              <Text style={styles.actionText}>{`Clear all from ${name}`}</Text>
            </Soft>
          )}
        </View>
        {/* The edges of the ones underneath, as a stack of cards shows them. */}
        {!open && group.length > 1 && (
          <Pressable accessibilityRole="button" accessibilityLabel={`${name}, ${group.length}`} hitSlop={8} onPress={toggle}>
            <View style={styles.under} />
            {group.length > 2 && <View style={[styles.under, styles.underTwo]} />}
          </Pressable>
        )}
      </View>
    );
  };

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
  // As in the picture: the newest above the heading, the others under it.
  const [first, ...rest] = byApp(shown);
  const info = controlCenter?.getState?.();
  const device = controlCenter?.getDevice?.();
  const rings: [string, string][] = info
    ? [
        [info.battery === null ? '—' : `${info.battery}%`, 'Battery'],
        [String(date.getDate()), date.toLocaleDateString(undefined, { weekday: 'short' })],
        [device ? gigabytes(device.ramFree).replace(' GB', '') : '—', 'GB RAM'],
        [gigabytes(info.storageFree).replace(' GB', ''), 'GB free'],
      ]
    : [];
  return (
    <View style={styles.page}>
      {clock}
      {first && card(first)}
      {heading}
      {shown.length === 0 && <Text style={styles.empty}>No notifications.</Text>}
      {rest.map(card)}
      {shown.some((n) => isLive(n, playing())) && <Text style={styles.empty}>Clear all keeps calls, alarms and the music that is playing.</Text>}
      <Pressable accessibilityRole="button" accessibilityLabel="Show history" hitSlop={10} onPress={onHistory}>
        <Text style={styles.history}>History</Text>
      </Pressable>
      {/* The rings and buttons sit at the foot of the screen, as on the lock screen they are drawn after. */}
      <View style={styles.fill} />
      <View style={styles.rings}>
        {rings.map(([value, label]) => (
          <View key={label} accessible accessibilityLabel={`${value} ${label}`} style={styles.ring}>
            <Text style={styles.ringValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
            <Text style={styles.ringLabel} numberOfLines={1}>{label}</Text>
          </View>
        ))}
      </View>
      <View style={styles.foot}>
        <Soft accessibilityRole="button" accessibilityLabel="Torch" onPress={() => void controlCenter?.set?.('torch', controlCenter.getState().torch ? 0 : 1)} style={styles.round}>
          <Ionicons name="flashlight" size={22} color="#FFFFFF" />
        </Soft>
        <Soft accessibilityRole="button" accessibilityLabel="Camera" onPress={() => void controlCenter?.action?.('camera', 0)} style={styles.round}>
          <Ionicons name="camera" size={22} color="#FFFFFF" />
        </Soft>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, gap: space.md },
  fill: { flexGrow: 1 },
  clock: { alignItems: 'center' },
  date: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  time: { color: 'rgba(225,238,255,0.72)', fontSize: 88, fontWeight: '700', lineHeight: 100 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.xs },
  heading: { flex: 1, color: '#FFFFFF', fontSize: 19, fontWeight: '500' },
  circle: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.22)' },
  empty: { color: '#FFFFFF', fontSize: 13, textAlign: 'center' },
  history: { color: 'rgba(255,255,255,0.7)', fontSize: 11, textAlign: 'center' },
  card: { padding: space.md, gap: space.sm, borderRadius: 22, backgroundColor: 'rgba(150,185,225,0.2)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', borderTopColor: 'rgba(255,255,255,0.3)' },
  under: { height: 7, marginHorizontal: 14, borderBottomLeftRadius: 16, borderBottomRightRadius: 16, backgroundColor: 'rgba(150,185,225,0.14)' },
  underTwo: { marginHorizontal: 28 },
  item: { gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  words: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { flex: 1, color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  faint: { color: 'rgba(255,255,255,0.6)', fontSize: 11 },
  text: { color: '#FFFFFF', fontSize: 12, lineHeight: 16 },
  action: { alignSelf: 'flex-start', minHeight: 30, maxWidth: '100%', justifyContent: 'center', paddingHorizontal: space.md, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.16)' },
  actionText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  rings: { flexDirection: 'row', justifyContent: 'space-evenly', marginTop: space.lg },
  ring: { width: 58, height: 58, borderRadius: 29, borderWidth: 4, borderColor: 'rgba(255,255,255,0.55)', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)' },
  ringValue: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  ringLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 8 },
  foot: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.xl },
  round: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' },
});
