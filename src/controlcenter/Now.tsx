import Ionicons from '@expo/vector-icons/Ionicons';
import { themed } from '../pixel/md';
import { memo, useEffect, useState, type ReactNode } from 'react';
import { Animated, AppState, Pressable as Plain, View, type StyleProp, type ViewStyle } from 'react-native';

import { feel } from '../design/feel';
import { Fading, Rising } from '../design/Fading';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { LauncherKit, type AppNotification } from '../../modules/launcher-kit';
import { Card } from '../components/help/ui';
import { Text, TextInput } from '../design/systemFont';
import { space } from '../design/tokens';
import { useGive } from '../design/useGive';
import { useLatest } from '../hooks/useLatest';
import { AppBadge } from './AppBadge';
import { Arrives } from './Arrives';
import { CallCard } from './CallCard';
import { loadNc } from './NcLook';
import { NcFoot } from './NcFoot';
import { useStepBack } from './useStepBack';
import { crystal, readGlass } from './glass';
import { HoldPopup, PopupLabel, PopupLink } from './HoldPopup';
import { useLeftovers } from './leftovers';
import { ago, dayAndDate, startOfDay } from './logic';
import { muteApp, unmuteApp, useMutedApps } from './muted';
import { ClearButton, UndoButton } from './ClearButton';
import { codeOf, isFresh } from './code';
import { controlCenter, readSaved } from './native';
import { Button, local } from './parts';
import { endRinging, goesOn, mayRing, ringsFirst, staysPut } from './ringing';
import { turning } from './row';
import { mayWait } from './snooze';
import { Soft } from './Soft';
import { SoftList, type Going, type SoftEntry } from './SoftList';
import { SwipeAway } from './SwipeAway';

/** The day and its date, in one line above the heading (the owner, 2 Jan 2027). Written anew only as the day turns. */
const Today = memo(function Today({ day }: { day: number }) {
  return <Text numberOfLines={1} adjustsFontSizeToFit style={styles.date}>{dayAndDate(day)}</Text>;
});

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

const ownOf = (n: AppNotification) => (controlCenter?.notificationAction ? (n.actions ?? []) : []);
const codeIn = (n: AppNotification) => (controlCenter?.copyText ? codeOf(n) : null);
const waits = (n: AppNotification) => n.clearable && mayWait(n) && !!controlCenter?.snoozeNotification;
/** Whether there is a button for it. Without one it has no arrow: a tap opens it, a swipe clears it. */
const hasButtons = (n: AppNotification) => ownOf(n).length > 0 || waits(n) || !!codeIn(n);

/** A one-time code to copy, the sending app's own buttons, an answer typed here where it allows one, and snooze for an app one comes back to. */
export function Actions({ n, onSnoozed }: { n: AppNotification; onSnoozed: () => void }) {
  const [replying, setReplying] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [result, setResult] = useState('');
  const [copied, setCopied] = useState(false);
  const code = codeIn(n);
  const cc = controlCenter;
  const press = (index: number, reply: string) => {
    const done = !!cc?.notificationAction?.(n.key, index, reply);
    setResult(done ? (reply ? 'Sent' : '') : 'The app did not accept that.');
    if (done) {
      setReplying(null);
      setText('');
    }
  };
  // The code, or the app's first button, is what is most often wanted: it is filled in.
  const chip = (key: string | number, title: string, onPress: () => void, main = false) => (
    <Pressable key={key} accessibilityRole="button" hitSlop={6} onPress={onPress} style={[styles.action, main && styles.main]}>
      <Text numberOfLines={1} style={[styles.actionText, main && styles.mainText]}>{title}</Text>
    </Pressable>
  );
  return (
    <>
      <View style={local.actions}>
        {!!code &&
          chip('code', copied ? '✓ Copied' : `Copy ${code}`, () => {
            cc!.copyText(code);
            feel('past');
            setCopied(true);
          }, true)}
        {ownOf(n).map((a, i) => chip(a.index, a.title, () => (a.reply ? setReplying(a.index) : press(a.index, '')), i === 0 && !code))}
        {waits(n) && chip('snooze', 'Snooze 1 hour', () => cc!.snoozeNotification(n.key, 60) && onSnoozed())}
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
 * snooze it, which takes it off the phone's panel too. A day, after which it comes back if it is still true. Never one
 * that may ring ([mayRing]): for as long as it is put away, Android shows nothing new of the same number either, and the
 * next alarm of that app would ring with nothing on the screen to stop it.
 */
const PUT_AWAY_MINUTES = 24 * 60;

/** Takes them off the phone. Returns those that have gone; the others leave when the phone says so: if it refuses, they stay on show. */
export function takeOff(those: AppNotification[]): AppNotification[] {
  for (const n of those) {
    if (n.clearable) LauncherKit?.dismissNotification?.(n.key);
    // An alarm is stopped instead, with its own button. One without any stays where it is.
    else if (mayRing(n)) endRinging(n);
    else if (!goesOn(n)) controlCenter?.snoozeNotification?.(n.key, PUT_AWAY_MINUTES);
  }
  return those.filter((n) => n.clearable);
}

/** The time of the newest one cleared here, by app. */
type Tops = Readonly<Record<string, number>>;

/** An app whose newest notification was cleared here keeps its place: nothing is to change places under the finger. */
function inPlace(groups: AppNotification[][], tops: Tops): AppNotification[][] {
  const at = ([n]: AppNotification[]) => (n.rings ? Infinity : Math.max(n.postTime, tops[n.packageName] ?? 0));
  return groups.map((group) => ({ group, time: at(group) })).sort((a, b) => (a.time === b.time ? 0 : b.time - a.time)).map(({ group }) => group);
}

/** So long "Clear all" can be taken back. */
export const UNDO_MS = 5000;

/** What belongs to an app's stack, by name: the edges under it, and the line above it once it is open. */
const edgeOf = (app: string) => `edges of ${app}`;
const headOf = (app: string) => `head of ${app}`;
const NO_WAYS: ReadonlyMap<string, Going> = new Map();

const CALL = /^(hang ?up|end( call)?|answer|decline)$/i;
const CALL_OR_ALARM = /(incallui|dialer|telecom|deskclock|alarmclock)/i;

/** A call, an alarm, a recording or the music that is playing: "Clear all" leaves these. */
export function isLive(n: AppNotification, playing: string | undefined): boolean {
  if (n.clearable) return false;
  return mayRing(n) || goesOn(n) || n.packageName === playing || CALL_OR_ALARM.test(n.packageName) || !!n.actions?.some((a) => CALL.test(a.title.trim()));
}

type Gives = { onPressIn: () => void; onPressOut: () => void };

/** A card that gives as a whole under the finger, not only the words on it. */
function Giving({ style, children }: { style: StyleProp<ViewStyle>; children: (press: Gives) => ReactNode }) {
  const { scale, onPressIn, onPressOut } = useGive(0.965);
  return <Animated.View style={[style, { transform: [{ scale }] }]}>{children({ onPressIn: () => onPressIn(), onPressOut })}</Animated.View>;
}

/** The list the page is in: how far it is scrolled, and to scroll it. */
export type Scrolls = { offset: number; to: (offset: number) => void };

/**
 * What is on the phone at this moment, by app: tap to open, touch and hold for more, swipe one to the right to clear
 * it. A swipe to the left belongs to the page, which goes on to Control Center. `shown`: false while that one is on show.
 */
export function Now({ items: all, onOpened, shown: onShow = true, list }: { items: AppNotification[]; onOpened: () => void; shown?: boolean; list?: Scrolls }) {
  const [access, setAccess] = useState(() => !!LauncherKit?.hasNotificationAccess());
  const [now, setNow] = useState(() => Date.now());
  // Crystal glass, as see-through as the strength chosen in Control Center.
  const [pane] = useState(() => crystal(readGlass(readSaved('glass'))));
  // The app whose stack is open with the place the page was scrolled to before, and the notifications opened or closed by their arrow.
  const [expanded, setExpanded] = useState<{ app: string; from: number } | null>(null);
  const [detailed, setDetailed] = useState<Readonly<Record<string, boolean>>>({});
  // Cleared here: gone at once, without waiting for the phone to say so. And in which way the last ones went.
  const [cleared, setCleared] = useState<string[]>([]);
  const [ways, setWays] = useState<ReadonlyMap<string, Going>>(NO_WAYS);
  useEffect(() => {
    const timer = setInterval(() => {
      if (turning.now || AppState.currentState === 'background') return;
      // The page says nothing finer than minutes: between them it is left as it is.
      setNow((was) => (Math.floor(was / 60_000) === Math.floor(Date.now() / 60_000) ? was : Date.now()));
      setAccess(!!LauncherKit?.hasNotificationAccess());
    }, 2000);
    return () => clearInterval(timer);
  }, []);

  // The owner's own set-up of this page.
  const [nc] = useState(loadNc);
  const [items, swept] = useLeftovers(all);
  const id = (n: AppNotification) => `${n.key} ${n.postTime}`;
  const muted = useMutedApps();
  // What rings stands first, also of an app that is blocked here: it has to be found to be stopped.
  const listed = items.filter((n) => !cleared.includes(id(n)) && (n.rings || !muted.some((m) => m.packageName === n.packageName)));
  const shown = ringsFirst(listed);
  // The notification being held, with those its card stands for, or 'blocked' for the list of blocked apps.
  const [held, setHeld] = useState<{ n: AppNotification; list: AppNotification[] } | 'blocked' | null>(null);
  const [tops, setTops] = useState<Tops>({});
  const gone = (those: AppNotification[]) => {
    setCleared((before) => [...before, ...those.map(id)]);
    setTops((before) => those.reduce<Tops>((all, n) => ({ ...all, [n.packageName]: Math.max(all[n.packageName] ?? 0, n.postTime) }), before));
  };
  const goes = (those: AppNotification[], way: Going) => {
    // What belongs to an app's stack goes with the last of it.
    const whole = byApp(shown).filter((group) => group.every((n) => those.includes(n))).map(([n]) => n.packageName);
    setWays(new Map([...those.map((n) => n.key), ...(way === 'swept' ? whole.flatMap((app) => [edgeOf(app), headOf(app)]) : [])].map((key) => [key, way])));
  };
  const clear = (those: AppNotification[], way: Going = 'swept') => {
    goes(those, way);
    const removable = takeOff(those);
    swept(removable);
    gone(removable);
  };

  // All of them cleared with the button: out of sight at once, but off the phone only when Undo has had its time, or the page
  // goes. Until then they are kept here.
  const [undoes, setUndoes] = useState<AppNotification[] | null>(null);
  const finish = useLatest(() => {
    if (!undoes) return;
    setUndoes(null);
    // One that said something new meanwhile is on show again, and stays.
    const still = undoes.filter((n) => items.some((now) => id(now) === id(n)));
    swept(takeOff(still));
    // What the phone does not let go of comes back into sight.
    const others = still.filter((n) => !n.clearable).map(id);
    if (others.length) setTimeout(() => setCleared((before) => before.filter((was) => !others.includes(was))), 2000);
  });
  useEffect(() => {
    if (!undoes) return;
    const timer = setTimeout(finish, UNDO_MS);
    const away = AppState.addEventListener('change', (s) => s !== 'active' && finish());
    return () => {
      clearTimeout(timer);
      away.remove();
    };
  }, [undoes, finish]);
  useEffect(() => finish, [finish]);
  const clearAll = () => {
    goes(clearable, 'swept');
    gone(clearable);
    setUndoes(clearable);
  };
  const undo = () => {
    const back = undoes?.map(id) ?? [];
    setWays(NO_WAYS);
    setUndoes(null);
    setCleared((before) => before.filter((was) => !back.includes(was)));
  };

  // An opened stack has the page to itself, as on an iPhone; Back shuts it, and the page is where it was.
  const open = nc.stack ? byApp(shown).find((g) => g.length > 1 && expanded?.app === g[0].packageName) : undefined;
  const openStack = (app: string) => {
    setWays(NO_WAYS);
    setExpanded({ app, from: list?.offset ?? 0 });
    list?.to(0);
  };
  const shut = () => {
    setWays(NO_WAYS);
    if (expanded) list?.to(expanded.from);
    setExpanded(null);
  };
  useStepBack(onShow && !!open, shut, 'an open stack');

  // The app whose music is playing this moment. The phone is asked once, and only when something here can be that.
  const music = shown.some((n) => !n.clearable) ? LauncherKit?.getNowPlaying?.() : null;
  const playing = music?.playing ? music.packageName : undefined;
  const clearable = shown.filter((n) => !isLive(n, playing));
  // The button at the foot keeps its place until the page goes, once something was cleared.
  const clears = clearable.length > 0 || cleared.length > 0;
  const heading = (
    <View>
      <Today day={startOfDay(now)} />
      <View style={styles.bar}>
        <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={styles.heading}>Notification Center</Text>
        {nc.clear !== 'foot' && (
          <Fading shown={access && (clearable.length > 0 || !!undoes)}>
            {undoes ? <UndoButton ms={UNDO_MS} onUndo={undo} /> : <ClearButton kind={nc.clear} count={clearable.length} look={pane} onClear={clearAll} />}
          </Fading>
        )}
      </View>
    </View>
  );

  /** Has to be found at once: a card of its own, not the lid of a stack, with its buttons in sight. */
  const stands = (n: AppNotification) => !!n.rings || (!nc.hidden.includes(n.packageName) && isFresh(n, now) && !!codeIn(n));

  /** One notification inside a card. `behind` is the rest of a closed stack: it is opened, not the message. */
  const entry = (n: AppNotification, behind: AppNotification[] = [], press?: Gives) => {
    const name = n.appName ?? n.packageName;
    const stack = behind.length > 0;
    // Words hidden for this app, until the notification is opened in the app itself.
    const hidden = nc.hidden.includes(n.packageName);
    const arrow = !stack && hasButtons(n);
    // An alarm that rings and a code that has just come begin with their buttons in sight, everything else without.
    const open = arrow && (detailed[n.key] ?? stands(n));
    const toggle = () => setDetailed({ ...detailed, [n.key]: !open });
    return (
      <View>
        <View style={styles.row}>
          {/* The whole card is touched, up to its edges: the room round the words belongs to this. */}
          <Plain
            {...press}
            accessibilityRole="button"
            accessibilityHint={stack ? 'Opens the stack. Touch and hold for more' : 'Touch and hold for more'}
            accessibilityActions={[{ name: 'clear', label: 'Clear' }]}
            onAccessibilityAction={(e) => e.nativeEvent.actionName === 'clear' && clear([n, ...behind])}
            style={[styles.row, styles.press, !arrow && styles.whole]}
            onPress={() => {
              if (stack) openStack(n.packageName);
              else if (LauncherKit?.openNotification?.(n.key)) onOpened();
            }}
            onLongPress={() => setHeld({ n, list: [n, ...behind] })}
          >
            <View>
              <AppBadge packageName={n.packageName} sign={n.icon} size={42} />
              {stack && (
                <View style={styles.count}>
                  <Text style={styles.countText}>{behind.length + 1}</Text>
                </View>
              )}
            </View>
            <View style={styles.words}>
              <View style={styles.titleRow}>
                <Text style={styles.title} numberOfLines={open ? undefined : 1}>{hidden ? name : n.title || name}</Text>
                <Text style={styles.faint}>{ago(n.postTime, now)}</Text>
              </View>
              {/* Closed, the lines run on, so a short first one ("Hi,") does not use up the room. */}
              {n.text && !hidden ? <Text style={styles.text} numberOfLines={open ? undefined : 2}>{open ? n.text : n.text.replace(/\s*\n\s*/g, ' ')}</Text> : null}
            </View>
          </Plain>
          {/* The arrow opens the whole message and its buttons. A stack is opened by a tap anywhere on it. */}
          {arrow && (
          <Soft accessibilityRole="button" accessibilityLabel={`${open ? 'Hide' : 'Show'} details of ${hidden ? name : n.title || name}`} accessibilityState={{ expanded: open }} hitSlop={10} onPress={toggle} style={styles.arrow}>
            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={19} color={'#FFFFFF'} />
          </Soft>
          )}
        </View>
        {/* As on an iPhone, the buttons stay out of sight until the notification is opened by its arrow. */}
        {open && (
          <Rising soon style={styles.below}>
            <Actions n={n} onSnoozed={() => gone([n])} />
          </Rising>
        )}
      </View>
    );
  };

  /** A card that slides off to clear the one notification on it. In a closed stack the next one then comes up. */
  const card = (n: AppNotification, behind: AppNotification[] = []) => (
    <SwipeAway
      // One that comes again after it was cleared is a new card; one that only says something new stays the same.
      key={cleared.filter((was) => was.startsWith(`${n.key} `)).length}
      stays={staysPut(n)}
      beneath={behind.length > 0 && <View style={[styles.card, pane]}>{entry(behind[0], behind.slice(1))}</View>}
      onClear={() => clear([n], 'thrown')}
    >
      <Giving style={[styles.card, pane]}>{(press) => entry(n, behind, press)}</Giving>
    </SwipeAway>
  );

  /** One app's notifications: a single card, or a stack of them as on an iPhone. */
  const stacked = (group: AppNotification[]): SoftEntry[] => {
    if (group.length > 1 && stands(group[0])) return [{ key: group[0].key, node: card(group[0]) }, ...stacked(group.slice(1))];
    const [top, ...rest] = group;
    const app = top.packageName;
    if (rest.length === 0) return [{ key: top.key, node: card(top) }];
    return [
      { key: top.key, node: card(top, rest), over: rest[0].key },
      {
        // The edges of the ones underneath.
        key: edgeOf(app),
        gap: 0,
        under: top.key,
        node: (
          <Pressable accessibilityRole="button" accessibilityLabel={`${top.appName ?? app}, ${group.length}`} hitSlop={8} onPress={() => openStack(app)}>
            <View style={[styles.under, pane, styles.underEdge]} />
            {group.length > 2 && <View style={[styles.under, pane, styles.underEdge, styles.underTwo]} />}
          </Pressable>
        ),
      },
    ];
  };

  /** The stack fanned open: its cards come out from under the first one, and go back under it. */
  const fanned = (group: AppNotification[]): SoftEntry[] => {
    const [top] = group;
    const name = top.appName ?? top.packageName;
    return [
      {
        key: headOf(top.packageName),
        node: (
          <View style={styles.bar}>
            <Text accessibilityRole="header" numberOfLines={1} style={styles.appName}>{name}</Text>
            <Soft accessibilityRole="button" accessibilityLabel={`Show less from ${name}`} hitSlop={8} onPress={shut} style={[styles.clearAll, pane]}>
              <Text style={styles.actionText}>Show less</Text>
            </Soft>
            <Soft accessibilityRole="button" accessibilityLabel={`Clear ${name}`} hitSlop={8} onPress={() => clear(group)} style={[styles.close, pane]}>
              <Ionicons name="close" size={23} color="#FFFFFF" />
            </Soft>
          </View>
        ),
      },
      ...group.map((n, i) => ({ key: n.key, node: card(n), gap: space.sm, under: i > 0 ? top.key : undefined })),
    ];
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
        {/* Without an arrow this is where all its words are. */}
        {!hasButtons(held.n) && !!held.n.text && !nc.hidden.includes(held.n.packageName) && <PopupLabel>{held.n.text}</PopupLabel>}
        <PopupLink
          title={held.list.length > 1 ? `Clear all ${held.list.length}` : 'Clear'}
          onPress={() => {
            clear(held.list);
            setHeld(null);
          }}
        />
        {waits(held.n) && (
          <PopupLink
            title="Snooze 1 hour"
            onPress={() => {
              if (controlCenter?.snoozeNotification?.(held.n.key, 60)) {
                setWays(new Map([[held.n.key, 'swept']]));
                gone([held.n]);
              }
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
  const entries: SoftEntry[] = [
    ...(open
      ? fanned(open)
      : [
          { key: 'heading', node: heading },
          { key: 'call', node: <CallCard /> },
          ...(nc.stack ? inPlace(byApp(shown), tops).flatMap(stacked) : shown.map((n) => ({ key: n.key, node: card(n) }))),
        ]),
    // Said only where clearing all leaves something behind.
    ...(!open && clearable.length > 0 && clearable.length < shown.length
      ? [{ key: 'kept', node: <Text style={styles.empty}>Calls, alarms, recordings and playing music stay.</Text> }]
      : []),
    ...(muted.length > 0
      ? [{
          key: 'blocked',
          node: (
            <Pressable accessibilityRole="button" accessibilityLabel="Blocked apps" hitSlop={10} onPress={() => setHeld('blocked')}>
              <Text style={styles.history}>{`Blocked apps (${muted.length})`}</Text>
            </Pressable>
          ),
        }]
      : []),
  ];
  return (
    <View style={styles.page}>
      <SoftList entries={entries} ways={ways} gap={space.md} />
      {popup}
      <Fading shown={!open} style={styles.foot}>
        <Arrives order={5}>
          <NcFoot
            look={pane}
            onOpened={onOpened}
            clear={
              nc.clear === 'foot' && access &&
              (undoes ? <UndoButton narrow ms={UNDO_MS} onUndo={undo} /> : clears && <ClearButton kind="foot" count={clearable.length} look={pane} onClear={clearAll} />)
            }
          />
        </Arrives>
      </Fading>
    </View>
  );
}

// Words on the light background.

const styles = themed(() => ({
  page: { flexGrow: 1, gap: space.md },
  close: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  count: { position: 'absolute', top: -7, right: -7, minWidth: 19, height: 19, paddingHorizontal: 4, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8E8EE' },
  countText: { color: '#222222', fontSize: 12, fontWeight: '700' },
  date: { color: 'rgba(255,255,255,0.8)', fontSize: 16, fontWeight: '700', marginTop: space.sm, marginBottom: 6, marginHorizontal: space.xs },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.xs, paddingTop: space.sm },
  heading: { flex: 1, color: '#FFFFFF', fontSize: 24, fontWeight: '700' },
  clearAll: { minHeight: 36, justifyContent: 'center', paddingHorizontal: space.md, borderRadius: 18 },
  main: { backgroundColor: '#0A6FE8' },
  mainText: { color: '#FFFFFF' },
  empty: { color: '#FFFFFF', fontSize: 13, textAlign: 'center' },
  history: { color: 'rgba(255,255,255,0.68)', fontSize: 13, textAlign: 'center' },
  card: { borderRadius: 34 },
  under: { height: 8, marginHorizontal: 20, borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
  underEdge: { borderTopWidth: 0, boxShadow: '0px 5px 10px rgba(90,74,138,0.14)' },
  underTwo: { marginHorizontal: 32, opacity: 0.7 },
  // Pushed to the bottom when the list is short.
  foot: { marginTop: 'auto' },
  appName: { flex: 1, color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
  below: { marginTop: space.xs - space.md, paddingHorizontal: space.md, paddingBottom: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  press: { flex: 1, minWidth: 0, paddingVertical: space.lg - 1, paddingLeft: space.lg - 1 },
  whole: { paddingRight: space.lg },
  arrow: { marginRight: space.md, width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
  words: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { flex: 1, color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  faint: { color: 'rgba(255,255,255,0.68)', fontSize: 13 },
  text: { color: 'rgba(255,255,255,0.9)', fontSize: 14, lineHeight: 19 },
  action: { alignSelf: 'flex-start', minHeight: 44, maxWidth: '100%', justifyContent: 'center', paddingHorizontal: space.lg, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)' },
  actionText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
}));
