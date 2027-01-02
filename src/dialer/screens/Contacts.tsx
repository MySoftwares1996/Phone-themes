import {memo, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {FlatList, PanResponder, StyleSheet, View} from 'react-native';
import { SOFT_SCROLL } from '../../design/softScroll';
import {Text} from '../../design/systemFont';
import {Avatar, Button, ContextMenu, Empty, Glass, IconBtn, LargeTitle, Row, SheetAction, TOP_BAR, TopBar, useUnder} from '../components/ui';
import {Icon} from '../components/Icon';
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
import {formatNumber} from '../logic/dial';
import {useBar, useBarSpace} from '../components/GlassBar';
import {useTopRoom} from '../components/insets';
import {PersonPreview} from './Favourites';

const TITLE_H = 52;
const HEADER_H = 40;
const ROW_H = 56;
const LETTER_H = 15.5;

type Item = {kind: 'letter'; letter: string} | {kind: 'person'; p: ContactPerson; last: boolean};

const letterOf = (name: string) => {
  const c = name.trim().charAt(0).toUpperCase();
  return c >= 'A' && c <= 'Z' ? c : '#';
};

/** Everybody, by their first letter. Searching has a page of its own. */
export function ContactsScreen({onSettings}: {onSettings?: () => void}) {
  const t = useTheme();
  const {contacts, reload, ready} = useData();
  const {call} = useDial();
  const contactUI = useContactUI();
  const perm = usePermission(P.READ_CONTACTS);
  const room = useTopRoom();
  const barSpace = useBarSpace();
  const [under, see] = useUnder(34);
  const [menu, setMenu] = useState<ContactPerson | null>(null);
  const people = useMemo(() => toPeople(contacts), [contacts]);

  const {items, offsets, letters} = useMemo(() => {
    // "#" (names that don't start with A–Z) goes last, like iOS.
    const named: ContactPerson[] = [];
    const others: ContactPerson[] = [];
    for (const p of people) (letterOf(p.name) === '#' ? others : named).push(p);
    const sorted = named.concat(others);
    const first = sorted.map(p => letterOf(p.name));
    const out: Item[] = [];
    const offs: number[] = [];
    const index: {letter: string; at: number}[] = [];
    let y = TITLE_H;
    sorted.forEach((p, i) => {
      const L = first[i];
      if (L !== first[i - 1]) {
        index.push({letter: L, at: out.length});
        out.push({kind: 'letter', letter: L});
        offs.push(y);
        y += HEADER_H;
      }
      out.push({kind: 'person', p, last: L !== first[i + 1]});
      offs.push(y);
      y += ROW_H;
    });
    return {items: out, offsets: offs, letters: index};
  }, [people]);

  const {onScroll, topSeq} = useBar();
  const listRef = useRef<FlatList<Item>>(null);
  const topped = useRef(topSeq);
  useEffect(() => {
    if (topped.current === topSeq) return;
    topped.current = topSeq;
    listRef.current?.scrollToOffset({offset: 0, animated: true});
  }, [topSeq]);

  const getItemLayout = useCallback(
    (_: unknown, i: number) => ({length: items[i]?.kind === 'letter' ? HEADER_H : ROW_H, offset: room + TOP_BAR + (offsets[i] ?? 0), index: i}),
    [items, offsets, room],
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

  const buttons = (
    <TopBar
      room={room}
      color={t.bg}
      title="Contacts"
      shown={under}
      right={<><IconBtn glass icon="settings" label="Settings" onPress={() => onSettings?.()} /><IconBtn glass icon="plus" label="New contact" onPress={() => contactUI.newContact()} /></>}
    />
  );
  if (!perm.granted) {
    return (
      <View style={{flex: 1, paddingTop: room + TOP_BAR}}>
        <LargeTitle title="Contacts" />
        <PermissionCard title="Allow contacts access" body="Dialer needs permission to show names and photos for your contacts. They never leave your phone." blocked={perm.blocked} onPress={perm.request} />
        {buttons}
      </View>
    );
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
      <FlatList
        {...SOFT_SCROLL}
        ref={listRef}
        data={items}
        keyExtractor={it => (it.kind === 'letter' ? `l-${it.letter}` : `p-${it.p.contactId}`)}
        getItemLayout={getItemLayout}
        initialNumToRender={16}
        maxToRenderPerBatch={16}
        windowSize={11}
        onScroll={e => {
          see(e.nativeEvent.contentOffset.y);
          onScroll?.(e);
        }}
        scrollEventThrottle={32}
        contentContainerStyle={{paddingTop: room + TOP_BAR, paddingBottom: barSpace}}
        ListHeaderComponent={<View style={{height: TITLE_H}}><LargeTitle title="Contacts" /></View>}
        ListEmptyComponent={
          !ready ? undefined : <Empty icon="personCircle" title="No Contacts" text="People you add appear here." action={<Button label="Create Contact" icon="userPlus" onPress={() => contactUI.newContact()} />} />
        }
        ListFooterComponent={people.length ? <Text style={{color: t.sub, fontSize: 17, textAlign: 'center', marginTop: 22}}>{`${people.length} ${people.length === 1 ? 'Contact' : 'Contacts'}`}</Text> : undefined}
        renderItem={({item}) =>
          item.kind === 'letter' ? (
            <Text style={{height: HEADER_H, color: t.text, fontSize: 17, fontWeight: '600', paddingHorizontal: 20, paddingTop: 14}} accessibilityRole="header">{item.letter}</Text>
          ) : (
            <PersonRow t={t} p={item.p} last={item.last} onOpen={open} onCall={call} onMenu={setMenu} />
          )
        }
      />
      {letters.length > 1 ? <Scrubber t={t} room={room + TOP_BAR} foot={barSpace} letters={letters} onJump={jump} /> : null}
      {buttons}
      <ContextMenu visible={menu !== null} onClose={() => setMenu(null)} actions={menuActions} preview={menu ? <PersonPreview name={menu.name} uri={menu.photoUri} line={formatNumber(menu.numbers[0])} /> : null} />
    </View>
  );
}

const PersonRow = memo(function PersonRow({
  t, p, last, onOpen, onCall, onMenu,
}: {
  t: Palette; p: ContactPerson; last: boolean; onOpen: (p: ContactPerson) => void; onCall: (n: string) => void; onMenu: (p: ContactPerson) => void;
}) {
  return (
    <SwipeRow
      round
      start={{icon: 'phoneFill', label: 'Call', color: t.green, onPress: () => onCall(p.numbers[0])}}
      end={[{icon: 'messageFill', label: 'Message', color: t.primary, onPress: () => Native.sendSms(p.numbers[0])}]}>
      <View style={{height: ROW_H, backgroundColor: t.solid}}>
        <Row
          style={{height: ROW_H, minHeight: ROW_H, paddingVertical: 0}}
          role="button"
          onPress={() => onOpen(p)}
          onLongPress={() => onMenu(p)}
          left={<Avatar name={p.name} uri={p.photoUri} size={40} />}
          label={p.starred ? `${p.name}, favourite` : p.name}
          title={p.name}
          titleStyle={{fontWeight: '500'}}
          right={p.starred ? <View style={{marginRight: 16}}><Icon name="starFilled" size={13} color={t.star} /></View> : undefined}
        />
        {!last ? <View style={{position: 'absolute', left: 72, right: 20, bottom: 0, height: StyleSheet.hairlineWidth, backgroundColor: t.line}} /> : null}
      </View>
    </SwipeRow>
  );
});

/** A–Z index on the right edge: drag along it to jump; a glass bubble shows the letter under your finger. */
function Scrubber({t, room, foot, letters, onJump}: {t: Palette; /** What floats over the list at its top and its foot. */ room: number; foot: number; letters: {letter: string; at: number}[]; onJump: (at: number) => void}) {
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
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, {justifyContent: 'center', alignItems: 'flex-end', paddingTop: room, paddingBottom: foot}]}>
      {active != null ? (
        <View pointerEvents="none" style={{position: 'absolute', right: 46, top: '50%', marginTop: (room - foot) / 2 - h / 2 + active * LETTER_H - 24}}>
          <Glass blur radius={31} style={{width: 62, height: 62, alignItems: 'center', justifyContent: 'center'}}>
            <Text style={{color: t.text, fontSize: 30, fontWeight: '600'}}>{letters[active].letter}</Text>
          </Glass>
        </View>
      ) : null}
        <View
          {...pan.panHandlers}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Contact index"
          style={{width: 24, height: h, borderRadius: 12, alignItems: 'center'}}>
          {/* The letters take no touches, so a touch's height is measured from the strip itself. */}
          <View pointerEvents="none" style={{alignItems: 'center'}}>
          {letters.map((L, i) => (
            <Text key={L.letter} style={{height: LETTER_H, lineHeight: LETTER_H, fontSize: 11.5, fontWeight: '600', color: active === i ? t.text : t.primary}}>
              {L.letter}
            </Text>
          ))}
          </View>
        </View>
    </View>
  );
}
