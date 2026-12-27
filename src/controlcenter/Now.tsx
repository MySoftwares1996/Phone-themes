import Ionicons from '@expo/vector-icons/Ionicons';
import { themed, ink } from '../pixel/md';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { Appear } from '../design/Appear';
import { ease } from '../design/ease';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { LauncherKit, type AppNotification } from '../../modules/launcher-kit';
import { Card } from '../components/help/ui';
import { Text, TextInput } from '../design/systemFont';
import { space } from '../design/tokens';
import { AppBadge } from './Entry';
import { CallCard } from './CallCard';
import { Fan } from './Fan';
import { ClockFace, loadNc, NcEdit, saveNc, type NcLook } from './NcEdit';
import { crystal, readGlass } from './glass';
import { HoldPopup, PopupLabel, PopupLink } from './HoldPopup';
import { useLeftovers } from './leftovers';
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

/** The sending app's own buttons and an answer typed here where it allows one; with `onSnoozed`, snooze as well. */
export function Actions({ n, onSnoozed }: { n: AppNotification; onSnoozed?: () => void }) {
  const [replying, setReplying] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [result, setResult] = useState('');
  const cc = controlCenter;
  const snooze = !!onSnoozed && n.clearable;
  if (!cc?.notificationAction || (!n.actions?.length && !snooze)) return null;
  const press = (index: number, reply: string) => {
    const done = cc.notificationAction(n.key, index, reply);
    setResult(done ? (reply ? 'Sent' : '') : 'The app did not accept that.');
    if (done) {
      setReplying(null);
      setText('');
    }
  };
  // The app's first button is the one most often wanted: it is filled in.
  const chip = (key: string | number, title: string, onPress: () => void, main = false) => (
    <Pressable key={key} accessibilityRole="button" hitSlop={6} onPress={onPress} style={[styles.action, main && styles.main]}>
      <Text numberOfLines={1} style={[styles.actionText, main && styles.mainText]}>{title}</Text>
    </Pressable>
  );
  return (
    <>
      <View style={local.actions}>
        {(n.actions ?? []).map((a, i) => chip(a.index, a.title, () => (a.reply ? setReplying(a.index) : press(a.index, '')), i === 0))}
        {snooze && chip('snooze', 'Snooze 1 hour', () => cc.snoozeNotification(n.key, 60) && onSnoozed?.())}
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

export function Now({ items: all, onOpened, onHistory }: { items: AppNotification[]; onOpened: () => void; onHistory?: () => void }) {
  const [access, setAccess] = useState(() => !!LauncherKit?.hasNotificationAccess());
  const [now, setNow] = useState(() => Date.now());
  // Crystal glass, as see-through as the strength chosen in Control Center.
  const [pane] = useState(() => crystal(readGlass(readSaved('glass'))));
  // The apps whose stack is open, the one closing, and the notifications opened by their arrow.
  const [expanded, setExpanded] = useState<string[]>([]);
  const [closing, setClosing] = useState<string | null>(null);
  const [detailed, setDetailed] = useState<string[]>([]);
  const closed = useCallback(() => {
    ease();
    setExpanded((open) => open.filter((p) => p !== closing));
    setClosing(null);
  }, [closing]);
  // Cleared here: gone at once, without waiting for the phone to say so.
  const [cleared, setCleared] = useState<string[]>([]);
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
      setAccess(!!LauncherKit?.hasNotificationAccess());
    }, 2000);
    return () => clearInterval(timer);
  }, []);

  // The owner's own set-up of this page, and as it was when editing began.
  const [nc, setNc] = useState(loadNc);
  const [ncBefore, setNcBefore] = useState<NcLook | null>(null);
  const changeNc = (next: NcLook) => {
    saveNc(next);
    setNc(next);
  };
  const [items, swept] = useLeftovers(all);
  const id = (n: AppNotification) => `${n.key} ${n.postTime}`;
  const muted = useMutedApps();
  const shown = items.filter((n) => !cleared.includes(id(n)) && !muted.some((m) => m.packageName === n.packageName));
  // The notification being held, or 'blocked' for the list of blocked apps.
  const [held, setHeld] = useState<AppNotification | 'blocked' | null>(null);
  const gone = (list: AppNotification[]) => {
    ease();
    setCleared((before) => [...before, ...list.map(id)]);
  };
  const clear = (list: AppNotification[]) => {
    const removable = list.filter((n) => n.clearable);
    removable.forEach((n) => LauncherKit?.dismissNotification?.(n.key));
    swept(removable);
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
  const heading = (
    <View style={styles.bar}>
      <View style={styles.words}>
        <Text style={styles.date}>{date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase()}</Text>
        <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={styles.heading}>Notifications</Text>
      </View>
      {access && clearable.length > 0 && (
        <Soft accessibilityRole="button" accessibilityLabel="Clear all" hitSlop={8} onPress={() => clear(clearable)} style={[styles.clearAll, pane]}>
          <Text style={styles.actionText}>Clear all</Text>
        </Soft>
      )}
    </View>
  );

  /** One notification inside a card. `behind` is the rest of a closed stack: it is opened, not the message. */
  const entry = (n: AppNotification, behind: AppNotification[] = []) => {
    const name = n.appName ?? n.packageName;
    const stack = behind.length > 0;
    // Words hidden for this app, until the notification is opened in the app itself.
    const hidden = nc.hidden.includes(n.packageName);
    const open = !stack && !hidden && detailed.includes(n.key);
    const openStack = () => {
      ease();
      setClosing(null);
      setExpanded((before) => [...before.filter((p) => p !== n.packageName), n.packageName]);
    };
    const toggle = () => {
      if (stack) return openStack();
      ease();
      setDetailed(open ? detailed.filter((k) => k !== n.key) : [...detailed, n.key]);
    };
    return (
      <View style={styles.item}>
        <View style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityHint={stack ? 'Opens the stack. Touch and hold for more, swipe sideways to clear' : 'Touch and hold for more, swipe sideways to clear'}
            accessibilityActions={[{ name: 'clear', label: 'Clear' }]}
            onAccessibilityAction={(e) => e.nativeEvent.actionName === 'clear' && clear([n, ...behind])}
            style={[styles.row, styles.press]}
            onPress={() => {
              if (stack) openStack();
              else if (LauncherKit?.openNotification?.(n.key)) onOpened();
            }}
            onLongPress={() => setHeld(n)}
          >
            <AppBadge packageName={n.packageName} size={38} />
            <View style={styles.words}>
              <View style={styles.titleRow}>
                <Text style={styles.title} numberOfLines={1}>{hidden ? name : n.title || name}</Text>
                <Text style={styles.faint}>{ago(n.postTime, now)}</Text>
              </View>
              {/* Closed, the lines run on, so a short first one ("Hi,") does not use up the room. */}
              {n.text && !hidden ? <Text style={styles.text} numberOfLines={open ? undefined : 2}>{open ? n.text : n.text.replace(/\s*\n\s*/g, ' ')}</Text> : null}
              {stack && <Text style={styles.faint}>{`${behind.length} more notification${behind.length > 1 ? 's' : ''}`}</Text>}
            </View>
          </Pressable>
          {/* The arrow opens the stack, or the whole message and its buttons. */}
          <Soft accessibilityRole="button" accessibilityLabel={stack ? `Show all ${behind.length + 1} from ${name}` : `${open ? 'Hide' : 'Show'} details of ${n.title || name}`} accessibilityState={{ expanded: open }} hitSlop={10} onPress={toggle} style={styles.arrow}>
            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={ink.pick('#1C1C28', '#FFFFFF')} />
          </Soft>
        </View>
        {/* The app's buttons are there without opening anything; the arrow adds the whole message and snooze. */}
        {!hidden && <Actions n={n} onSnoozed={open ? () => gone([n]) : undefined} />}
      </View>
    );
  };

  /** A card that slides off to clear `list`. */
  const card = (n: AppNotification, list: AppNotification[], behind?: AppNotification[]) => (
    <SwipeAway key={id(n)} onClear={() => clear(list)}>
      <View style={[styles.card, pane]}>{entry(n, behind)}</View>
    </SwipeAway>
  );

  /** One app's notifications: a single card, a stack of them as on an iPhone, or the stack fanned open. */
  const stacked = (group: AppNotification[]) => {
    const [top, ...rest] = group;
    const name = top.appName ?? top.packageName;
    if (rest.length === 0) return <View key={top.packageName}>{card(top, group)}</View>;
    if (!expanded.includes(top.packageName)) {
      return (
        <View key={top.packageName}>
          {card(top, group, rest)}
          {/* The edges of the ones underneath. */}
          <Pressable accessibilityRole="button" accessibilityLabel={`${name}, ${group.length}`} hitSlop={8} onPress={() => {
            ease();
            setClosing(null);
            setExpanded([...expanded, top.packageName]);
          }}>
            <View style={[styles.under, pane, styles.underEdge]} />
            {group.length > 2 && <View style={[styles.under, pane, styles.underEdge, styles.underTwo]} />}
          </Pressable>
        </View>
      );
    }
    const shut = closing === top.packageName;
    return (
      <View key={top.packageName} style={styles.fan}>
        <View style={styles.bar}>
          <Text accessibilityRole="header" numberOfLines={1} style={styles.appName}>{name}</Text>
          <Soft accessibilityRole="button" accessibilityLabel={`Show less from ${name}`} hitSlop={8} onPress={() => setClosing(top.packageName)} style={[styles.clearAll, pane]}>
            <Text style={styles.actionText}>Show less</Text>
          </Soft>
          <Soft accessibilityRole="button" accessibilityLabel={`Clear ${name}`} hitSlop={8} onPress={() => clear(group)} style={[styles.clearAll, pane]}>
            <Text style={styles.actionText}>Clear</Text>
          </Soft>
        </View>
        {group.map((n, i) => (
          // The last one says when the stack is shut.
          <Fan key={id(n)} index={i} shown={!shut} onHidden={i === group.length - 1 ? closed : undefined}>
            {card(n, [n])}
          </Fan>
        ))}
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
      <HoldPopup title={(!nc.hidden.includes(held.packageName) && held.title) || held.appName || 'Notification'} onClose={() => setHeld(null)}>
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

  if (ncBefore) {
    const present = byApp(shown).map((g) => ({ packageName: g[0].packageName, name: g[0].appName ?? g[0].packageName }));
    const others = nc.hidden.filter((p) => !present.some((a) => a.packageName === p)).map((p) => ({ packageName: p, name: p }));
    return (
      <View style={styles.page}>
        <NcEdit
          look={nc}
          now={now}
          apps={[...present, ...others]}
          muted={muted.length}
          onChange={changeNc}
          onBlocked={() => setHeld('blocked')}
          onCancel={() => {
            changeNc(ncBefore);
            setNcBefore(null);
          }}
          onDone={() => setNcBefore(null)}
        />
        {popup}
      </View>
    );
  }
  if (!access) {
    return (
      <View style={styles.page}>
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
      {nc.clock > 0 && <ClockFace now={now} size={nc.clock} />}
      {heading}
      <CallCard />
      {shown.length === 0 && (
        <View style={[styles.caughtUp, pane]}>
          <View style={styles.tick}>
            <Ionicons name="checkmark" size={26} color="#FFFFFF" />
          </View>
          <Text style={styles.caughtTitle}>You’re all caught up</Text>
          <Text style={styles.date}>New ones appear here</Text>
        </View>
      )}
      {nc.stack ? byApp(shown).map(stacked) : shown.map((n) => <View key={id(n)}>{card(n, [n])}</View>)}
      {/* Said only beside a "Clear all" that leaves something behind. */}
      {clearable.length > 0 && clearable.length < shown.length && <Text style={styles.empty}>Clear all keeps calls, alarms and the music that is playing.</Text>}
      {muted.length > 0 && (
        <Pressable accessibilityRole="button" accessibilityLabel="Blocked apps" hitSlop={10} onPress={() => setHeld('blocked')}>
          <Text style={styles.history}>{`Blocked apps (${muted.length})`}</Text>
        </Pressable>
      )}
      {popup}
      <View style={styles.foot}>
        <Pressable accessibilityRole="button" accessibilityLabel="Show history" hitSlop={10} onPress={onHistory} style={[styles.historyButton, pane]}>
          <Text style={styles.actionText}>History</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Customize notifications" hitSlop={10} onPress={() => setNcBefore(nc)} style={[styles.historyButton, pane]}>
          <Text style={styles.actionText}>Customize</Text>
        </Pressable>
      </View>
    </View>
  );
}

// Words on the light background.

const styles = themed(() => ({
  page: { flexGrow: 1, gap: space.md },
  date: { color: ink.pick('rgba(28,28,40,0.65)', 'rgba(255,255,255,0.68)'), fontSize: 13, fontWeight: '600' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.xs, paddingTop: space.sm },
  heading: { color: ink.pick('#1C1C28', '#FFFFFF'), fontSize: 30, fontWeight: '800' },
  clearAll: { minHeight: 36, justifyContent: 'center', paddingHorizontal: space.md, borderRadius: 18 },
  caughtUp: { alignItems: 'center', gap: 6, padding: space.lg, borderRadius: 26 },
  tick: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: '#30B866' },
  caughtTitle: { color: ink.pick('#1C1C28', '#FFFFFF'), fontSize: 15, fontWeight: '700' },
  main: { backgroundColor: '#0A6FE8' },
  mainText: { color: '#FFFFFF' },
  empty: { color: ink.pick('#1C1C28', '#FFFFFF'), fontSize: 13, textAlign: 'center' },
  history: { color: ink.pick('rgba(28,28,40,0.65)', 'rgba(255,255,255,0.68)'), fontSize: 11, textAlign: 'center' },
  card: { padding: space.md, gap: space.sm, borderRadius: 28 },
  under: { height: 8, marginHorizontal: 16, borderBottomLeftRadius: 18, borderBottomRightRadius: 18 },
  underEdge: { borderTopWidth: 0, boxShadow: '0px 5px 10px rgba(90,74,138,0.14)' },
  underTwo: { marginHorizontal: 32, opacity: 0.7 },
  fan: { gap: space.sm },
  appName: { flex: 1, color: ink.pick('#1C1C28', '#FFFFFF'), fontSize: 18, fontWeight: '700' },
  foot: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  historyButton: { minHeight: 32, justifyContent: 'center', paddingHorizontal: space.lg, borderRadius: 16 },
  item: { gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  press: { flex: 1, minWidth: 0 },
  arrow: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: ink.pick('rgba(28,28,40,0.07)', 'rgba(255,255,255,0.14)') },
  words: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { flex: 1, color: ink.pick('#1C1C28', '#FFFFFF'), fontSize: 13, fontWeight: '700' },
  faint: { color: ink.pick('rgba(28,28,40,0.65)', 'rgba(255,255,255,0.68)'), fontSize: 11 },
  text: { color: ink.pick('#1C1C28', '#FFFFFF'), fontSize: 12, lineHeight: 16 },
  action: { alignSelf: 'flex-start', minHeight: 30, maxWidth: '100%', justifyContent: 'center', paddingHorizontal: space.md, borderRadius: 15, backgroundColor: ink.pick('rgba(28,28,40,0.07)', 'rgba(255,255,255,0.14)') },
  actionText: { color: ink.pick('#1C1C28', '#FFFFFF'), fontSize: 12, fontWeight: '600' },
}));
