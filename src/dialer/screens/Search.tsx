import {memo, useDeferredValue, useEffect, useMemo, useRef, useState} from 'react';
import {Animated, Easing, FlatList, Keyboard, StyleSheet, TextInputInstance, View, useWindowDimensions} from 'react-native';
import {lasting} from '../../design/motionPrefs';
import {SOFT_SCROLL} from '../../design/softScroll';
import {Text, TextInput} from '../../design/systemFont';
import {Avatar, Empty, Floating, Grad, Heading, LargeTitle, Page, Row} from '../components/ui';
import {BAR_FOOT, BAR_H, BAR_SIDE, BarTab, useBarSpace} from '../components/GlassBar';
import {CallTypeIcon} from '../components/CallTypeIcon';
import {Icon} from '../components/Icon';
import {Tap} from '../components/Tap';
import {useFoot, useTopRoom} from '../components/insets';
import {LIST_PERF} from '../components/listPerf';
import {useContactUI} from '../contacts/ContactUI';
import {useData} from '../data';
import {useDial} from '../dialing';
import {Palette, useTheme} from '../theme';
import {ContactPerson, toPeople} from '../logic/contacts';
import {digitsOnly, formatNumber, isBlankNumber} from '../logic/dial';
import {listTime} from '../logic/format';
import {digitRange} from '../logic/highlight';
import {describeNumber} from '../logic/number';
import {CallGroup, groupCalls, isMissed, typeLabel} from '../logic/recents';
import {Highlighted} from './Keypad';
import {RoundSign, Who, resolve} from './Recents';

/** At most so many people are offered before anything is typed, and so many calls are found. */
const OFTEN = 8;
const MOST_CALLS = 60;

type Item =
  | {kind: 'head'; title: string}
  | {kind: 'person'; p: ContactPerson; number: string; last: boolean}
  | {kind: 'call'; g: CallGroup; who: Who; last: boolean}
  | {kind: 'number'; number: string};

/** Searching people and calls at once. The field stands at the foot, in reach of the thumb; `from`: the page it was opened on. */
export function SearchScreen({from, onClose}: {from?: BarTab; onClose: () => void}) {
  const t = useTheme();
  const {recents, contacts, index} = useData();
  const {call} = useDial();
  const contactUI = useContactUI();
  const {width} = useWindowDimensions();
  const room = useTopRoom();
  const barSpace = useBarSpace();
  const bottom = useFoot();
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query); // typing stays instant; finding catches up
  const [typing, setTyping] = useState(true);
  const field = useRef<TextInputInstance>(null);
  const [come] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(come, {toValue: 1, duration: lasting(220), easing: Easing.out(Easing.quad), useNativeDriver: true}).start();
  }, [come]);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const people = useMemo(() => toPeople(contacts), [contacts]);
  // Those called most lately: who it will be again, most often.
  const often = useMemo(() => {
    const count = new Map<number, number>();
    for (const r of recents.slice(0, 400)) {
      const c = isBlankNumber(r.number) ? undefined : index.find(r.number);
      if (c) count.set(c.contactId, (count.get(c.contactId) ?? 0) + 1);
    }
    return people.filter(p => count.has(p.contactId)).sort((a, b) => count.get(b.contactId)! - count.get(a.contactId)!).slice(0, OFTEN);
  }, [recents, people, index]);

  const q = deferred.trim().toLowerCase();
  const digits = digitsOnly(q).replace(/\D/g, '');
  const items = useMemo<Item[]>(() => {
    if (!q) return [];
    const out: Item[] = [];
    // At the start of a word first, then anywhere in the name, then by the number.
    const starts: ContactPerson[] = [];
    const inside: ContactPerson[] = [];
    const byNumber: ContactPerson[] = [];
    for (const p of people) {
      const name = p.name.toLowerCase();
      if (name.startsWith(q) || name.includes(` ${q}`)) starts.push(p);
      else if (name.includes(q)) inside.push(p);
      else if (digits && p.numbers.some(n => n.replace(/\D/g, '').includes(digits))) byNumber.push(p);
    }
    const found = [...starts, ...inside, ...byNumber];
    if (found.length) out.push({kind: 'head', title: 'Contacts'});
    found.forEach((p, i) => out.push({kind: 'person', p, number: (digits && p.numbers.find(n => n.replace(/\D/g, '').includes(digits))) || p.numbers[0], last: i === found.length - 1}));
    const calls: {g: CallGroup; who: Who}[] = [];
    for (const g of groupCalls(recents)) {
      if (calls.length >= MOST_CALLS) break;
      const who = resolve(g.latest, index);
      if (who.title.toLowerCase().includes(q) || (digits && !isBlankNumber(g.latest.number) && g.latest.number.replace(/\D/g, '').includes(digits))) calls.push({g, who});
    }
    if (calls.length) out.push({kind: 'head', title: 'Calls'});
    calls.forEach((c, i) => out.push({kind: 'call', ...c, last: i === calls.length - 1}));
    // A whole number that nobody has: it can be called, or kept.
    if (digits.length >= 3 && !/[a-z]/.test(q) && !found.length) out.unshift({kind: 'number', number: digitsOnly(q)});
    return out;
  }, [q, digits, people, recents, index]);

  const side = Math.min(92, (width - 40 - 14 * 3) / 4);
  const foot = (
    <View pointerEvents="box-none" style={{position: 'absolute', left: BAR_SIDE, right: BAR_SIDE, bottom: (typing ? 0 : bottom) + BAR_FOOT, flexDirection: 'row', alignItems: 'center', gap: 10}}>
      {typing || !from ? null : (
        <Tap onPress={onClose} accessibilityRole="button" accessibilityLabel={`Back to ${from.label}`} scaleTo={0.9}>
          <Floating radius={BAR_H / 2} style={{width: BAR_H, height: BAR_H, alignItems: 'center', justifyContent: 'center'}}>
            <Icon name={from.icon} size={26} color={t.text} />
          </Floating>
        </Tap>
      )}
      <Floating radius={typing ? 26 : BAR_H / 2} style={{flex: 1, height: typing ? 52 : BAR_H, flexDirection: 'row', alignItems: 'center', paddingLeft: 18}}>
        <Icon name="search" size={21} color={t.text} strokeWidth={2.3} />
        <TextInput
          ref={field}
          autoFocus
          value={query}
          onChangeText={setQuery}
          placeholder="Contacts and calls"
          placeholderTextColor={t.sub}
          accessibilityLabel="Search contacts and calls"
          returnKeyType="search"
          style={{flex: 1, height: 48, color: t.text, fontSize: 17, paddingHorizontal: 9, paddingVertical: 0}}
        />
        {query ? (
          <Tap accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} onPress={() => setQuery('')} style={{paddingHorizontal: 15}}>
            <View style={{width: 19, height: 19, borderRadius: 9.5, backgroundColor: t.sub, alignItems: 'center', justifyContent: 'center'}}>
              <Icon name="close" size={11} color={t.dark ? '#000' : '#fff'} strokeWidth={3.2} />
            </View>
          </Tap>
        ) : null}
      </Floating>
      {typing ? (
        <Tap onPress={onClose} accessibilityRole="button" accessibilityLabel="Close search" scaleTo={0.9}>
          <Floating radius={26} style={{width: 52, height: 52, alignItems: 'center', justifyContent: 'center'}}>
            <Icon name="close" size={22} color={t.text} strokeWidth={2.4} />
          </Floating>
        </Tap>
      ) : null}
    </View>
  );

  return (
    <Animated.View style={[StyleSheet.absoluteFill, {opacity: come, backgroundColor: t.bg}]}>
      <Page over={foot}>
        <View style={{flex: 1, backgroundColor: t.bg}}>
          <FlatList
            {...SOFT_SCROLL}
            {...LIST_PERF}
            data={items}
            keyExtractor={it => (it.kind === 'person' ? `p-${it.p.contactId}` : it.kind === 'call' ? `c-${it.g.latest.id}` : it.kind === 'head' ? `h-${it.title}` : 'n')}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={{paddingTop: room + 8, paddingBottom: barSpace}}
            ListHeaderComponent={
              q ? undefined : (
                <View>
                  <LargeTitle title="Search" />
                  {often.length ? (
                    <>
                      <Heading title="Often Called" style={{paddingTop: 8, paddingBottom: 10}} />
                      <View style={{flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 20, columnGap: 14, rowGap: 18}}>
                        {often.map(p => (
                          <Tap key={p.contactId} onPress={() => contactUI.openContact(p.contactId)} onLongPress={() => call(p.numbers[0])} scaleTo={0.94} accessibilityRole="button" accessibilityLabel={p.name} accessibilityHint="Press and hold to call" style={{width: side, alignItems: 'center'}}>
                            <Avatar name={p.name} uri={p.photoUri} contactId={p.contactId} size={side - 4} />
                            <Text style={{color: t.text, fontSize: 13.5, marginTop: 7}} numberOfLines={1}>{p.name}</Text>
                          </Tap>
                        ))}
                      </View>
                    </>
                  ) : null}
                </View>
              )
            }
            ListEmptyComponent={q ? <Empty icon="search" title="No Results" text={`Nothing found for “${deferred.trim()}”.`} /> : undefined}
            renderItem={({item}) => {
              if (item.kind === 'head') return <Heading title={item.title} />;
              if (item.kind === 'number') return <NumberFound t={t} number={item.number} onCall={call} onAdd={n => contactUI.offerAdd(n)} />;
              if (item.kind === 'person') return <PersonFound t={t} p={item.p} number={item.number} query={q} last={item.last} onOpen={id => contactUI.openContact(id)} onCall={call} />;
              return <CallFound t={t} g={item.g} who={item.who} query={q} last={item.last} onOpen={() => (item.who.contactId != null ? contactUI.openContact(item.who.contactId) : contactUI.openNumber(item.g.latest.number, item.who.name))} onCall={call} />;
            }}
          />
          {/* Under the clock the rows fade out. */}
          <View pointerEvents="none" style={{position: 'absolute', left: 0, right: 0, top: 0, height: room + 8}}><Grad from={t.bg} mid={`${t.bg}E6`} to={`${t.bg}00`} /></View>
        </View>
      </Page>
    </Animated.View>
  );
}

/** Where the typed words stand in a name. */
function nameRange(query: string, name: string): [number, number] | null {
  const low = name.toLowerCase();
  const at = low.startsWith(query) ? 0 : low.includes(` ${query}`) ? low.indexOf(` ${query}`) + 1 : low.indexOf(query);
  return at < 0 ? null : [at, at + query.length];
}

function Line({t, left}: {t: Palette; left: number}) {
  return <View style={{position: 'absolute', left, right: 20, bottom: 0, height: StyleSheet.hairlineWidth, backgroundColor: t.line}} />;
}

const PersonFound = memo(function PersonFound({t, p, number, query, last, onOpen, onCall}: {t: Palette; p: ContactPerson; number: string; query: string; last: boolean; onOpen: (id: number) => void; onCall: (n: string) => void}) {
  return (
    <View>
      <Row
        role="button"
        onPress={() => onOpen(p.contactId)}
        left={<Avatar name={p.name} uri={p.photoUri} size={46} />}
        label={`${p.name}, ${formatNumber(number)}`}
        title={<Highlighted text={p.name} range={nameRange(query, p.name)} strong={t.primary} style={{color: t.text, fontSize: 17, fontWeight: '600', letterSpacing: -0.2}} />}
        subtitle={<Highlighted text={formatNumber(number)} range={digitRange(query, formatNumber(number))} strong={t.primary} style={{color: t.sub, fontSize: 15, marginTop: 1}} />}
        right={<RoundSign icon="phoneFill" label={`Call ${p.name}`} onPress={() => onCall(number)} />}
      />
      {last ? null : <Line t={t} left={78} />}
    </View>
  );
});

const CallFound = memo(function CallFound({t, g, who, query, last, onOpen, onCall}: {t: Palette; g: CallGroup; who: Who; query: string; last: boolean; onOpen: () => void; onCall: (n: string) => void}) {
  const c = g.latest;
  const missed = isMissed(c.type);
  const title = who.title + (g.count > 1 ? ` (${g.count})` : '');
  const style = {color: missed ? t.missed : t.text, fontSize: 17, fontWeight: '600' as const, letterSpacing: -0.2, flex: 1};
  return (
    <View>
      <Row
        role="button"
        onPress={onOpen}
        left={<Avatar name={who.name} uri={who.photo} size={46} />}
        label={`${title}, ${typeLabel(c.type)}, ${listTime(c.date)}`}
        title={
          <View style={{flexDirection: 'row', alignItems: 'center'}}>
            <Highlighted text={title} range={nameRange(query, title) ?? digitRange(query, title)} strong={t.primary} style={style} />
            <Text style={{color: t.sub, fontSize: 15, marginLeft: 8}}>{listTime(c.date)}</Text>
          </View>
        }
        subtitle={
          <View style={{flexDirection: 'row', alignItems: 'center', marginTop: 1}}>
            <CallTypeIcon type={c.type} size={14} />
            <Text style={{color: t.sub, fontSize: 15, marginLeft: 4, flexShrink: 1}} numberOfLines={1}>{who.name && !isBlankNumber(c.number) ? formatNumber(c.number) : typeLabel(c.type)}</Text>
          </View>
        }
        right={isBlankNumber(c.number) ? undefined : <View style={{marginLeft: 11}}><RoundSign icon="phoneFill" label={`Call ${who.title}`} onPress={() => onCall(c.number)} /></View>}
      />
      {last ? null : <Line t={t} left={78} />}
    </View>
  );
});

/** A number nobody has: call it, or keep it. */
function NumberFound({t, number, onCall, onAdd}: {t: Palette; number: string; onCall: (n: string) => void; onAdd: (n: string) => void}) {
  const info = describeNumber(number);
  return (
    <Row
      role="button"
      onPress={() => onCall(number)}
      left={<Avatar name={null} size={46} />}
      title={formatNumber(number)}
      subtitle={info.kind === 'unknown' ? 'Not in your contacts' : info.label}
      right={
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
          {info.kind === 'emergency' ? null : (
            <Tap onPress={() => onAdd(number)} accessibilityRole="button" accessibilityLabel="Add to contacts" scaleTo={0.88} style={{width: 42, height: 42, borderRadius: 21, backgroundColor: t.round, alignItems: 'center', justifyContent: 'center'}}>
              <Icon name="userPlus" size={21} color={t.primary} />
            </Tap>
          )}
          <RoundSign icon="phoneFill" label={`Call ${formatNumber(number)}`} onPress={() => onCall(number)} />
        </View>
      }
    />
  );
}
