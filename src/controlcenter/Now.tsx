import Ionicons from '@expo/vector-icons/Ionicons';
import { themed } from '../pixel/md';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { ease } from '../design/ease';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { LauncherKit, type AppNotification } from '../../modules/launcher-kit';
import { Card } from '../components/help/ui';
import { Text, TextInput } from '../design/systemFont';
import { space } from '../design/tokens';
import { AppBadge } from './AppBadge';
import { CallCard } from './CallCard';
import { Fan } from './Fan';
import { NcClock } from './NcClock';
import { loadNc, saveNc } from './NcLook';
import { NcFoot } from './NcFoot';
import { useStepBack } from './useStepBack';
import { crystal, readGlass } from './glass';
import { HoldPopup, PopupLabel, PopupLink } from './HoldPopup';
import { useLeftovers } from './leftovers';
import { ago } from './logic';
import { muteApp, unmuteApp, useMutedApps } from './muted';
import { controlCenter, readSaved } from './native';
import { Button, local } from './parts';
import { turning } from './row';
import { Soft } from './Soft';
import { SwipeAway } from './SwipeAway';

/** Apps in the order of their newest notification. */
export function byApp(items: AppNotification[]): AppNotification[][] {
  const groups = new Map<string, AppNotification[]>();
  for (const n of items) {
    const group = groups.get(n.packageName);
    if (group) group.push(n);
    else groups.set(n.packageName, [n]);
  }
  return [...groups.values()];
}

/** The sending app's own buttons and an answer typed here where it allows one, and snooze. A swipe clears it. */
export function Actions({ n, onSnoozed }: { n: AppNotification; onSnoozed: () => void }) {
  const [replying, setReplying] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [result, setResult] = useState('');
  const cc = controlCenter;
  const press = (index: number, reply: string) => {
    const done = !!cc?.notificationAction?.(n.key, index, reply);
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
  const own = cc?.notificationAction ? (n.actions ?? []) : [];
  const snooze = n.clearable && !!cc?.snoozeNotification;
  if (!own.length && !snooze) return null;
  return (
    <>
      <View style={local.actions}>
        {own.map((a, i) => chip(a.index, a.title, () => (a.reply ? setReplying(a.index) : press(a.index, '')), i === 0))}
        {snooze && chip('snooze', 'Snooze 1 hour', () => cc!.snoozeNotification(n.key, 60) && onSnoozed())}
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

/**
 * What is on the phone at this moment, by app: tap to open, touch and hold for more, swipe one to the right to clear
 * it. A swipe to the left belongs to the page, which goes on to Control Center. `shown`: false while that one is on show.
 */
export function Now({ items: all, onOpened, shown: onShow = true }: { items: AppNotification[]; onOpened: () => void; shown?: boolean }) {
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
      if (turning.now) return;
      // The page says nothing finer than minutes: between them it is left as it is.
      setNow((was) => (Math.floor(was / 60_000) === Math.floor(Date.now() / 60_000) ? was : Date.now()));
      setAccess(!!LauncherKit?.hasNotificationAccess());
    }, 2000);
    return () => clearInterval(timer);
  }, []);

  // The owner's own set-up of this page.
  const [nc, setNc] = useState(loadNc);
  const [items, swept] = useLeftovers(all);
  const id = (n: AppNotification) => `${n.key} ${n.postTime}`;
  const muted = useMutedApps();
  const shown = items.filter((n) => !cleared.includes(id(n)) && !muted.some((m) => m.packageName === n.packageName));
  // The notification being held, with those its card stands for, or 'blocked' for the list of blocked apps.
  const [held, setHeld] = useState<{ n: AppNotification; list: AppNotification[] } | 'blocked' | null>(null);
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


  // An opened stack has the page to itself, as on an iPhone; Back shuts it.
  const open = nc.stack ? byApp(shown).find((g) => g.length > 1 && expanded.includes(g[0].packageName)) : undefined;
  const openApp = open?.[0].packageName ?? null;
  const shut = () => setClosing(openApp);
  useStepBack(onShow && !!open, shut);

  // The app whose music is playing this moment. The phone is asked once, and only when something here can be that.
  const music = shown.some((n) => !n.clearable) ? LauncherKit?.getNowPlaying?.() : null;
  const playing = music?.playing ? music.packageName : undefined;
  const clearable = shown.filter((n) => !isLive(n, playing));
  const heading = (
    <View style={styles.bar}>
      <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={styles.heading}>Notification Center</Text>
      {access && clearable.length > 0 && (
        <Soft accessibilityRole="button" accessibilityLabel="Clear all" hitSlop={8} onPress={() => clear(clearable)} style={[styles.close, pane]}>
          <Ionicons name="close" size={20} color="#FFFFFF" />
        </Soft>
      )}
    </View>
  );
  const clock = (
    <View>
      <Text style={styles.date}>{new Date(now).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '')}</Text>
      <NcClock
        now={now}
        size={nc.clock || 96}
        face={nc.face}
        onChange={(face) => {
          const next = { ...nc, face };
          saveNc(next);
          setNc(next);
        }}
      />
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
            accessibilityHint={stack ? 'Opens the stack. Touch and hold for more' : 'Touch and hold for more'}
            accessibilityActions={[{ name: 'clear', label: 'Clear' }]}
            onAccessibilityAction={(e) => e.nativeEvent.actionName === 'clear' && clear([n, ...behind])}
            style={[styles.row, styles.press]}
            onPress={() => {
              if (stack) openStack();
              else if (LauncherKit?.openNotification?.(n.key)) onOpened();
            }}
            onLongPress={() => setHeld({ n, list: [n, ...behind] })}
          >
            <View>
              <AppBadge packageName={n.packageName} size={42} />
              {stack && (
                <View style={styles.count}>
                  <Text style={styles.countText}>{behind.length + 1}</Text>
                </View>
              )}
            </View>
            <View style={styles.words}>
              <View style={styles.titleRow}>
                <Text style={styles.title} numberOfLines={1}>{hidden ? name : n.title || name}</Text>
                <Text style={styles.faint}>{ago(n.postTime, now)}</Text>
              </View>
              {/* Closed, the lines run on, so a short first one ("Hi,") does not use up the room. */}
              {n.text && !hidden ? <Text style={styles.text} numberOfLines={open ? undefined : 2}>{open ? n.text : n.text.replace(/\s*\n\s*/g, ' ')}</Text> : null}
            </View>
          </Pressable>
          {/* The arrow opens the stack, or the whole message and its buttons. */}
          <Soft accessibilityRole="button" accessibilityLabel={stack ? `Show all ${behind.length + 1} from ${name}` : `${open ? 'Hide' : 'Show'} details of ${n.title || name}`} accessibilityState={{ expanded: open }} hitSlop={10} onPress={toggle} style={styles.arrow}>
            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={'#FFFFFF'} />
          </Soft>
        </View>
        {/* As on an iPhone, the buttons stay out of sight until the notification is opened by its arrow. */}
        {open && <Actions n={n} onSnoozed={() => gone([n])} />}
      </View>
    );
  };

  /** A card that slides off to clear the one notification on it. In a closed stack the next one then comes up. */
  const card = (n: AppNotification, behind?: AppNotification[]) => (
    <SwipeAway key={id(n)} onClear={() => clear([n])}>
      <View style={[styles.card, pane]}>{entry(n, behind)}</View>
    </SwipeAway>
  );

  /** One app's notifications: a single card, a stack of them as on an iPhone, or the stack fanned open. */
  const stacked = (group: AppNotification[]) => {
    const [top, ...rest] = group;
    const name = top.appName ?? top.packageName;
    if (rest.length === 0) return <View key={top.packageName}>{card(top)}</View>;
    if (!expanded.includes(top.packageName)) {
      return (
        <View key={top.packageName}>
          {card(top, rest)}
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
          <Soft accessibilityRole="button" accessibilityLabel={`Clear ${name}`} hitSlop={8} onPress={() => clear(group)} style={[styles.close, pane]}>
            <Ionicons name="close" size={20} color="#FFFFFF" />
          </Soft>
        </View>
        {group.map((n, i) => (
          // The last one says when the stack is shut.
          <Fan key={id(n)} index={i} shown={!shut} onHidden={i === group.length - 1 ? closed : undefined}>
            {card(n)}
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
      <HoldPopup title={(!nc.hidden.includes(held.n.packageName) && held.n.title) || held.n.appName || 'Notification'} onClose={() => setHeld(null)}>
        <PopupLink
          title={held.list.length > 1 ? `Clear all ${held.list.length}` : 'Clear'}
          onPress={() => {
            clear(held.list);
            setHeld(null);
          }}
        />
        {held.n.clearable && !!controlCenter?.snoozeNotification && (
          <PopupLink
            title="Snooze 1 hour"
            onPress={() => {
              if (controlCenter?.snoozeNotification?.(held.n.key, 60)) gone([held.n]);
              setHeld(null);
            }}
          />
        )}
        <PopupLink
          title={`Block ${held.n.appName || 'this app'} here`}
          onPress={() => {
            muteApp(held.n.packageName, held.n.appName || held.n.packageName);
            setHeld(null);
          }}
        />
        <PopupLabel>Blocked apps are left out of the Notification Center and lock screen. Their notifications stay on the phone.</PopupLabel>
      </HoldPopup>
    ) : null;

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
      {!open && clock}
      {!open && heading}
      {!open && <CallCard />}
      {open ? stacked(open) : nc.stack ? byApp(shown).map(stacked) : shown.map((n) => <View key={id(n)}>{card(n)}</View>)}
      {/* Said only where the cross at the top leaves something behind. */}
      {!open && clearable.length > 0 && clearable.length < shown.length && <Text style={styles.empty}>The ✕ keeps calls, alarms and the music that is playing.</Text>}
      {muted.length > 0 && (
        <Pressable accessibilityRole="button" accessibilityLabel="Blocked apps" hitSlop={10} onPress={() => setHeld('blocked')}>
          <Text style={styles.history}>{`Blocked apps (${muted.length})`}</Text>
        </Pressable>
      )}
      {popup}
      {!open && <NcFoot look={pane} onOpened={onOpened} />}
    </View>
  );
}

// Words on the light background.

const styles = themed(() => ({
  page: { flexGrow: 1, gap: space.md },
  date: { color: '#FFFFFF', fontSize: 18, fontWeight: '700', textAlign: 'center', marginTop: space.sm, marginBottom: space.sm },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  count: { position: 'absolute', top: -7, right: -7, minWidth: 19, height: 19, paddingHorizontal: 4, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8E8EE' },
  countText: { color: '#222222', fontSize: 11, fontWeight: '700' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.xs, paddingTop: space.sm },
  heading: { flex: 1, color: '#FFFFFF', fontSize: 24, fontWeight: '800' },
  clearAll: { minHeight: 36, justifyContent: 'center', paddingHorizontal: space.md, borderRadius: 18 },
  main: { backgroundColor: '#0A6FE8' },
  mainText: { color: '#FFFFFF' },
  empty: { color: '#FFFFFF', fontSize: 13, textAlign: 'center' },
  history: { color: 'rgba(255,255,255,0.68)', fontSize: 11, textAlign: 'center' },
  card: { padding: space.md, gap: space.sm, borderRadius: 28 },
  under: { height: 8, marginHorizontal: 16, borderBottomLeftRadius: 18, borderBottomRightRadius: 18 },
  underEdge: { borderTopWidth: 0, boxShadow: '0px 5px 10px rgba(90,74,138,0.14)' },
  underTwo: { marginHorizontal: 32, opacity: 0.7 },
  fan: { gap: space.sm },
  appName: { flex: 1, color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
  item: { gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  press: { flex: 1, minWidth: 0 },
  arrow: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
  words: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { flex: 1, color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  faint: { color: 'rgba(255,255,255,0.68)', fontSize: 11 },
  text: { color: '#FFFFFF', fontSize: 12, lineHeight: 16 },
  action: { alignSelf: 'flex-start', minHeight: 30, maxWidth: '100%', justifyContent: 'center', paddingHorizontal: space.md, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.14)' },
  actionText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
}));
