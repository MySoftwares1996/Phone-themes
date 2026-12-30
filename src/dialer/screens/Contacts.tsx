import {memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState} from 'react';
import {FlatList, StyleSheet, TextInputInstance, View, PanResponder} from 'react-native';
import { SOFT_SCROLL } from '../../design/softScroll';
import {Text} from '../../design/systemFont';
import {Avatar, Button, ContextMenu, Empty, Glass, Row, SearchField, SheetAction} from '../components/ui';
import {SwipeRow} from '../components/Swipe';
import {PermissionCard} from './PermissionCard';
import {useContactUI} from '../contacts/ContactUI';
import {useData} from '../data';
import {useDial} from '../dialing';
import {Native, quiet} from '../native';
import {P, ask, usePermission} from '../permissions';
import {toast} from '../toast';
import {Palette, useTheme} from '../theme';
import {ContactPerson, toPeople} from '../logic/contacts';
import {digitsOnly, formatNumber} from '../logic/dial';
import {BAR_SPACE, useBar} from '../components/GlassBar';

const HEADER_H = 38;
const ROW_H = 64;
const LETTER_H = 17;

type Item = {kind: 'letter'; letter: string} | {kind: 'person'; p: ContactPerson; first: boolean; last: boolean};

const letterOf = (name: string) => {
  const c = name.trim().charAt(0).toUpperCase();
  return c >= 'A' && c <= 'Z' ? c : '#';
};

export function ContactsScreen() {
  const t = useTheme();
  const {contacts, reload, ready} = useData();
  const {call} = useDial();
  const contactUI = useContactUI();
  const perm = usePermission(P.READ_CONTACTS);
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query); // typing stays instant; filtering catches up
  const [menu, setMenu] = useState<ContactPerson | null>(null);
  const people = useMemo(() => toPeople(contacts), [contacts]);

  const {items, offsets, letters} = useMemo(() => {
    const q = deferred.trim();
    const digits = digitsOnly(q).replace(/\D/g, '');
    const words = q.toLowerCase();
    const list = q ? people.filter(p => p.name.toLowerCase().includes(words) || (digits.length > 0 && p.numbers.some(n => digitsOnly(n).includes(digits)))) : people;
    // "#" (names that don't start with A–Z) goes last, like iOS.
    let sorted = list;
    if (!q) {
      const named: ContactPerson[] = [];
      const others: ContactPerson[] = [];
      for (const p of list) (letterOf(p.name) === '#' ? others : named).push(p);
      sorted = named.concat(others);
    }
    const first = sorted.map(p => letterOf(p.name));
    const out: Item[] = [];
    const offs: number[] = [];
    const index: {letter: string; at: number}[] = [];
    let y = 0;
    sorted.forEach((p, i) => {
      const L = first[i];
      const prev = first[i - 1] ?? null;
      const next = first[i + 1] ?? null;
      if (!q && L !== prev) {
        index.push({letter: L, at: out.length});
        out.push({kind: 'letter', letter: L});
        offs.push(y);
        y += HEADER_H;
      }
      out.push({kind: 'person', p, first: q ? i === 0 : L !== prev, last: q ? i === sorted.length - 1 : L !== next});
      offs.push(y);
      y += ROW_H;
    });
    return {items: out, offsets: offs, letters: index};
  }, [people, deferred]);

  // The shrunken tab bar's search button: jump to the top and open the keyboard on the search field.
  const {onScroll, searchSeq} = useBar();
  const listRef = useRef<FlatList<Item>>(null);
  const searchRef = useRef<TextInputInstance>(null);
  useEffect(() => {
    if (!searchSeq) return;
    listRef.current?.scrollToOffset({offset: 0, animated: true});
    searchRef.current?.focus();
  }, [searchSeq]);

  const getItemLayout = useCallback(
    (_: unknown, i: number) => ({length: items[i]?.kind === 'letter' ? HEADER_H : ROW_H, offset: offsets[i] ?? 0, index: i}),
    [items, offsets],
  );
  const jump = useCallback((at: number) => listRef.current?.scrollToOffset({offset: offsets[at] ?? 0, animated: false}), [offsets]);
  const open = useCallback((p: ContactPerson) => contactUI.openContact(p.contactId), [contactUI]);

  const setStar = async (p: ContactPerson) => {
    const ok = ((await Native.hasPermission(P.WRITE_CONTACTS)) || (await ask(P.WRITE_CONTACTS))) && (await Native.setStarred(p.contactId, !p.starred));
    if (ok) {
      toast(p.starred ? 'Removed from Favourites' : 'Added to Favourites');
      reload();
    } else toast('Allow contacts access to change favourites.');
  };

  if (!perm.granted) {
    return <PermissionCard title="Allow contacts access" body="Dialer needs permission to show names and photos for your contacts. They never leave your phone." blocked={perm.blocked} onPress={perm.request} />;
  }

  const menuActions: SheetAction[] = menu
    ? [
        {label: 'Call', icon: 'phoneFill', onPress: () => call(menu.numbers[0])},
        {label: 'Message', icon: 'messageFill', onPress: () => Native.sendSms(menu.numbers[0])},
        {label: 'Copy Number', icon: 'copy', onPress: () => Native.copyText(menu.numbers[0]).then(() => toast('Number copied')).catch(quiet)},
        {label: menu.starred ? 'Remove from Favourites' : 'Add to Favourites', icon: menu.starred ? 'starFilled' : 'star', onPress: () => setStar(menu), divider: true},
        {label: 'Edit Contact', icon: 'edit', onPress: () => contactUI.editContact(menu.contactId)},
      ]
    : [];

  return (
    <View style={{flex: 1}}>
      <SearchField value={query} onChange={setQuery} placeholder={people.length ? `Search ${people.length} contacts` : 'Search'} inputRef={searchRef} style={{marginHorizontal: 16, marginTop: 6, marginBottom: 6}} />
      <FlatList {...SOFT_SCROLL}
        ref={listRef}
        data={items}
        keyExtractor={it => (it.kind === 'letter' ? `l-${it.letter}` : `p-${it.p.contactId}`)}
        getItemLayout={getItemLayout}
        initialNumToRender={16}
        maxToRenderPerBatch={16}
        windowSize={11}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onScroll={onScroll}
        scrollEventThrottle={32}
        contentContainerStyle={{paddingBottom: BAR_SPACE, paddingRight: letters.length > 1 ? 12 : 0}}
        ListEmptyComponent={
          !ready ? undefined : query ? (
            <Empty icon="search" title="No Results" text={`No contacts match "${query.trim()}".`} />
          ) : (
            <Empty icon="person" title="No Contacts" text="People you add appear here." action={<Button label="Create Contact" icon="userPlus" onPress={() => contactUI.newContact()} />} />
          )
        }
        renderItem={({item}) =>
          item.kind === 'letter' ? (
            <Text style={{height: HEADER_H, color: t.sub, fontSize: 15, fontWeight: '800', paddingHorizontal: 22, paddingTop: 14}} accessibilityRole="header">{item.letter}</Text>
          ) : (
            <PersonRow t={t} p={item.p} first={item.first} last={item.last} onOpen={open} onCall={call} onMenu={setMenu} />
          )
        }
      />
      {!query && letters.length > 1 ? <Scrubber t={t} letters={letters} onJump={jump} /> : null}
      <ContextMenu
        visible={menu !== null}
        onClose={() => setMenu(null)}
        actions={menuActions}
        preview={
          menu ? (
            <View style={{flexDirection: 'row', alignItems: 'center', padding: 16}}>
              <Avatar name={menu.name} uri={menu.photoUri} size={54} />
              <View style={{flex: 1, marginLeft: 14}}>
                <Text style={{color: t.text, fontSize: 18, fontWeight: '700'}} numberOfLines={1}>{menu.name}</Text>
                <Text style={{color: t.sub, fontSize: 14, marginTop: 2}} numberOfLines={1}>{formatNumber(menu.numbers[0])}</Text>
              </View>
            </View>
          ) : null
        }
      />
    </View>
  );
}

const PersonRow = memo(function PersonRow({
  t, p, first, last, onOpen, onCall, onMenu,
}: {
  t: Palette; p: ContactPerson; first: boolean; last: boolean; onOpen: (p: ContactPerson) => void; onCall: (n: string) => void; onMenu: (p: ContactPerson) => void;
}) {
  return (
    <View
      style={{
        height: ROW_H, marginHorizontal: 16, overflow: 'hidden', backgroundColor: t.solid,
        borderTopLeftRadius: first ? 22 : 0, borderTopRightRadius: first ? 22 : 0,
        borderBottomLeftRadius: last ? 22 : 0, borderBottomRightRadius: last ? 22 : 0,
      }}>
      <SwipeRow
        start={{icon: 'phoneFill', label: 'Call', color: t.green, onPress: () => onCall(p.numbers[0])}}
        end={[{icon: 'messageFill', label: 'Message', color: t.primary, onPress: () => Native.sendSms(p.numbers[0])}]}>
        <Row
          style={{height: ROW_H, minHeight: ROW_H, paddingVertical: 0, backgroundColor: t.solid}}
          onPress={() => onOpen(p)}
          onLongPress={() => onMenu(p)}
          left={<Avatar name={p.name} uri={p.photoUri} size={42} />}
          title={p.name}
          subtitle={formatNumber(p.numbers[0]) + (p.numbers.length > 1 ? `  +${p.numbers.length - 1}` : '')}
          right={p.starred ? <View style={{width: 8, height: 8, borderRadius: 4, backgroundColor: t.star, marginLeft: 6}} /> : undefined}
        />
      </SwipeRow>
      {!last ? <View style={{position: 'absolute', left: 71, right: 0, bottom: 0, height: StyleSheet.hairlineWidth, backgroundColor: t.line}} /> : null}
    </View>
  );
});

/** A–Z index on the right edge: drag along it to jump; a glass bubble shows the letter under your finger. */
function Scrubber({t, letters, onJump}: {t: Palette; letters: {letter: string; at: number}[]; onJump: (at: number) => void}) {
  const [active, setActive] = useState<number | null>(null);
  const last = useRef(-1);
  const pick = (y: number) => {
    const i = Math.max(0, Math.min(letters.length - 1, Math.floor(y / LETTER_H)));
    if (i === last.current) return;
    last.current = i;
    setActive(i);
    onJump(letters[i].at);
  };
  const end = () => {
    last.current = -1;
    setActive(null);
  };
  const live = useRef({pick, end});
  live.current = {pick, end};
  const from = useRef(0);
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: e => {
        from.current = e.nativeEvent.locationY;
        live.current.pick(from.current);
      },
      onPanResponderMove: (_e, g) => live.current.pick(from.current + g.dy),
      onPanResponderRelease: () => live.current.end(),
      onPanResponderTerminate: () => live.current.end(),
      onPanResponderTerminationRequest: () => false,
    }),
  ).current;
  const h = letters.length * LETTER_H;
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, {justifyContent: 'center', alignItems: 'flex-end', paddingBottom: BAR_SPACE / 2}]}>
      {active != null ? (
        <View pointerEvents="none" style={{position: 'absolute', right: 52, top: '50%', marginTop: -BAR_SPACE / 4 - h / 2 + active * LETTER_H - 22}}>
          <Glass blur radius={30} style={{width: 60, height: 60, alignItems: 'center', justifyContent: 'center'}}>
            <Text style={{color: t.primary, fontSize: 28, fontWeight: '800'}}>{letters[active].letter}</Text>
          </Glass>
        </View>
      ) : null}
        <View
          {...pan.panHandlers}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Contact index"
          style={{width: 26, height: h, marginRight: 2, borderRadius: 13, backgroundColor: active != null ? t.fill : 'transparent', alignItems: 'center'}}>
          {/* The letters take no touches, so a touch's height is measured from the strip itself. */}
          <View pointerEvents="none" style={{alignItems: 'center'}}>
          {letters.map((L, i) => (
            <Text key={L.letter} style={{height: LETTER_H, lineHeight: LETTER_H, fontSize: 12.5, fontWeight: '700', color: active === i ? t.text : t.primary}}>
              {L.letter}
            </Text>
          ))}
          </View>
        </View>
    </View>
  );
}
