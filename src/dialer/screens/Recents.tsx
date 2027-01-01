import {memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState} from 'react';
import {Animated, FlatList, ScrollView, StyleSheet, TextInputInstance, View} from 'react-native';
import {useSwap} from '../../design/Fading';
import {Folding} from '../../design/Folding';
import { SOFT_SCROLL } from '../../design/softScroll';
import {Text} from '../../design/systemFont';
import {Avatar, Chip, Confirm, ContextMenu, Empty, Glass, IconBtn, Row, SearchField, SheetAction} from '../components/ui';
import {CallTypeIcon} from '../components/CallTypeIcon';
import {SwipeRow} from '../components/Swipe';
import {LIST_PERF} from '../components/listPerf';
import {BAR_SPACE, useBar} from '../components/GlassBar';
import {PermissionCard} from './PermissionCard';
import {useContactUI} from '../contacts/ContactUI';
import {useData} from '../data';
import {useDial} from '../dialing';
import {Native, onFront, quiet} from '../native';
import {P, ask, usePermission} from '../permissions';
import {useNeedsDefault} from '../needsDefault';
import {toast} from '../toast';
import {Palette, useTheme} from '../theme';
import {ContactIndex} from '../logic/contacts';
import {formatNumber, digitsOnly, isBlankNumber, sameNumber} from '../logic/dial';
import {formatDuration, listTime, relativeTime} from '../logic/format';
import {describeNumber} from '../logic/number';
import {recordedCalls} from '../logic/recordings';
import {useSpamFlags} from '../spamFlags';
import {spamReportUrl} from '../logic/spam';
import {CallEntry, CallGroup, bucketOf, groupCalls, isMissed, toRows, typeLabel} from '../logic/recents';

interface Who {
  title: string;
  name: string | null;
  photo: string | null;
  contactId: number | null;
}

function resolve(c: CallEntry, index: ContactIndex): Who {
  const contact = isBlankNumber(c.number) ? null : index.find(c.number);
  const name = contact?.name ?? c.name ?? null;
  const title = name ?? (isBlankNumber(c.number) ? 'Private number' : formatNumber(c.number));
  return {title, name, photo: contact?.photoUri ?? null, contactId: contact?.contactId ?? null};
}

const HEADERS = {today: 'Today', yesterday: 'Yesterday', earlier: 'Earlier'};
const FILTERS = ['All', 'Missed', 'Unknown', 'Recorded'] as const;

/** Away for so long, the list starts from the top again. */
const LONG_AWAY_MS = 5 * 60_000;

type Item = {kind: 'header'; bucket: keyof typeof HEADERS} | {kind: 'group'; group: CallGroup; first: boolean; last: boolean};

/** `missedReq`: another number than before asks for the missed calls alone, from the top. */
export function RecentsScreen({missedReq = 0}: {missedReq?: number}) {
  const t = useTheme();
  const {recents, index, reload, ready} = useData();
  const newest = recents[0]?.date ?? 0;
  const {call} = useDial();
  const contactUI = useContactUI();
  const needs = useNeedsDefault();
  const perm = usePermission(P.READ_CALL_LOG);
  const [filter, setFilter] = useState(missedReq > 0 ? 1 : 0);
  const {seen, swap} = useSwap();
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query);
  const [recs, setRecs] = useState<string[]>([]);
  useEffect(() => {
    Native.recordings().then(r => setRecs(r.map(x => x.name))).catch(quiet);
  }, [recents]);
  const [menu, setMenu] = useState<CallGroup | null>(null);
  const [del, setDel] = useState<CallGroup | null>(null);

  // "Today" and the times turn over at midnight: looked at again each time the phone app comes to the front.
  const [day, setDay] = useState(() => new Date().toDateString());
  useEffect(() => onFront(screen => screen === 'dialer' && setDay(new Date().toDateString())), []);

  const groups = useMemo(() => {
    const recorded = filter === 3 ? recordedCalls(recs) : null;
    const base = groupCalls(
      filter === 1
        ? recents.filter(r => isMissed(r.type))
        : filter === 2
          ? recents.filter(r => !isBlankNumber(r.number) && !index.find(r.number))
          : recorded
            ? recents.filter(r => !isBlankNumber(r.number) && recorded(r.number, r.name ?? index.find(r.number)?.name))
            : recents,
    );
    const q = deferred.trim();
    if (!q) return base;
    const digits = digitsOnly(q).replace(/\D/g, '');
    const words = q.toLowerCase();
    return base.filter(g => {
      const who = resolve(g.latest, index);
      return who.name?.toLowerCase().includes(words) === true || (digits.length > 0 && digitsOnly(g.latest.number).includes(digits));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new day draws every row again
  }, [recents, filter, deferred, index, recs, day]);

  const items = useMemo<Item[]>(() => {
    const rows = toRows(groups, Date.now());
    return rows.map((r, i) =>
      r.kind === 'header'
        ? r
        : {kind: 'group', group: r.group, first: rows[i - 1]?.kind !== 'group', last: rows[i + 1]?.kind !== 'group'},
    );
  }, [groups]);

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
  const missedCount = useMemo(() => recents.filter(r => isMissed(r.type)).length, [recents]);

  // The shrunken tab bar's search button: jump to the top and open the keyboard on the search field.
  const {onScroll, searchSeq} = useBar();
  const listRef = useRef<FlatList<Item>>(null);
  const searchRef = useRef<TextInputInstance>(null);
  const asked = useRef(missedReq);
  const newestNow = useRef(newest);
  useEffect(() => void (newestNow.current = newest), [newest]);
  useEffect(() => {
    if (asked.current === missedReq) return;
    asked.current = missedReq;
    setQuery('');
    setFilter(1);
    listRef.current?.scrollToOffset({offset: 0, animated: false});
  }, [missedReq]);
  // A call that came while the phone app was away: from the top then. The list stood where it was left, far down,
  // and the missed call of a moment ago was nowhere to be seen. Left for long, it starts from the top as well.
  const away = useRef({left: 0, back: 0});
  useEffect(() => {
    const {left, back} = away.current;
    if (left && newest > left && (left > back || newest < back)) listRef.current?.scrollToOffset({offset: 0, animated: false});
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
        if (newestNow.current > a.left || now - a.left > LONG_AWAY_MS) listRef.current?.scrollToOffset({offset: 0, animated: false});
      }),
    [],
  );
  useEffect(() => {
    if (!searchSeq) return;
    listRef.current?.scrollToOffset({offset: 0, animated: true});
    searchRef.current?.focus();
  }, [searchSeq]);

  const unknownNumbers = useMemo(() => {
    const out = new Set<string>();
    for (const r of items) {
      if (r.kind !== 'group' || out.size >= 300) continue;
      const c = r.group.latest;
      if (!isBlankNumber(c.number) && !resolve(c, index).name) out.add(c.number);
    }
    return [...out];
  }, [items, index]);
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

  const doDelete = async (g: CallGroup) => {
    const ok = await Native.deleteCallLog(g.ids);
    toast(ok ? 'Deleted from Recents' : 'Allow call-log access in app settings to delete calls.');
    if (ok) reload();
  };
  const remove = async (g: CallGroup) => {
    if ((await Native.hasPermission(P.WRITE_CALL_LOG)) || (await ask(P.WRITE_CALL_LOG))) await doDelete(g);
    else needs.run(() => doDelete(g));
  };

  const header = (
    <View>
      <SearchField value={query} onChange={setQuery} placeholder="Search" inputRef={searchRef} style={{marginHorizontal: 16, marginTop: 6}} />
      <ScrollView {...SOFT_SCROLL} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{paddingHorizontal: 16, paddingVertical: 12, gap: 8}}>
        {FILTERS.map((f, i) => (
          <Chip
            key={f}
            label={f}
            icon={i === 1 ? 'missed' : i === 2 ? 'person' : undefined}
            count={i === 1 && missedCount > 0 ? missedCount : undefined}
            selected={filter === i}
            onPress={() => swap(() => setFilter(i))}
          />
        ))}
      </ScrollView>
      <Folding open={!query && filter === 0 && today.calls > 0}><TodayCard t={t} {...today} /></Folding>
    </View>
  );

  return (
    <View style={{flex: 1}}>
      {!perm.granted ? (
        <PermissionCard title="Allow call-log access" body="Dialer needs permission to show your recent calls. It never leaves your phone." blocked={perm.blocked} onPress={perm.request} />
      ) : (
        <FlatList {...SOFT_SCROLL}
          {...LIST_PERF}
          ref={listRef}
          data={items}
          keyboardShouldPersistTaps="handled"
          onScroll={onScroll}
          scrollEventThrottle={32}
          ListHeaderComponent={header}
          ListEmptyComponent={
            !ready ? undefined : <Empty
              icon={filter === 1 ? 'missed' : filter === 3 ? 'record' : 'clock'}
              title={query ? 'No Results' : filter === 1 ? 'No Missed Calls' : filter === 2 ? 'No Unknown Callers' : filter === 3 ? 'No Recorded Calls' : 'No Recents'}
              text={query ? `Nothing matches "${query.trim()}".` : filter === 3 ? 'Calls you record appear here.' : 'Calls you make and receive appear here.'}
            />
          }
          contentContainerStyle={{paddingBottom: BAR_SPACE}}
          keyExtractor={r => (r.kind === 'header' ? `h-${r.bucket}` : `g-${r.group.latest.id}`)}
          renderItem={({item}) => (
            <Animated.View style={{opacity: seen}}>
              {item.kind === 'header' ? (
                <Text style={{color: t.text, fontSize: 20, fontWeight: '700', marginHorizontal: 20, marginTop: 14, marginBottom: 8}} accessibilityRole="header">
                  {HEADERS[item.bucket]}
                </Text>
              ) : (
                <CallRow
                  t={t}
                  g={item.group}
                  first={item.first}
                  last={item.last}
                  who={resolve(item.group.latest, index)}
                  spam={isSpam(item.group.latest.number)}
                  onCall={call}
                  onInfo={info}
                  onMenu={setMenu}
                  onDelete={setDel}
                />
              )}
            </Animated.View>
          )}
        />
      )}
      <CallMenu group={menu} onClose={() => setMenu(null)} onInfo={info} onDelete={setDel} onBlock={n => needs.run(async () => toast((await Native.block(n)) ? 'Number blocked' : "Couldn't block that number."))} />
      <Confirm
        visible={del !== null}
        title={del && del.count > 1 ? `Delete these ${del.count} calls?` : 'Delete this call?'}
        message="They're removed from your call history."
        confirm="Delete"
        destructive
        onCancel={() => setDel(null)}
        onConfirm={() => {
          const g = del;
          setDel(null);
          if (g) remove(g);
        }}
      />
      {needs.dialog}
    </View>
  );
}

/** Today at a glance: talk time big, calls and missed under it, and talk time by hour as bars. */
function TodayCard({t, calls, missed, talk, hours}: {t: Palette; calls: number; missed: number; talk: number; hours: number[]}) {
  const now = new Date().getHours();
  const max = Math.max(1, ...hours.slice(0, now + 1));
  const big = talk >= 3600 ? `${Math.floor(talk / 3600)}h` : talk >= 60 ? `${Math.floor(talk / 60)}` : `${talk}`;
  const unit = talk >= 3600 ? `${Math.floor((talk % 3600) / 60)}m` : talk >= 60 ? 'm' : 's';
  return (
    <Glass radius={26} style={{marginHorizontal: 16, marginBottom: 4, padding: 16, flexDirection: 'row', alignItems: 'flex-end'}} accessible accessibilityLabel={`Today: ${calls} calls, ${missed} missed, talk time ${formatDuration(talk)}`}>
      <View>
        <Text style={{color: t.sub, fontSize: 13, fontWeight: '700', letterSpacing: 1}}>TODAY</Text>
        <View style={{flexDirection: 'row', alignItems: 'flex-end'}}>
          <Text style={{color: t.text, fontSize: 40, fontWeight: '800', letterSpacing: -1.2, fontVariant: ['tabular-nums']}}>{big}</Text>
          <Text style={{color: t.sub, fontSize: 18, fontWeight: '600', marginBottom: 7, marginLeft: 2}}>{unit}</Text>
        </View>
        <Text style={{color: t.sub, fontSize: 13}}>
          {`${calls} ${calls === 1 ? 'call' : 'calls'}`}
          {missed > 0 ? <Text style={{color: t.red, fontWeight: '600'}}>{` · ${missed} missed`}</Text> : null}
        </Text>
      </View>
      <View style={{flex: 1, height: 52, flexDirection: 'row', alignItems: 'flex-end', marginLeft: 18}}>
        {hours.map((v, h) => (
          <View key={h} style={{flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%'}}>
            <View style={{width: 3.5, borderRadius: 2, height: Math.max(3, (v / max) * 52), backgroundColor: h === now ? t.primary : t.dark ? 'rgba(255,255,255,0.22)' : 'rgba(80,90,150,0.28)', opacity: h > now ? 0.35 : 1}} />
          </View>
        ))}
      </View>
    </Glass>
  );
}

const CallRow = memo(CallRowBase, (a, b) =>
  a.t === b.t && a.g === b.g && a.first === b.first && a.last === b.last && a.spam === b.spam && a.who.title === b.who.title && a.who.name === b.who.name && a.who.photo === b.who.photo && a.who.contactId === b.who.contactId && a.onCall === b.onCall && a.onInfo === b.onInfo);

function CallRowBase({
  t, g, first, last, who, spam, onCall, onInfo, onMenu, onDelete,
}: {
  t: Palette; g: CallGroup; first: boolean; last: boolean; who: Who; spam: boolean;
  onCall: (n: string) => void; onInfo: (g: CallGroup) => void; onMenu: (g: CallGroup) => void; onDelete: (g: CallGroup) => void;
}) {
  const c = g.latest;
  const missed = isMissed(c.type);
  const has = !isBlankNumber(c.number);
  const info = has && !who.name ? describeNumber(c.number) : null;
  const place = info && info.kind !== 'unknown' ? info.label : null;
  const title = who.title + (g.count > 1 ? ` (${g.count})` : '');
  const line = who.name && has ? formatNumber(c.number) : !who.name && spam ? 'Suspected spam' : place;
  return (
    <View
      style={{
        marginHorizontal: 16, overflow: 'hidden', backgroundColor: t.solid,
        borderTopLeftRadius: first ? 22 : 0, borderTopRightRadius: first ? 22 : 0,
        borderBottomLeftRadius: last ? 22 : 0, borderBottomRightRadius: last ? 22 : 0,
      }}>
      <SwipeRow
        enabled={has}
        start={{icon: 'phoneFill', label: 'Call', color: t.green, onPress: () => onCall(c.number)}}
        end={[
          {icon: 'messageFill', label: 'Message', color: t.primary, onPress: () => Native.sendSms(c.number)},
          {icon: 'trash', label: 'Delete', color: t.red, onPress: () => onDelete(g)},
        ]}>
        <Row
          style={{backgroundColor: t.solid}}
          onPress={() => (has ? onCall(c.number) : onInfo(g))}
          onLongPress={() => onMenu(g)}
          left={<Avatar name={who.name} uri={who.photo} size={44} ring={missed ? t.red : undefined} />}
          label={[title, typeLabel(c.type), line, listTime(c.date)].filter(Boolean).join(', ')}
          title={title}
          titleColor={missed ? t.missed : undefined}
          subtitle={
            <View style={{flexDirection: 'row', alignItems: 'center', marginTop: 2}}>
              <CallTypeIcon type={c.type} size={14} />
              <Text style={{color: missed ? t.missed : !who.name && spam ? t.orange : t.sub, fontSize: 13.5, marginLeft: 4, flexShrink: 1}} numberOfLines={1}>
                {line ?? typeLabel(c.type)}
              </Text>
            </View>
          }
          right={
            <View style={{flexDirection: 'row', alignItems: 'center'}}>
              <Text style={{color: t.sub, fontSize: 13.5, marginRight: 2}}>{listTime(c.date)}</Text>
              <IconBtn icon="info" label={`Details for ${who.title}`} color={t.primary} size={22} onPress={() => onInfo(g)} />
            </View>
          }
        />
      </SwipeRow>
      {!last ? <View style={{position: 'absolute', left: 72, right: 0, bottom: 0, height: StyleSheet.hairlineWidth, backgroundColor: t.line}} /> : null}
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
          ? {label: 'Open Contact', icon: 'person', onPress: () => onInfo(g), divider: true}
          : {label: 'Add to Contacts', icon: 'userPlus', onPress: () => contactUI.offerAdd(c.number), divider: true},
        {label: 'Report Spam & Block', icon: 'block', destructive: true, onPress: () => onBlock(c.number), divider: true},
        {
          label: 'Share with Community List', icon: 'share',
          onPress: async () => {
            Native.openUrl(spamReportUrl(c.number)).catch(quiet);
          },
        },
        {label: 'Delete from Recents', icon: 'trash', destructive: true, onPress: () => onDelete(g)},
      ]
    : [
        {label: 'Details', icon: 'info', onPress: () => onInfo(g)},
        {label: 'Delete from Recents', icon: 'trash', destructive: true, onPress: () => onDelete(g), divider: true},
      ];
  return (
    <ContextMenu
      visible={group !== null}
      onClose={onClose}
      actions={actions}
      preview={
        <>
        <View style={{flexDirection: 'row', alignItems: 'center', padding: 16}}>
          <Avatar name={who.name} uri={who.photo} size={54} />
          <View style={{flex: 1, marginLeft: 14}}>
            <Text style={{color: t.text, fontSize: 18, fontWeight: '700'}} numberOfLines={1}>{who.title}</Text>
            <View style={{flexDirection: 'row', alignItems: 'center', marginTop: 3}}>
              <CallTypeIcon type={c.type} size={14} />
              <Text style={{color: isMissed(c.type) ? t.red : t.sub, fontSize: 13.5, marginLeft: 4}} numberOfLines={1}>
                {`${typeLabel(c.type)} · ${relativeTime(c.date)}${c.durationSec > 0 ? ` · ${formatDuration(c.durationSec)}` : ''}`}
              </Text>
            </View>
          </View>
        </View>
        {has ? <HistoryStats t={t} number={c.number} /> : null}
        </>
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
    <View style={{flexDirection: 'row', paddingHorizontal: 12, paddingBottom: 14, gap: 8}}>
      {cells.map(([v, l]) => (
        <View key={l} style={{flex: 1, backgroundColor: t.fill, borderRadius: 14, paddingVertical: 8, alignItems: 'center'}}>
          <Text style={{color: l === 'missed' && h.missed > 0 ? t.red : t.text, fontSize: 17, fontWeight: '800'}}>{v}</Text>
          <Text style={{color: t.sub, fontSize: 13, marginTop: 1}}>{l}</Text>
        </View>
      ))}
    </View>
  );
}
