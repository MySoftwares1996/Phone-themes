import {memo, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Animated, FlatList, StyleSheet, View} from 'react-native';
import {Fading, useSwap} from '../../design/Fading';
import {Folding} from '../../design/Folding';
import {reduceMotion} from '../../design/motionPrefs';
import {RESTS_PART, soft} from '../../design/soft';
import {SOFT_SCROLL} from '../../design/softScroll';
import {Text} from '../../design/systemFont';
import {
  Avatar, Confirm, ContextMenu, DropMenu, Empty, GlassTools, GlassWord, Grad, Heading, IconBtn, LargeTitle, Row, SheetAction, TOP_BAR, TopBar, useUnder,
} from '../components/ui';
import {CallTypeIcon} from '../components/CallTypeIcon';
import {Icon} from '../components/Icon';
import {SwipeRow} from '../components/Swipe';
import {Tap} from '../components/Tap';
import {LIST_PERF} from '../components/listPerf';
import {useBar, useBarSpace} from '../components/GlassBar';
import {useFoot, useTopRoom} from '../components/insets';
import {FavouriteRow, PersonPreview, useFavourites} from './Favourites';
import {PermissionCard} from './PermissionCard';
import {useContactUI} from '../contacts/ContactUI';
import {useData} from '../data';
import {useDial} from '../dialing';
import {Native, onFront, quiet} from '../native';
import {P, ask, usePermission} from '../permissions';
import {useNeedsDefault} from '../needsDefault';
import {usePrefs} from '../prefs';
import {toast} from '../toast';
import {Palette, useTheme} from '../theme';
import {ContactIndex} from '../logic/contacts';
import {formatNumber, isBlankNumber, sameNumber} from '../logic/dial';
import {formatDuration, listTime, relativeTime} from '../logic/format';
import {describeNumber} from '../logic/number';
import {recordedCalls} from '../logic/recordings';
import {useSpamFlags} from '../spamFlags';
import {spamReportUrl} from '../logic/spam';
import {CallEntry, CallGroup, bucketOf, groupCalls, isMissed, typeLabel} from '../logic/recents';

export interface Who {
  title: string;
  name: string | null;
  photo: string | null;
  contactId: number | null;
}

export function resolve(c: CallEntry, index: ContactIndex): Who {
  const contact = isBlankNumber(c.number) ? null : index.find(c.number);
  const name = contact?.name ?? c.name ?? null;
  const title = name ?? (isBlankNumber(c.number) ? 'Private number' : formatNumber(c.number));
  return {title, name, photo: contact?.photoUri ?? null, contactId: contact?.contactId ?? null};
}

const FILTERS = [
  {label: 'All Calls', icon: 'phoneFill', none: 'No Calls', text: 'Calls you make and receive appear here.', sign: 'clockFill'},
  {label: 'Missed', icon: 'missed', none: 'No Missed Calls', text: 'Calls you could not take appear here.', sign: 'missed'},
  {label: 'Unknown Callers', icon: 'personCircle', none: 'No Unknown Callers', text: 'Calls from numbers you have not saved appear here.', sign: 'personCircle'},
  {label: 'Recorded', icon: 'recordRing', none: 'No Recorded Calls', text: 'Calls you record appear here.', sign: 'recordRing'},
] as const;

/** Away for so long, the list starts from the top again. */
const LONG_AWAY_MS = 5 * 60_000;

/** How far a row moves aside for the ring to choose it with. */
const ASIDE = 36;

/**
 * All calls. `together`: with the favourites over them. `missedReq`: another number than before asks for the missed calls
 * alone, from the top.
 */
export function RecentsScreen({missedReq = 0, together = true, onSettings}: {missedReq?: number; together?: boolean; onSettings?: () => void}) {
  const t = useTheme();
  const {recents, index, reload, ready} = useData();
  const newest = recents[0]?.date ?? 0;
  const {call} = useDial();
  const contactUI = useContactUI();
  const needs = useNeedsDefault();
  const perm = usePermission(P.READ_CALL_LOG);
  const {get, set} = usePrefs();
  const fav = useFavourites();
  const room = useTopRoom();
  const barSpace = useBarSpace();
  const foot = useFoot();
  const [filter, setFilter] = useState(missedReq > 0 ? 1 : 0);
  const [choosing, setChoosing] = useState(false);
  const [openDay, setOpenDay] = useState(false);
  const {seen, swap} = useSwap();
  const [under, see] = useUnder(34);
  const [recs, setRecs] = useState<string[]>([]);
  useEffect(() => {
    Native.recordings().then(r => setRecs(r.map(x => x.name))).catch(quiet);
  }, [recents]);
  const [menu, setMenu] = useState<CallGroup | null>(null);
  const [del, setDel] = useState<CallGroup[] | null>(null);
  // Several calls at once: those chosen, by the newest of each row.
  const [picked, setPicked] = useState<Set<number> | null>(null);
  const editing = picked !== null;
  const [aside] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduceMotion()) aside.setValue(editing ? 1 : 0);
    else Animated.spring(aside, {...soft(14), ...RESTS_PART, toValue: editing ? 1 : 0}).start();
  }, [aside, editing]);

  // "Today" and the times turn over at midnight: looked at again each time the phone app comes to the front.
  const [day, setDay] = useState(() => new Date().toDateString());
  useEffect(() => onFront(screen => screen === 'dialer' && setDay(new Date().toDateString())), []);

  const groups = useMemo(() => {
    const recorded = filter === 3 ? recordedCalls(recs) : null;
    return groupCalls(
      filter === 1
        ? recents.filter(r => isMissed(r.type))
        : filter === 2
          ? recents.filter(r => !isBlankNumber(r.number) && !index.find(r.number))
          : recorded
            ? recents.filter(r => !isBlankNumber(r.number) && recorded(r.number, r.name ?? index.find(r.number)?.name))
            : recents,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new day draws every row again
  }, [recents, filter, index, recs, day]);

  const today = useMemo(() => {
    const now = Date.now();
    let calls = 0;
    let missed = 0;
    let talk = 0;
    const hours = new Array<number>(24).fill(0);
    for (const r of recents) {
      if (bucketOf(r.date, now) !== 'today') break; // newest first
      calls++;
      if (isMissed(r.type)) missed++;
      talk += r.durationSec;
      hours[new Date(r.date).getHours()] += r.durationSec;
    }
    return {calls, missed, talk, hours};
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new day starts from nothing
  }, [recents, day]);

  const {onScroll, hide, topSeq} = useBar();
  useEffect(() => {
    hide(editing);
    return () => hide(false);
  }, [hide, editing]);
  const listRef = useRef<FlatList<CallGroup>>(null);
  const toTop = (animated = false) => listRef.current?.scrollToOffset({offset: 0, animated});
  const topped = useRef(topSeq);
  useEffect(() => {
    if (topped.current === topSeq) return;
    topped.current = topSeq;
    toTop(true);
  }, [topSeq]);
  const asked = useRef(missedReq);
  const newestNow = useRef(newest);
  useEffect(() => void (newestNow.current = newest), [newest]);
  useEffect(() => {
    if (asked.current === missedReq) return;
    asked.current = missedReq;
    setPicked(null);
    setFilter(1);
    toTop();
  }, [missedReq]);
  // A call that came while the phone app was away: from the top then. The list stood where it was left, far down,
  // and the missed call of a moment ago was nowhere to be seen. Left for long, it starts from the top as well.
  const away = useRef({left: 0, back: 0});
  useEffect(() => {
    const {left, back} = away.current;
    if (left && newest > left && (left > back || newest < back)) toTop();
  }, [newest]);
  useEffect(
    () =>
      onFront(screen => {
        const now = Date.now();
        const a = away.current;
        if (screen !== 'dialer') {
          if (a.left <= a.back) a.left = now;
          return;
        }
        if (a.left <= a.back) return;
        a.back = now;
        if (newestNow.current > a.left || now - a.left > LONG_AWAY_MS) toTop();
      }),
    [],
  );

  const unknownNumbers = useMemo(() => {
    const out = new Set<string>();
    for (const {latest: c} of groups) {
      if (out.size >= 300) break;
      if (!isBlankNumber(c.number) && !resolve(c, index).name) out.add(c.number);
    }
    return [...out];
  }, [groups, index]);
  const isSpam = useSpamFlags(unknownNumbers);

  // The same from one drawing to the next, so that rows already on screen are left alone.
  const info = useCallback(
    (g: CallGroup) => {
      const who = resolve(g.latest, index);
      if (who.contactId != null) contactUI.openContact(who.contactId);
      else contactUI.openNumber(g.latest.number, g.latest.name);
    },
    [index, contactUI],
  );

  const toggle = useCallback((g: CallGroup) => {
    setPicked(was => {
      const next = new Set(was);
      if (!next.delete(g.latest.id)) next.add(g.latest.id);
      return next;
    });
  }, []);

  const doDelete = async (list: CallGroup[]) => {
    const ok = await Native.deleteCallLog(list.flatMap(g => g.ids));
    toast(ok ? 'Deleted from Recents' : 'Allow call-log access in app settings to delete calls.');
    if (ok) {
      setPicked(null);
      reload();
    }
  };
  const remove = async (list: CallGroup[]) => {
    if ((await Native.hasPermission(P.WRITE_CALL_LOG)) || (await ask(P.WRITE_CALL_LOG))) await doDelete(list);
    else needs.run(() => doDelete(list));
  };

  const view = (classic: number) => ({checked: get('calls_view') === classic, onPress: () => set('calls_view', classic)});
  const menuActions: SheetAction[] = [
    ...FILTERS.map((f, i) => ({label: f.label, icon: f.icon, checked: filter === i, onPress: () => swap(() => setFilter(i))})),
    {label: 'Unified', icon: 'grid', divider: true, ...view(0)},
    {label: 'Classic', icon: 'filter', ...view(1)},
  ];

  const now = FILTERS[filter];
  const going = del?.reduce((n, g) => n + g.count, 0) ?? 0;
  const since = Number(get('missed_seen')) || Number.MAX_SAFE_INTEGER;
  const rowCalls = get('row_calls') === true;
  const header = (
    <View>
      {together ? null : <LargeTitle title={filter ? now.label : 'Recents'} />}
      {together && filter === 0 ? <FavouriteRow favs={fav.favs} editing={editing} onAdd={fav.add} onRemove={fav.remove} onMenu={fav.openMenu} /> : null}
      {filter === 0 && (together || today.calls > 0) ? (
        <Heading
          title={together ? 'Recents' : 'Today'}
          style={together ? undefined : {paddingTop: 2}}
          right={
            today.calls > 0 ? (
              <Tap onPress={() => setOpenDay(o => !o)} accessibilityRole="button" accessibilityState={{expanded: openDay}} accessibilityLabel={`Today: ${today.calls} calls, ${today.missed} missed`} style={{flexDirection: 'row', alignItems: 'center', height: 32}}>
                <Text style={{color: t.sub, fontSize: 15, marginRight: 4}}>{`${together ? 'Today ' : ''}${today.calls} ${today.calls === 1 ? 'call' : 'calls'}${today.talk > 59 ? ` · ${formatMinutes(today.talk)}` : ''}`}</Text>
                <Icon name={openDay ? 'chevronUp' : 'chevronDown'} size={14} color={t.sub} strokeWidth={2.8} />
              </Tap>
            ) : undefined
          }
        />
      ) : null}
      <Folding open={openDay && filter === 0 && today.calls > 0}><TodayCard t={t} {...today} /></Folding>
    </View>
  );

  return (
    <View style={{flex: 1}}>
      {!perm.granted ? (
        <View style={{paddingTop: room + TOP_BAR}}>
          <PermissionCard title="Allow call-log access" body="Dialer needs permission to show your recent calls. It never leaves your phone." blocked={perm.blocked} onPress={perm.request} />
        </View>
      ) : (
        <FlatList
          {...SOFT_SCROLL}
          {...LIST_PERF}
          ref={listRef}
          data={groups}
          extraData={picked}
          onScroll={e => {
            see(e.nativeEvent.contentOffset.y);
            onScroll?.(e);
          }}
          scrollEventThrottle={32}
          ListHeaderComponent={header}
          ListEmptyComponent={!ready ? undefined : <Empty icon={now.sign} title={now.none} text={now.text} />}
          contentContainerStyle={{paddingTop: room + TOP_BAR, paddingBottom: barSpace}}
          keyExtractor={g => `g-${g.latest.id}`}
          renderItem={({item: g}) => (
            <Animated.View style={{opacity: seen}}>
              <CallRow
                t={t}
                g={g}
                who={resolve(g.latest, index)}
                spam={isSpam(g.latest.number)}
                fresh={isMissed(g.latest.type) && g.latest.date > since}
                chosen={picked ? picked.has(g.latest.id) : null}
                rowCalls={rowCalls}
                aside={aside}
                onCall={call}
                onInfo={info}
                onMenu={setMenu}
                onDelete={one => setDel([one])}
                onToggle={toggle}
              />
            </Animated.View>
          )}
        />
      )}
      <TopBar
        room={room}
        color={t.bg}
        title={editing ? (picked.size ? `${picked.size} Selected` : 'Select Calls') : filter ? now.label : together ? 'Calls' : 'Recents'}
        shown={together || under || editing}
        left={editing ? <IconBtn filled icon="check" label="Done" onPress={() => setPicked(null)} /> : groups.length > 0 && perm.granted ? <GlassWord label="Edit" onPress={() => setPicked(new Set())} /> : undefined}
        right={
          editing ? undefined : (
            <GlassTools>
              <IconBtn icon="settings" label="Settings" box={40} size={21} onPress={() => onSettings?.()} />
              <View style={filter ? {backgroundColor: t.primary, borderRadius: 19} : undefined}>
                <IconBtn icon="filter" label={`Filter, now ${now.label}`} box={38} size={22} color={filter ? t.onPrimary : undefined} onPress={() => setChoosing(true)} />
              </View>
            </GlassTools>
          )
        }
      />
      <DropMenu visible={choosing} onClose={() => setChoosing(false)} top={room + 4} actions={menuActions} />
      <Fading shown={editing} style={{position: 'absolute', left: 0, right: 0, bottom: 0, height: barSpace, paddingHorizontal: 20, paddingBottom: foot + 10, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between'}}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill}><Grad from={`${t.bg}00`} mid={`${t.bg}B3`} to={t.bg} /></View>
        <GlassWord
          label={picked?.size === groups.length ? 'Deselect All' : 'Select All'}
          onPress={() => setPicked(was => (was?.size === groups.length ? new Set() : new Set(groups.map(g => g.latest.id))))}
        />
        <View style={{opacity: picked?.size ? 1 : 0.45}} pointerEvents={picked?.size ? 'auto' : 'none'}>
          <GlassWord label="Delete" strong color={t.red} onPress={() => setDel(groups.filter(g => picked?.has(g.latest.id)))} />
        </View>
      </Fading>
      <CallMenu group={menu} onClose={() => setMenu(null)} onInfo={info} onDelete={g => setDel([g])} onBlock={n => needs.run(async () => toast((await Native.block(n)) ? 'Number blocked' : "Couldn't block that number."))} />
      <Confirm
        visible={del !== null}
        title={going > 1 ? `Delete these ${going} calls?` : 'Delete this call?'}
        message={going > 1 ? "They're removed from your call history." : "It's removed from your call history."}
        confirm="Delete"
        destructive
        onCancel={() => setDel(null)}
        onConfirm={() => {
          const list = del;
          setDel(null);
          if (list) remove(list);
        }}
      />
      {fav.overlays}
      {needs.dialog}
    </View>
  );
}

/** "24 min", "1 h 5 min". */
function formatMinutes(sec: number) {
  const min = Math.round(sec / 60);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
}

/** Today at a glance: talk time, calls and missed ones, and when in the day was talked, as bars. */
function TodayCard({t, calls, missed, talk, hours}: {t: Palette; calls: number; missed: number; talk: number; hours: number[]}) {
  const now = new Date().getHours();
  const max = Math.max(1, ...hours.slice(0, now + 1));
  const facts: [string, string, string?][] = [[formatMinutes(talk), 'talk time'], [String(calls), calls === 1 ? 'call' : 'calls'], [String(missed), 'missed', missed ? t.red : undefined]];
  return (
    <View style={{marginHorizontal: 20, marginTop: 4, marginBottom: 10, padding: 18, borderRadius: 26, backgroundColor: t.dark ? t.card : t.round}} accessible accessibilityLabel={`Today: ${calls} calls, ${missed} missed, talk time ${formatDuration(talk)}`}>
      <View style={{flexDirection: 'row'}}>
        {facts.map(([value, name, color]) => (
          <View key={name} style={{flex: 1}}>
            <Text style={{color: color ?? t.text, fontSize: 22, fontWeight: '700', letterSpacing: -0.4, fontVariant: ['tabular-nums']}}>{value}</Text>
            <Text style={{color: t.sub, fontSize: 13.5}}>{name}</Text>
          </View>
        ))}
      </View>
      <View style={{height: 46, flexDirection: 'row', alignItems: 'flex-end', marginTop: 16}}>
        {hours.map((v, h) => (
          <View key={h} style={{flex: 1, alignItems: 'center'}}>
            <View style={{width: 5, borderRadius: 2.5, height: Math.max(5, (v / max) * 46), backgroundColor: v ? t.green : t.fillStrong, opacity: h > now ? 0.5 : 1}} />
          </View>
        ))}
      </View>
      <View style={{flexDirection: 'row', justifyContent: 'space-between', marginTop: 6}}>
        {['12 am', '6 am', '12 pm', '6 pm', ' '].map(x => <Text key={x} style={{color: t.sub, fontSize: 12}}>{x}</Text>)}
      </View>
    </View>
  );
}

const CallRow = memo(CallRowBase, (a, b) =>
  a.t === b.t && a.g === b.g && a.spam === b.spam && a.fresh === b.fresh && a.chosen === b.chosen && a.rowCalls === b.rowCalls && a.who.title === b.who.title && a.who.name === b.who.name && a.who.photo === b.who.photo && a.who.contactId === b.who.contactId && a.onCall === b.onCall && a.onInfo === b.onInfo);

/** One caller: who, which way and when, and a button to call. `chosen`: whether it is ticked, while several are chosen. */
function CallRowBase({
  t, g, who, spam, fresh, chosen, rowCalls, aside, onCall, onInfo, onMenu, onDelete, onToggle,
}: {
  t: Palette; g: CallGroup; who: Who; spam: boolean; fresh: boolean; chosen: boolean | null; rowCalls: boolean; aside: Animated.Value;
  onCall: (n: string) => void; onInfo: (g: CallGroup) => void; onMenu: (g: CallGroup) => void; onDelete: (g: CallGroup) => void; onToggle: (g: CallGroup) => void;
}) {
  const c = g.latest;
  const missed = isMissed(c.type);
  const has = !isBlankNumber(c.number);
  const info = has && !who.name ? describeNumber(c.number) : null;
  const place = info && info.kind !== 'unknown' ? info.label : null;
  const title = who.title + (g.count > 1 ? ` (${g.count})` : '');
  const line = who.name && has ? formatNumber(c.number) : !who.name && spam ? 'Suspected Spam' : place;
  const choosing = chosen !== null;
  return (
    <SwipeRow
      round
      enabled={has && !choosing}
      start={{icon: 'phoneFill', label: 'Call', color: t.green, onPress: () => onCall(c.number)}}
      end={[
        {icon: 'messageFill', label: 'Message', color: t.primary, onPress: () => Native.sendSms(c.number)},
        {icon: 'trashFill', label: 'Delete', color: t.red, onPress: () => onDelete(g)},
      ]}>
      <View style={{backgroundColor: t.solid, overflow: 'hidden'}}>
        <Animated.View style={{position: 'absolute', left: 20 - ASIDE, top: 0, bottom: 0, justifyContent: 'center', opacity: aside, transform: [{translateX: aside.interpolate({inputRange: [0, 1], outputRange: [0, ASIDE]})}]}}>
          <Ring on={chosen === true} />
        </Animated.View>
        <Animated.View style={{transform: [{translateX: aside.interpolate({inputRange: [0, 1], outputRange: [0, ASIDE]})}]}}>
          <Row
            style={{minHeight: 71, paddingVertical: 10}}
            role={choosing ? 'checkbox' : 'button'}
            onPress={() => (choosing ? onToggle(g) : rowCalls && has ? onCall(c.number) : onInfo(g))}
            onLongPress={choosing ? undefined : () => onMenu(g)}
            left={<Avatar name={who.name} uri={who.photo} size={50} />}
            label={[title, typeLabel(c.type), line, listTime(c.date)].filter(Boolean).join(', ')}
            title={
              <View style={{flexDirection: 'row', alignItems: 'center'}}>
                {fresh ? <View style={{width: 10, height: 10, borderRadius: 5, backgroundColor: t.primary, marginRight: 6}} /> : null}
                <Text numberOfLines={1} style={{flex: 1, color: missed ? t.missed : t.text, fontSize: 17, fontWeight: '600', letterSpacing: -0.2}}>{title}</Text>
                <Text style={{color: t.sub, fontSize: 15, marginLeft: 8}}>{listTime(c.date)}</Text>
              </View>
            }
            subtitle={
              <View style={{flexDirection: 'row', alignItems: 'center', marginTop: 1}}>
                <CallTypeIcon type={c.type} size={14} />
                <Text style={{color: !who.name && spam ? t.orange : t.sub, fontSize: 15, marginLeft: 4, flexShrink: 1}} numberOfLines={1}>{line ?? typeLabel(c.type)}</Text>
              </View>
            }
            right={
              <Animated.View style={{marginLeft: 11, opacity: aside.interpolate({inputRange: [0, 0.6], outputRange: [1, 0], extrapolate: 'clamp'})}} pointerEvents={choosing ? 'none' : 'auto'}>
                {has && !rowCalls ? (
                  <RoundSign icon="phoneFill" label={`Call ${who.title}`} onPress={() => onCall(c.number)} />
                ) : (
                  <IconBtn icon="info" label={`Details for ${who.title}`} color={t.primary} size={23} box={42} onPress={() => onInfo(g)} />
                )}
              </Animated.View>
            }
          />
        </Animated.View>
        <View style={{position: 'absolute', left: 82, right: 20, bottom: 0, height: StyleSheet.hairlineWidth, backgroundColor: t.line}} />
      </View>
    </SwipeRow>
  );
}

/** A blue sign on a round grey button, at the end of a row. */
export function RoundSign({icon, label, onPress}: {icon: 'phoneFill' | 'messageFill'; label: string; onPress: () => void}) {
  const t = useTheme();
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} onPress={onPress} scaleTo={0.88}>
      <View style={{width: 42, height: 42, borderRadius: 21, backgroundColor: t.round, alignItems: 'center', justifyContent: 'center'}}>
        <Icon name={icon} size={20} color={t.primary} />
      </View>
    </Tap>
  );
}

/** The ring before a row that can be chosen, full and ticked once it is. */
function Ring({on}: {on: boolean}) {
  const t = useTheme();
  return (
    <View style={{width: 24, height: 24, borderRadius: 12, borderWidth: on ? 0 : 1.6, borderColor: t.faint, backgroundColor: on ? t.primary : 'transparent', alignItems: 'center', justifyContent: 'center'}}>
      {on ? <Icon name="check" size={15} color={t.onPrimary} strokeWidth={3.4} /> : null}
    </View>
  );
}

/** Long-press menu: a preview of the call and everything you can do with it. */
function CallMenu({
  group, onClose, onInfo, onDelete, onBlock,
}: {
  group: CallGroup | null; onClose: () => void; onInfo: (g: CallGroup) => void; onDelete: (g: CallGroup) => void; onBlock: (n: string) => void;
}) {
  const t = useTheme();
  const {index} = useData();
  const {call} = useDial();
  const contactUI = useContactUI();
  // Keep the last group while the menu animates closed.
  const last = useRef<CallGroup | null>(null);
  if (group) last.current = group;
  const g = group ?? last.current;
  if (!g) return null;
  const c = g.latest;
  const who = resolve(c, index);
  const has = !isBlankNumber(c.number);
  const actions: SheetAction[] = has
    ? [
        {label: 'Call', icon: 'phoneFill', onPress: () => call(c.number)},
        {label: 'Message', icon: 'messageFill', onPress: () => Native.sendSms(c.number)},
        {label: 'Copy Number', icon: 'copy', onPress: () => Native.copyText(c.number).then(() => toast('Number copied')).catch(quiet)},
        who.contactId != null
          ? {label: 'Open Contact', icon: 'personCircle', onPress: () => onInfo(g), divider: true}
          : {label: 'Add to Contacts', icon: 'userPlus', onPress: () => contactUI.offerAdd(c.number), divider: true},
        {label: 'Report Spam & Block', icon: 'block', destructive: true, onPress: () => onBlock(c.number), divider: true},
        {
          label: 'Share with Community List', icon: 'share',
          onPress: async () => {
            Native.openUrl(spamReportUrl(c.number)).catch(quiet);
          },
        },
        {label: 'Delete from Recents', icon: 'trashFill', destructive: true, onPress: () => onDelete(g)},
      ]
    : [
        {label: 'Details', icon: 'info', onPress: () => onInfo(g)},
        {label: 'Delete from Recents', icon: 'trashFill', destructive: true, onPress: () => onDelete(g), divider: true},
      ];
  return (
    <ContextMenu
      visible={group !== null}
      onClose={onClose}
      actions={actions}
      preview={
        <PersonPreview name={who.title} uri={who.photo} line={`${typeLabel(c.type)} · ${relativeTime(c.date)}${c.durationSec > 0 ? ` · ${formatDuration(c.durationSec)}` : ''}`}>
          {has ? <HistoryStats t={t} number={c.number} /> : null}
        </PersonPreview>
      }
    />
  );
}

/** Calls, talk time and missed calls with one number, shown in the long-press preview. */
function HistoryStats({t, number}: {t: Palette; number: string}) {
  const {recents} = useData();
  const h = useMemo(() => {
    let calls = 0;
    let talk = 0;
    let missed = 0;
    for (const r of recents) {
      if (!sameNumber(r.number, number)) continue;
      calls++;
      talk += r.durationSec;
      if (isMissed(r.type)) missed++;
    }
    return {calls, talk, missed};
  }, [recents, number]);
  const cells: [string, string][] = [[String(h.calls), 'calls'], [h.talk > 0 ? formatDuration(h.talk) : '0s', 'talk time'], [String(h.missed), 'missed']];
  return (
    <View style={{flexDirection: 'row', paddingHorizontal: 16, paddingBottom: 16, gap: 8}}>
      {cells.map(([v, l]) => (
        <View key={l} style={{flex: 1, backgroundColor: t.sheetCard, borderRadius: 18, paddingVertical: 9, alignItems: 'center'}}>
          <Text style={{color: l === 'missed' && h.missed > 0 ? t.red : t.text, fontSize: 17, fontWeight: '600'}}>{v}</Text>
          <Text style={{color: t.sub, fontSize: 13, marginTop: 1}}>{l}</Text>
        </View>
      ))}
    </View>
  );
}
