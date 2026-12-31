import { LinearGradient } from 'expo-linear-gradient';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { feel } from '../design/feel';
import { SoftPressable } from '../design/SoftPressable';
import { Text, TextInput } from '../design/systemFont';
import { SwipeRow } from '../dialer/components/Swipe';
import { noted } from '../support/errorLog';
import { codeOf } from '../controlcenter/code';
import { CopyCode } from './Bubble';
import { around, daysAgo, isUnknown, keyOf, KINDS, kindOf, listTime, titleOf, type Kind } from './logic';
import { Native, onBack, type Chat, type Message } from './native';
import { Come, Face, Glass, Icon, Menu, Over } from './parts';
import { pinnedOf, readChats, removeChats, togglePin, toggleQuiet, useMessages } from './store';
import { useColors } from './theme';

/** The corner of a chat's card. */
const CARD = 26;

type Filter = 'all' | 'unread' | Kind;
const CHIPS: { key: Filter; label: string }[] = [{ key: 'all', label: 'All' }, { key: 'unread', label: 'New' }, ...KINDS];

type RowProps = {
  chat: Chat;
  now: number;
  quiet: boolean;
  draft?: string;
  /** null: not choosing several. */
  chosen: boolean | null;
  found?: { message: Message; words: string };
  onOpen: (chat: Chat) => void;
  onHold: (chat: Chat) => void;
  onDelete: (chat: Chat) => void;
};

const Row = memo(function Row({ chat, now, quiet, draft, chosen, found, onOpen, onHold, onDelete }: RowProps) {
  const c = useColors();
  const code = !found && !draft && daysAgo(chat.at, now) === 0 ? codeOf({ title: '', text: chat.last }) : null;
  const title = titleOf(chat.who);
  const part = found ? around(found.message.text, found.words) : null;
  const words = draft ? draft : chat.last || (chat.picture ? 'Picture' : '');
  const time = listTime(found?.message.at ?? chat.at, now);
  const row = (
    <SoftPressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${chat.unread ? `${chat.unread} new. ` : ''}${words}. ${time}`}
      accessibilityState={chosen === null ? undefined : { checked: chosen }}
      onPress={() => onOpen(chat)}
      onLongPress={() => onHold(chat)}
      style={[styles.row, { backgroundColor: c.card }]}
    >
      {!!chat.unread && <LinearGradient pointerEvents="none" colors={c.news} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.4 }} style={StyleSheet.absoluteFill} />}
      {chosen === null ? null : <View style={styles.check}><Icon name={chosen ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={chosen ? c.blue : c.dim} /></View>}
      <Face who={chat.who} size={50} />
      <View style={styles.words}>
        <View style={styles.head}>
          <Text numberOfLines={1} style={[styles.name, { color: c.ink }, !!chat.unread && { fontWeight: '700' }]}>{title}</Text>
          {quiet && <Icon name="notifications-off" size={13} color={c.dim} />}
          <Text style={{ fontSize: 14, color: c.dim }}>{time}</Text>
        </View>
        <View style={styles.under}>
          {part ? (
            <Text numberOfLines={2} style={[styles.last, { color: c.dim }]}>{part.before}<Text style={{ backgroundColor: c.mark, color: c.ink }}>{part.hit}</Text>{part.after}</Text>
          ) : (
            <Text numberOfLines={1} style={[styles.last, { color: c.dim }]}>{draft ? <Text style={{ color: c.red }}>Not sent yet: </Text> : null}{words}</Text>
          )}
          {!!chat.unread && !found && (
            <View style={[styles.news, { backgroundColor: c.blue }]}><Text allowFontScaling={false} style={styles.newsWords}>{chat.unread > 99 ? '99+' : chat.unread}</Text></View>
          )}
        </View>
        {code && chosen === null ? <View style={styles.copy}><CopyCode code={code} /></View> : null}
      </View>
    </SoftPressable>
  );
  // The shadow lies outside the swiping part, which cuts off what goes past its edge.
  return (
    <View style={[styles.card, { boxShadow: c.lift }]}>
      <SwipeRow round radius={CARD} enabled={chosen === null && !found} end={[
        { icon: <Icon name={quiet ? 'notifications' : 'notifications-off'} size={24} color="#fff" />, label: quiet ? 'With a sound again' : 'Quiet', color: '#8E8E93', onPress: () => toggleQuiet(chat.id) },
        { icon: <Icon name="trash" size={24} color="#fff" />, label: 'Delete', color: '#FF3B30', onPress: () => onDelete(chat) },
      ]}>
        {row}
      </SwipeRow>
    </View>
  );
});

/** All chats. `behind`: a chat lies over it. */
export function List({ behind, onOpen, onNew, onSettings }: { behind: boolean; onOpen: (chat: Chat) => void; onNew: () => void; onSettings: () => void }) {
  const c = useColors();
  const { top } = useSafeAreaInsets();
  const { chats, pins, quiet, drafts, apart, readAt: now } = useMessages();
  const [filter, setFilter] = useState<Filter>('all');
  const [chips, setChips] = useState(false);
  const [unknown, setUnknown] = useState(false);
  const [chosen, setChosen] = useState<number[] | null>(null);
  const [query, setQuery] = useState('');
  const [looking, setLooking] = useState(false);
  const [found, setFound] = useState<{ words: string; list: Message[] }>({ words: '', list: [] });
  const [menu, setMenu] = useState<Chat | null>(null);
  const field = useRef<{ blur(): void } | null>(null);
  const words = query.trim();
  // The first ones come up one after the other; whatever is drawn later is just there.
  const [opening, setOpening] = useState(true);
  const had = !!chats;
  useEffect(() => {
    if (!had) return;
    const done = setTimeout(() => setOpening(false), 700);
    return () => clearTimeout(done);
  }, [had]);

  useEffect(() => {
    if (words.length < 2) return;
    let old = false;
    const later = setTimeout(() => Native.search(words).then((list) => !old && setFound({ words, list }), noted('Messages: search')), 160);
    return () => {
      old = true;
      clearTimeout(later);
    };
  }, [words]);

  const inside = !!menu || looking || !!query || !!chosen || unknown || filter !== 'all';
  useEffect(() => {
    if (behind || !inside) return;
    const sub = onBack(() => {
      if (menu) setMenu(null);
      else if (looking || query) {
        setQuery('');
        setLooking(false);
        field.current?.blur();
      } else if (chosen) setChosen(null);
      else if (unknown) setUnknown(false);
      else setFilter('all');
      return true;
    });
    return () => sub.remove();
  }, [behind, inside, menu, looking, query, chosen, unknown]);

  const all = useMemo(() => chats ?? [], [chats]);
  const strangers = useMemo(() => (apart ? all.filter((x) => isUnknown(x)) : []), [all, apart]);
  const pinned = useMemo(() => pinnedOf(all, pins), [all, pins]);
  const large = !words && !unknown && !chosen && (filter === 'all' || filter === 'people');
  const big = useMemo(() => (large ? pinned : []), [large, pinned]);
  const shown = useMemo(() => {
    if (words) {
      const low = words.toLowerCase();
      const digits = words.replace(/\D/g, '');
      const byName = all.filter((x) => x.who.some((w) => titleOf([w]).toLowerCase().includes(low) || (digits.length > 2 && keyOf(w.number).includes(digits))));
      const inWords = words.length > 1 && found.words === words ? found.list.flatMap((m) => { const chat = all.find((x) => x.id === m.thread); return chat ? [{ chat, found: { message: m, words } }] : []; }) : [];
      return [...byName.map((chat) => ({ chat, found: undefined })), ...inWords];
    }
    const list = unknown ? strangers : all.filter((x) => !strangers.includes(x) && !big.includes(x));
    return list.filter((x) => filter === 'all' || (filter === 'unread' ? x.unread > 0 : kindOf(x) === filter)).map((chat) => ({ chat, found: undefined }));
  }, [all, strangers, big, words, found, filter, unknown]);

  const open = useCallback(
    (chat: Chat) => {
      if (chosen) return setChosen(chosen.includes(chat.id) ? chosen.filter((id) => id !== chat.id) : [...chosen, chat.id]);
      onOpen(chat);
    },
    [chosen, onOpen],
  );
  const hold = useCallback((chat: Chat) => {
    feel('hold');
    setMenu(chat);
  }, []);
  const ask = useCallback(
    (ids: number[]) =>
      Alert.alert(ids.length > 1 ? `Delete ${ids.length} chats?` : 'Delete this chat?', 'All their messages go from the phone for good.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => { setChosen(null); void removeChats(ids).catch(noted('Messages: delete')); } },
      ]),
    [],
  );
  const remove = useCallback((chat: Chat) => ask([chat.id]), [ask]);

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <FlatList
        data={shown}
        keyExtractor={(r) => (r.found ? r.found.message.id : String(r.chat.id))}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={12}
        windowSize={9}
        contentContainerStyle={{ paddingTop: top + 56, paddingBottom: 92 }}
        ListHeaderComponent={
          <>
            <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>{unknown ? 'Unknown senders' : 'Messages'}</Text>
            {chips && !words && !unknown && (
              <Come from={-8}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chips}>
                  {CHIPS.map((k) => (
                    <SoftPressable key={k.key} accessibilityRole="button" accessibilityState={{ selected: filter === k.key }} onPress={() => { feel('tick'); setFilter(k.key); }} style={[styles.chip, { backgroundColor: filter === k.key ? c.blue : c.bubble }]}>
                      <Text style={{ fontSize: 15, fontWeight: '500', color: filter === k.key ? '#fff' : c.ink }}>{k.label}</Text>
                    </SoftPressable>
                  ))}
                </ScrollView>
              </Come>
            )}
            {big.length > 0 && (
              <View style={styles.pins}>
                {big.map((chat, i) => (
                  <Come key={chat.id} delay={i * 40} style={{ width: '33.33%' }}>
                    <SoftPressable accessibilityRole="button" accessibilityLabel={`${titleOf(chat.who)}${chat.unread ? `, ${chat.unread} new` : ''}`} onPress={() => open(chat)} onLongPress={() => hold(chat)} style={styles.pin}>
                      <View style={[styles.ring, { backgroundColor: c.card, boxShadow: c.lift }]}><Face who={chat.who} size={76} /></View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        {chat.unread > 0 && <View style={[styles.dot, { marginTop: 0, backgroundColor: c.blue }]} />}
                        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ fontSize: 13.5, color: c.dim }}>{titleOf([chat.who[0]]).split(' ')[0]}</Text>
                      </View>
                    </SoftPressable>
                  </Come>
                ))}
              </View>
            )}
            {!words && !unknown && !chosen && filter === 'all' && strangers.length > 0 && (
              <SoftPressable accessibilityRole="button" onPress={() => setUnknown(true)} style={[styles.card, styles.apart, { backgroundColor: c.card, boxShadow: c.lift }]}>
                <View style={[styles.stranger, { backgroundColor: c.well }]}><Icon name="person-outline" size={24} color={c.dim} /></View>
                <Text style={{ flex: 1, fontSize: 17, fontWeight: '600', color: c.ink }}>Unknown senders</Text>
                <Text style={{ fontSize: 15.5, color: c.dim }}>{strangers.length}</Text>
                <Icon name="chevron-forward" size={17} color={c.dim} />
              </SoftPressable>
            )}
          </>
        }
        ListEmptyComponent={chats ? <Text style={styles.none}>{words ? `Nothing with “${words}”` : filter === 'all' ? 'No messages yet' : 'Nothing here'}</Text> : undefined}
        renderItem={({ item, index }) => (
          <Come still={!opening || index > 7} from={26} scale={0.96} delay={index * 55}>
            <Row chat={item.chat} found={item.found} now={now} quiet={quiet.includes(item.chat.id)} draft={item.found ? undefined : drafts[item.chat.id]} chosen={chosen && !item.found ? chosen.includes(item.chat.id) : null} onOpen={open} onHold={hold} onDelete={remove} />
          </Come>
        )}
      />

      <LinearGradient pointerEvents="none" colors={[c.page, c.page, c.clear]} locations={[0, 0.6, 1]} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: top + 60 }} />
      <View pointerEvents="box-none" style={[styles.top, { top: top + 4 }]}>
        {unknown && !chosen ? <Glass icon="chevron-back" label="Back" onPress={() => setUnknown(false)} /> : <Glass label={chosen ? 'Done' : 'Edit'} words={chosen ? 'Done' : 'Edit'} onPress={() => setChosen(chosen ? null : [])} />}
        <View style={{ flexDirection: 'row', gap: 9 }}>
          {!chosen && <Glass icon="settings-outline" label="Settings of Messages" onPress={onSettings} />}
          {!chosen && !unknown && <Glass icon="filter" label="Sort" color={chips ? c.blue : undefined} onPress={() => { if (chips) setFilter('all'); setChips(!chips); }} />}
        </View>
      </View>

      <LinearGradient pointerEvents="none" colors={[c.clear, c.page]} locations={[0, 0.75]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 96 }} />
      <View pointerEvents="box-none" style={styles.foot}>
        {chosen ? (
          <>
            <Glass label="Read" words={chosen.length ? 'Read' : 'Read all'} size={50} onPress={() => { void readChats(chosen.length ? chosen : all.filter((x) => x.unread).map((x) => x.id)); setChosen(null); }} />
            <View style={{ flex: 1 }} />
            <Glass label="Delete" words={chosen.length ? `Delete ${chosen.length}` : 'Delete'} size={50} color={chosen.length ? c.red : c.dim} onPress={() => chosen.length && ask(chosen)} />
          </>
        ) : (
          <>
            <View style={[styles.search, { backgroundColor: c.glass, boxShadow: c.rim }]}>
              <Icon name="search" size={20} color={c.dim} />
              <TextInput
                ref={field as never} accessibilityLabel="Search" value={query} onChangeText={setQuery} onFocus={() => setLooking(true)} onBlur={() => setLooking(false)} placeholder="Search" placeholderTextColor={c.dim}
                returnKeyType="search" autoCorrect={false} selectionColor={c.blue} cursorColor={c.blue} style={{ flex: 1, height: 50, fontSize: 17, color: c.ink, paddingVertical: 0 }}
              />
              {!!query && <SoftPressable accessibilityRole="button" accessibilityLabel="Clear" onPress={() => setQuery('')}><Icon name="close-circle" size={20} color={c.dim} /></SoftPressable>}
            </View>
            <Glass icon="create-outline" label="New message" size={50} onPress={onNew} />
          </>
        )}
      </View>

      {menu && (
        <Over dim onClose={() => setMenu(null)}>
          <Come from={20} scale={0.9} style={{ margin: 'auto', width: 270 }}>
            <Text numberOfLines={1} style={styles.menuTitle}>{titleOf(menu.who)}</Text>
            <Menu items={[
              { icon: pinned.includes(menu) ? 'bookmark' : 'bookmark-outline', label: pinned.includes(menu) ? 'Take off the top' : 'Keep on top', onPress: () => { togglePin(menu.id); setMenu(null); } },
              { icon: quiet.includes(menu.id) ? 'notifications-outline' : 'notifications-off-outline', label: quiet.includes(menu.id) ? 'With a sound again' : 'Quiet', onPress: () => { toggleQuiet(menu.id); setMenu(null); } },
              ...(menu.unread ? [{ icon: 'checkmark-done-outline' as const, label: 'Read', onPress: () => { void readChats([menu.id]); setMenu(null); } }] : []),
              { icon: 'trash-outline', label: 'Delete chat', red: true, onPress: () => { setMenu(null); remove(menu); } },
            ]} />
          </Come>
        </Over>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 34, fontWeight: '700', letterSpacing: -0.6, marginHorizontal: 18, marginBottom: 6 },
  top: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  chips: { gap: 7, paddingHorizontal: 16, paddingBottom: 8 },
  chip: { height: 34, borderRadius: 17, paddingHorizontal: 14, justifyContent: 'center' },
  pins: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 8, rowGap: 10 },
  pin: { alignItems: 'center', gap: 6 },
  card: { marginHorizontal: 12, marginBottom: 9, borderRadius: CARD },
  row: { flexDirection: 'row', gap: 12, padding: 12, minHeight: 76, borderRadius: CARD, overflow: 'hidden' },
  dot: { width: 11, height: 11, borderRadius: 6, marginTop: 20 },
  check: { width: 26, marginTop: 13 },
  words: { flex: 1, paddingRight: 3 },
  under: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  news: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  newsWords: { color: '#fff', fontSize: 13, fontWeight: '600' },
  ring: { borderRadius: 42, padding: 4 },
  copy: { alignItems: 'flex-start' },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  name: { flex: 1, fontSize: 17, fontWeight: '600' },
  last: { flex: 1, fontSize: 15.5, lineHeight: 20 },
  apart: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 12, paddingRight: 16, minHeight: 74 },
  stranger: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  none: { textAlign: 'center', fontSize: 16, color: '#8E8E93', marginTop: 60, marginHorizontal: 30 },
  foot: { position: 'absolute', left: 16, right: 16, bottom: 14, flexDirection: 'row', gap: 10 },
  search: { flex: 1, height: 50, borderRadius: 25, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 16 },
  menuTitle: { color: '#fff', fontSize: 18, fontWeight: '600', textAlign: 'center', marginBottom: 10 },
});
