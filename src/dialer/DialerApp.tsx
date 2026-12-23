import Ionicons from '@expo/vector-icons/Ionicons';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import {
  AppState,
  BackHandler,
  FlatList,
  Modal,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  SectionList,
  Share,
  StyleSheet,
  Text,
  TextInput,
  type TextInputInstance,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { launchIntent } from '../launch';
import { LauncherKit, type Contact, type MyCard, type RecentCall, type SimCard } from '../../modules/launcher-kit';
import { PanelStatusBar } from '../components/PanelStatusBar';
import { LauncherSettingsProvider, useLauncherSettings } from '../settings/LauncherSettings';
import { CallScreen } from './CallScreen';
import { ContactCard, setFavourite, type CardTarget } from './ContactCard';
import { Avatar, CallButton, DialerBackdrop, GlassCard, GlassPane } from './glass';
import { Keypad, KEY_GAP } from './Keypad';
import { groupRecents, keyOf, matchKeypad, simLabel, suggestions, useContactIndex, TopExtra, useSims, useTopInset, type Person } from './people';
import { formatWhen, placeCall, useCalls, useContacts, useRecents, useTicker } from './useCalls';
import { ink, md, themed } from '../pixel/md';
import { isLightScheme, useLightScheme } from '../pixel/scheme';
import { noted } from '../support/errorLog';

type IconName = ComponentProps<typeof Ionicons>['name'];
type Tab = 'favourites' | 'recents' | 'contacts' | 'keypad';

/** The default-app banner's height and the gap under it. */
const BANNER_ROOM = 58;

const TABS: { key: Tab; label: string; icon: IconName }[] = [
  { key: 'favourites', label: 'Favourites', icon: 'star' },
  { key: 'recents', label: 'Recents', icon: 'time-outline' },
  { key: 'contacts', label: 'Contacts', icon: 'person' },
  { key: 'keypad', label: 'Keypad', icon: 'keypad' },
];

const BLUE = '#3E8BFF';
const RED = '#FF5A52';
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ#'.split('');
const SIM_KEY = 'dialerSim';

async function askPermissions() {
  if (Platform.OS !== 'android') return;
  const P = PermissionsAndroid.PERMISSIONS;
  const wanted = [P.READ_CALL_LOG, P.READ_CONTACTS, P.CALL_PHONE, P.READ_PHONE_STATE, P.POST_NOTIFICATIONS].filter(Boolean);
  const missing: (typeof wanted)[number][] = [];
  for (const p of wanted) if (!(await PermissionsAndroid.check(p))) missing.push(p);
  if (missing.length) await PermissionsAndroid.requestMultiple(missing);
}

const contactTarget = (c: Contact): CardTarget => ({ name: c.name, numbers: c.numbers, contactId: c.id, starred: c.starred });

/**
 * The Phone app (native DialerActivity, component "dialer"): Favourites,
 * Recents, Contacts and Keypad, and the call screen whenever a call is on.
 */
export default function DialerApp({ number, call: openedForCall }: { number?: string; call?: boolean }) {
  return (
    <SafeAreaProvider>
      <LauncherSettingsProvider>
        <StatusBar style="light" />
        <DialerBackdrop>
          <Dialer initialNumber={number} openedForCall={!!openedForCall} />
        </DialerBackdrop>
        <DialerStatusRow />
      </LauncherSettingsProvider>
    </SafeAreaProvider>
  );
}

/** The launcher's status row in the Phone app too, in place of Android's bar. */
function DialerStatusRow() {
  const { settings } = useLauncherSettings();
  return <PanelStatusBar show={settings.statusEverywhere} surface />;
}

function Dialer({ initialNumber, openedForCall }: { initialNumber?: string; openedForCall: boolean }) {
  useLightScheme(); // redraw in the other colours when the phone's theme changes
  const { calls, audio } = useCalls();
  const [tab, setTab] = useState<Tab>('keypad');
  const [hidden, setHidden] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [card, setCard] = useState<CardTarget | null>(null);
  const [searchKey, setSearchKey] = useState(0);
  const [isDefault, setIsDefault] = useState(() => LauncherKit?.isDefaultDialer() ?? true);
  const hadCall = useRef(false);
  const top = useTopInset();
  const showDefaultCard = !isDefault && !!LauncherKit;

  const contacts = useContacts(refresh);
  const recents = useRecents(refresh);
  const sims = useSims();
  const index = useContactIndex(contacts);

  const live = calls.filter((c) => c.state !== 'ended');
  const showCall = live.length > 0 && !hidden;

  useEffect(() => {
    const t = setTimeout(() => {
      askPermissions()
        .then(() => setRefresh((r) => r + 1))
        .catch(noted('DialerApp'));
    }, 300);
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      setIsDefault(LauncherKit?.isDefaultDialer() ?? true);
      setRefresh((r) => r + 1);
    });
    return () => {
      clearTimeout(t);
      sub.remove();
    };
  }, []);

  // A call ended: refresh recents; if the screen only opened for that call, close it.
  useEffect(() => {
    if (live.length > 0) {
      hadCall.current = true;
      return;
    }
    if (!hadCall.current) return;
    hadCall.current = false;
    const t = setTimeout(() => {
      setHidden(false);
      setRefresh((r) => r + 1);
      if (openedForCall) LauncherKit?.finishDialer();
    }, 900);
    return () => clearTimeout(t);
  }, [live.length, openedForCall]);

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (live.length > 0 && hidden) {
        setHidden(false);
        return true;
      }
      // Nothing left to close: leave the Phone app and land back on the home screen.
      if (live.length === 0 && LauncherKit) {
        LauncherKit.finishDialer();
        return true;
      }
      return false;
    });
    return () => back.remove();
  }, [live.length, hidden]);

  if (showCall) {
    return (
      <CallScreen
        calls={live}
        audio={audio}
        index={index}
        sims={sims}
        onHide={(to) => {
          if (to) setTab(to);
          setCard(null);
          setHidden(true);
        }}
      />
    );
  }

  const openNumber = (number: string, name: string | null) => {
    const person = index.get(keyOf(number));
    setCard(person ? contactTarget(person.contact) : { name, numbers: [{ number }] });
  };

  return (
    <View style={styles.fill}>
      {live.length > 0 && (
        <Pressable onPress={() => setHidden(false)} accessibilityRole="button" accessibilityLabel="Return to the call" style={styles.returnBar}>
          <Text style={styles.returnText}>Touch to return to call</Text>
        </Pressable>
      )}
      {card ? (
        <ContactCard target={card} sims={sims} onBack={() => setCard(null)} onChanged={() => setRefresh((r) => r + 1)} />
      ) : (
        <>
          {tab === 'keypad' && <KeypadTab initialNumber={initialNumber} contacts={contacts} sims={sims} onOpen={(c) => setCard(contactTarget(c))} />}
          {/* The default-app banner floats over the top: the lists start below it, not under it. */}
          <TopExtra.Provider value={showDefaultCard ? BANNER_ROOM : 0}>
            {tab === 'recents' && <RecentsTab recents={recents} index={index} sims={sims} onOpen={openNumber} />}
            {tab === 'contacts' && (
              <ContactsTab contacts={contacts} searchKey={searchKey} onOpen={(c) => setCard(contactTarget(c))} />
            )}
            {tab === 'favourites' && (
              <FavouritesTab
                contacts={contacts}
                recents={recents}
                index={index}
                onOpen={(c) => setCard(contactTarget(c))}
                onChanged={() => setRefresh((r) => r + 1)}
              />
            )}
          </TopExtra.Provider>
          {showDefaultCard && (
            <Pressable
              accessibilityRole="button"
              onPress={() => LauncherKit?.requestDefaultDialer()}
              style={({ pressed }) => [styles.defaultCard, { top: top + 6 }, pressed && styles.pressed]}
            >
              <View style={[styles.defaultInner, { backgroundColor: md.primaryContainer }]}>
                <Ionicons name="call" size={18} color={md.onPrimaryContainer} />
                <Text style={[styles.defaultText, { color: md.onPrimaryContainer }]}>Make this your default phone app</Text>
                <Ionicons name="chevron-forward" size={16} color={md.onPrimaryContainer} />
              </View>
            </Pressable>
          )}
          <TabBar
            tab={tab}
            onTab={setTab}
            onSearch={() => {
              setTab('contacts');
              setSearchKey((k) => k + 1);
            }}
          />
        </>
      )}
    </View>
  );
}

/** The floating glass tab bar, with the search button in its own circle beside it. */
function TabBar({ tab, onTab, onSearch }: { tab: Tab; onTab: (t: Tab) => void; onSearch: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.tabBar, { bottom: insets.bottom + 14 }]} pointerEvents="box-none">
      <GlassPane radius={32} intensity={1.1} style={styles.tabGlass}>
        {TABS.map((t) => {
          const active = t.key === tab;
          return (
            <Pressable
              key={t.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => onTab(t.key)}
              style={[styles.tab, active && styles.tabActive]}
            >
              <Ionicons name={t.icon} size={23} color={active ? BLUE : ink.a(0.75)} />
              <Text
                style={[styles.tabLabel, active && styles.tabLabelActive]}
                numberOfLines={1}
                // Large system text must not cut the names off ("Keypac"): grow a little, then shrink to fit.
                maxFontSizeMultiplier={1.15}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </GlassPane>
      <Pressable accessibilityRole="button" accessibilityLabel="Search" onPress={onSearch} style={({ pressed }) => pressed && styles.pressed}>
        <GlassPane radius={32} intensity={1.1} style={styles.searchCircle}>
          <Ionicons name="search" size={25} color={ink.text} />
        </GlassPane>
      </Pressable>
    </View>
  );
}

function Title({ text }: { text: string }) {
  return <Text style={styles.title}>{text}</Text>;
}

/** Rows that together look like one glass card: rounded first and last rows, thin lines between. */
function cardRow(i: number, count: number) {
  return [styles.cardRow, i === 0 && styles.cardFirst, i === count - 1 && styles.cardLast, i > 0 && styles.cardDivider];
}

// ---------- Favourites ----------

function FavouritesTab({
  contacts,
  recents,
  index,
  onOpen,
  onChanged,
}: {
  contacts: Contact[];
  recents: RecentCall[];
  index: Map<string, Person>;
  onOpen: (c: Contact) => void;
  onChanged: () => void;
}) {
  const insets = useSafeAreaInsets();
  const top = useTopInset();
  const { width } = useWindowDimensions();
  const favourites = contacts.filter((c) => c.starred);
  const [picking, setPicking] = useState(false);
  const [now] = useState(() => Date.now());
  const suggested = useMemo(() => suggestions(recents, index, now), [recents, index, now]);
  const tile = Math.min(82, (width - 36 - 12) / 3 - 24);

  return (
    <ScrollView style={styles.fill} contentContainerStyle={{ paddingTop: top + 10, paddingBottom: insets.bottom + 120 }}>
      <Title text="Favourites" />
      <View style={styles.favGrid}>
        {favourites.map((c) => {
          const n = c.numbers[0];
          return (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              accessibilityLabel={`Call ${c.name}`}
              accessibilityHint="Hold for the contact card"
              onPress={() => (n ? placeCall(n.number) : onOpen(c))}
              onLongPress={() => onOpen(c)}
              style={({ pressed }) => [styles.fav, pressed && styles.pressed]}
            >
              <Avatar name={c.name} size={tile} />
              <Text style={styles.favName} numberOfLines={1}>
                {c.name.split(/\s+/)[0]}
              </Text>
              <View style={styles.favKind}>
                <Ionicons name="call" size={10} color={ink.a(0.55)} />
                <Text style={styles.favKindText} numberOfLines={1}>
                  {n?.label || 'phone'}
                </Text>
              </View>
            </Pressable>
          );
        })}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add a favourite"
          onPress={() => setPicking(true)}
          style={({ pressed }) => [styles.fav, pressed && styles.pressed]}
        >
          <View style={[styles.addTile, { width: tile, height: tile, borderRadius: tile / 2 }]}>
            <Ionicons name="add" size={tile * 0.44} color={BLUE} />
          </View>
          <Text style={[styles.favName, { color: BLUE }]}>Add</Text>
        </Pressable>
      </View>

      {suggested.length > 0 && (
        <>
          <Text style={styles.section}>Suggested</Text>
          <GlassCard style={styles.cardMargin}>
            {suggested.map((s, i) => (
              <Pressable
                key={s.person.contact.id}
                accessibilityRole="button"
                onPress={() => onOpen(s.person.contact)}
                style={({ pressed }) => [styles.row, i > 0 && styles.cardDivider, pressed && styles.rowPressed]}
              >
                <Avatar name={s.person.contact.name} size={40} />
                <View style={styles.rowText}>
                  <Text style={styles.rowName} numberOfLines={1}>
                    {s.person.contact.name}
                  </Text>
                  <Text style={styles.rowSub}>{s.why}</Text>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel={`Call ${s.person.contact.name}`} hitSlop={12} onPress={() => placeCall(s.number)}>
                  <Ionicons name="call" size={22} color={BLUE} />
                </Pressable>
              </Pressable>
            ))}
          </GlassCard>
        </>
      )}

      {favourites.length === 0 && (
        <Text style={styles.empty}>Touch Add to put the people you call most here. Touch a favourite to call, hold for their card.</Text>
      )}

      <FavouritePicker
        visible={picking}
        contacts={contacts.filter((c) => !c.starred)}
        onClose={() => setPicking(false)}
        onPick={async (c) => {
          setPicking(false);
          if (await setFavourite(c.id, true).catch(() => false)) onChanged();
        }}
      />
    </ScrollView>
  );
}

function FavouritePicker({
  visible,
  contacts,
  onClose,
  onPick,
}: {
  visible: boolean;
  contacts: Contact[];
  onClose: () => void;
  onPick: (c: Contact) => void;
}) {
  const insets = useSafeAreaInsets();
  const top = useTopInset();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const list = q ? contacts.filter((c) => c.name.toLowerCase().includes(q)) : contacts;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.sheet, { paddingTop: top + 30 }]}>
        <View style={styles.sheetInner}>
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>Add a favourite</Text>
            <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10}>
              <Text style={styles.sheetDone}>Cancel</Text>
            </Pressable>
          </View>
          <View style={[styles.searchBar, styles.sheetSearch]}>
            <Ionicons name="search" size={17} color={ink.a(0.55)} />
            <TextInput value={query} onChangeText={setQuery} placeholder="Search" placeholderTextColor={ink.a(0.55)} style={styles.searchInput} />
          </View>
          <FlatList
            data={list}
            keyExtractor={(c) => c.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}
            renderItem={({ item }) => (
              <Pressable onPress={() => onPick(item)} accessibilityRole="button" accessibilityLabel={item.name} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
                <Avatar name={item.name} size={36} />
                <Text style={[styles.rowName, styles.rowText]} numberOfLines={1}>
                  {item.name}
                </Text>
                <Ionicons name="star-outline" size={20} color={BLUE} />
              </Pressable>
            )}
          />
        </View>
      </View>
    </Modal>
  );
}

// ---------- Recents ----------

type Filter = 'all' | 'missed' | 1 | 2;

function RecentsTab({
  recents,
  index,
  sims,
  onOpen,
}: {
  recents: RecentCall[];
  index: Map<string, Person>;
  sims: SimCard[];
  onOpen: (number: string, name: string | null) => void;
}) {
  const insets = useSafeAreaInsets();
  const top = useTopInset();
  const [filter, setFilter] = useState<Filter>('all');
  const now = useTicker(false);
  const dual = sims.length > 1;
  const groups = useMemo(() => {
    const list = recents.filter((r) =>
      filter === 'all' ? true : filter === 'missed' ? r.type === 'missed' : r.sim === filter,
    );
    return groupRecents(list);
  }, [recents, filter]);
  const chips: { key: Filter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'missed', label: 'Missed' },
    ...(dual ? sims.slice(0, 2).map((s) => ({ key: s.slot as Filter, label: `SIM ${s.slot}` })) : []),
  ];

  return (
    <FlatList
      style={styles.fill}
      data={groups}
      keyExtractor={(g) => g.id}
      contentContainerStyle={{ paddingTop: top + 10, paddingBottom: insets.bottom + 120 }}
      ListHeaderComponent={
        <>
          <Title text="Recents" />
          <View style={styles.chips}>
            {chips.map((c) => {
              const on = c.key === filter;
              return (
                <Pressable
                  key={String(c.key)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => setFilter(c.key)}
                  style={[styles.chip, on && styles.chipOn]}
                >
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{c.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      }
      ListEmptyComponent={<Text style={styles.empty}>{filter === 'missed' ? 'No missed calls' : 'No recent calls'}</Text>}
      renderItem={({ item, index: i }) => {
        const r = item.first;
        const person = index.get(keyOf(r.number));
        const name = person?.contact.name || r.name || r.number || 'Unknown';
        const missed = r.type === 'missed';
        const kind = person?.label || r.label || (r.name ? 'phone' : r.geo || 'phone');
        const sim = dual ? simLabel(r.sim, sims) : '';
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Call ${name}`}
            onPress={() => placeCall(r.number, dual ? r.sim : null)}
            onLongPress={() => onOpen(r.number, person?.contact.name ?? r.name)}
            style={({ pressed }) => [...cardRow(i, groups.length), pressed && styles.rowPressed]}
          >
            <Avatar name={name} size={40} unknown={!person && !r.name} />
            <View style={styles.rowText}>
              <View style={styles.nameRow}>
                <Text style={[styles.rowName, styles.shrink, missed && { color: RED }]} numberOfLines={1}>
                  {name}
                </Text>
                {item.count > 1 ? <Text style={[styles.rowName, styles.count]}>({item.count})</Text> : null}
              </View>
              <View style={styles.subRow}>
                <Ionicons
                  name={r.type === 'outgoing' ? 'arrow-up' : 'arrow-down'}
                  size={12}
                  color={missed ? RED : ink.a(0.55)}
                  style={{ transform: [{ rotate: '45deg' }] }}
                />
                <Text style={styles.rowSub} numberOfLines={1}>
                  {[kind, sim, r.type === 'declined' ? 'declined' : ''].filter(Boolean).join(' · ')}
                </Text>
              </View>
            </View>
            <Text style={styles.when}>{formatWhen(r.date, now)}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Details of ${name}`}
              onPress={() => onOpen(r.number, person?.contact.name ?? r.name)}
              hitSlop={10}
              style={({ pressed }) => pressed && styles.pressed}
            >
              <Ionicons name="information-circle-outline" size={28} color={BLUE} />
            </Pressable>
          </Pressable>
        );
      }}
    />
  );
}

// ---------- Contacts ----------

function ContactsTab({ contacts, searchKey, onOpen }: { contacts: Contact[]; searchKey: number; onOpen: (c: Contact) => void }) {
  const insets = useSafeAreaInsets();
  const top = useTopInset();
  const [query, setQuery] = useState('');
  const [me, setMe] = useState<MyCard | null>(null);
  const input = useRef<TextInputInstance>(null);
  const listRef = useRef<SectionList<Contact, { title: string; data: Contact[] }>>(null);

  useEffect(() => {
    let alive = true;
    LauncherKit?.getMyCardAsync?.()
      .then((c) => alive && setMe(c))
      .catch(noted('DialerApp'));
    return () => {
      alive = false;
    };
  }, []);

  // The search button in the tab bar lands here with the keyboard up.
  useEffect(() => {
    if (searchKey === 0) return;
    const t = setTimeout(() => input.current?.focus(), 250);
    return () => clearTimeout(t);
  }, [searchKey]);

  const sections = useMemo(() => {
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\D/g, '');
    const filtered = q
      ? contacts.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            (digits.length > 2 && c.numbers.some((n) => n.number.replace(/\D/g, '').includes(digits))),
        )
      : contacts;
    const groups = new Map<string, Contact[]>();
    for (const c of filtered) {
      const letter = /[a-z]/i.test(c.name[0] ?? '') ? c.name[0].toUpperCase() : '#';
      if (!groups.has(letter)) groups.set(letter, []);
      groups.get(letter)!.push(c);
    }
    return [...groups.entries()]
      .sort(([a], [b]) => (a === '#' ? 1 : b === '#' ? -1 : a.localeCompare(b)))
      .map(([title, data]) => ({ title, data }));
  }, [contacts, query]);

  const jump = (letter: string) => {
    const i = sections.findIndex((s) => s.title === '#' || s.title >= letter);
    if (i < 0) return;
    listRef.current?.scrollToLocation({ sectionIndex: i, itemIndex: 0, animated: false, viewOffset: 30 });
  };

  const myNumber = me?.numbers[0]?.number;
  const openMe = () => {
    if (myNumber) {
      Share.share({ message: me?.name ? `${me.name}: ${myNumber}` : myNumber }).catch(noted('DialerApp'));
      return;
    }
    launchIntent('android.intent.action.VIEW', { data: 'content://com.android.contacts/profile' }).catch(noted('DialerApp'));
  };

  return (
    <View style={styles.fill}>
      <SectionList
        ref={listRef}
        sections={sections}
        keyExtractor={(c) => c.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: top + 10, paddingBottom: insets.bottom + 120 }}
        stickySectionHeadersEnabled={false}
        onScrollToIndexFailed={() => {}}
        ListHeaderComponent={
          <>
            <Title text="Contacts" />
            <View style={styles.searchBar}>
              <Ionicons name="search" size={17} color={ink.a(0.55)} />
              <TextInput
                ref={input}
                value={query}
                onChangeText={setQuery}
                placeholder={contacts.length ? `Search ${contacts.length} contacts` : 'Search'}
                placeholderTextColor={ink.a(0.55)}
                style={styles.searchInput}
              />
              {query ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Clear" onPress={() => setQuery('')} hitSlop={10}>
                  <Ionicons name="close-circle" size={18} color={ink.a(0.55)} />
                </Pressable>
              ) : null}
            </View>
            {!query && (
              <Pressable accessibilityRole="button" onPress={openMe} style={({ pressed }) => pressed && styles.pressed}>
                <GlassCard style={[styles.cardMargin, styles.me]}>
                  <Avatar name={me?.name || 'Me'} size={56} />
                  <View style={styles.rowText}>
                    <Text style={[styles.rowName, { fontSize: 18 }]} numberOfLines={1}>
                      {me?.name || 'My card'}
                    </Text>
                    <Text style={styles.rowSub} numberOfLines={1}>
                      {myNumber ? `Share your number · ${myNumber}` : 'Set up your card'}
                    </Text>
                  </View>
                </GlassCard>
              </Pressable>
            )}
          </>
        }
        ListEmptyComponent={<Text style={styles.empty}>{query ? 'No results' : 'No contacts'}</Text>}
        renderSectionHeader={({ section }) => <Text style={styles.letter}>{section.title}</Text>}
        renderItem={({ item, index, section }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Shows the numbers and recent calls"
            onPress={() => onOpen(item)}
            style={({ pressed }) => [...cardRow(index, section.data.length), pressed && styles.rowPressed]}
          >
            <Avatar name={item.name} size={36} />
            <Text style={[styles.contactName, styles.rowText]} numberOfLines={1}>
              {item.name}
            </Text>
            {item.starred && <Ionicons name="star" size={14} color="#FFD60A" />}
          </Pressable>
        )}
      />
      {/* The letters down the side: touch one to jump there. */}
      {!query && sections.length > 3 && (
        <View style={[styles.alpha, { top: top + 160, bottom: insets.bottom + 110 }]} pointerEvents="box-none">
          {LETTERS.map((l) => (
            <Pressable key={l} hitSlop={{ left: 14, right: 6 }} onPress={() => jump(l)} accessibilityRole="button" accessibilityLabel={`Jump to ${l}`}>
              <Text style={styles.alphaLetter}>{l}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

// ---------- Keypad ----------

function KeypadTab({
  initialNumber,
  contacts,
  sims,
  onOpen,
}: {
  initialNumber?: string;
  contacts: Contact[];
  sims: SimCard[];
  onOpen: (c: Contact) => void;
}) {
  const insets = useSafeAreaInsets();
  const top = useTopInset();
  const { width, height } = useWindowDimensions();
  const [number, setNumber] = useState(initialNumber ?? '');
  const [pick, setPick] = useState(0);
  const [sim, setSim] = useState<number | null>(() => {
    const saved = Number(LauncherKit?.getSetting(SIM_KEY) ?? 0);
    return saved > 0 ? saved : null;
  });
  const size = Math.min(84, (width - 2 * 40 - 2 * KEY_GAP) / 3, (height - 420) / 5.1);
  const matches = useMemo(() => matchKeypad(number, contacts), [number, contacts]);
  const match = matches.length ? matches[pick % matches.length] : null;
  const dual = sims.length > 1;
  const chosen = dual ? (sims.some((s) => s.slot === sim) ? sim : sims[0].slot) : null;

  const type = (k: string) => {
    setPick(0);
    setNumber((n) => n + k);
  };

  const addNumber = () => {
    launchIntent('android.intent.action.INSERT', {
      type: 'vnd.android.cursor.dir/contact',
      extra: { phone: number },
    }).catch(noted('DialerApp'));
  };

  const chooseSim = (slot: number) => {
    setSim(slot);
    try {
      LauncherKit?.setSetting(SIM_KEY, String(slot));
    } catch (e) {
      noted('Dialer')(e); // kept for this visit
    }
  };

  // Bold the typed digits inside the matching number.
  const matchNumber = match ? (
    match.at ? (
      <Text style={styles.matchSub}>
        {match.label} · {match.number.slice(0, match.at[0])}
        <Text style={styles.matchBold}>{match.number.slice(match.at[0], match.at[1])}</Text>
        {match.number.slice(match.at[1])}
      </Text>
    ) : (
      <Text style={styles.matchSub}>
        {match.label} · {match.number}
      </Text>
    )
  ) : null;

  return (
    <View style={[styles.fill, styles.keypadPage, { paddingTop: top + 30, paddingBottom: insets.bottom + 100 }]}>
      <Text style={styles.number} numberOfLines={1} adjustsFontSizeToFit>
        {number}
      </Text>
      <View style={styles.matchArea}>
        {match ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Use ${match.contact.name}, ${match.number}`}
            accessibilityHint="Hold for the contact card"
            onPress={() => setNumber(match.number.replace(/[^\d+*#]/g, ''))}
            onLongPress={() => onOpen(match.contact)}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <GlassCard radius={26} style={styles.match}>
              <Avatar name={match.contact.name} size={40} />
              <View style={styles.matchText}>
                <Text style={styles.matchName} numberOfLines={1}>
                  {match.contact.name}
                </Text>
                {matchNumber}
              </View>
              {matches.length > 1 && (
                <Pressable accessibilityRole="button" onPress={() => setPick((p) => p + 1)} hitSlop={10}>
                  <Text style={styles.more}>+{matches.length - 1} more</Text>
                </Pressable>
              )}
            </GlassCard>
          </Pressable>
        ) : number.length > 2 ? (
          <Pressable accessibilityRole="button" onPress={addNumber} style={styles.addNumber}>
            <Text style={styles.addNumberText}>Add number</Text>
          </Pressable>
        ) : null}
        {dual && (
          <View style={styles.simPick}>
            {sims.slice(0, 2).map((s) => {
              const on = s.slot === chosen;
              return (
                <Pressable
                  key={s.slot}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => chooseSim(s.slot)}
                  style={[styles.simChip, on && styles.chipOn]}
                >
                  <Text style={[styles.simChipText, on && styles.chipTextOn]} numberOfLines={1}>
                    SIM {s.slot} · {s.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
      <View style={styles.fill} />
      <Keypad size={size} onKey={type} />
      <View style={[styles.callRow, { width: size * 3 + KEY_GAP * 2, marginTop: size * 0.26 }]}>
        <View style={{ width: size }} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={dual ? `Call on SIM ${chosen}` : 'Call'}
          onPress={() => placeCall(number, chosen)}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <CallButton size={size} kind="call">
            <Ionicons name="call" size={size * 0.44} color={ink.text} />
          </CallButton>
        </Pressable>
        <View style={{ width: size, alignItems: 'center' }}>
          {number.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Delete"
              onPress={() => {
                setPick(0);
                setNumber((n) => n.slice(0, -1));
              }}
              onLongPress={() => setNumber('')}
              hitSlop={14}
            >
              <Ionicons name="backspace-outline" size={30} color={ink.a(0.8)} />
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = themed(() => ({
  fill: { flex: 1 },
  pressed: { opacity: 0.55 },
  title: { color: ink.text, fontSize: 34, fontWeight: '700', letterSpacing: 0.3, paddingHorizontal: 20, paddingTop: 6, paddingBottom: 10 },
  section: {
    color: ink.a(0.5),
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 8,
  },
  empty: { color: ink.a(0.55), fontSize: 15, textAlign: 'center', paddingHorizontal: 40, paddingTop: 40, lineHeight: 21 },

  // Rows and cards
  cardMargin: { marginHorizontal: 14, marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginHorizontal: 14,
    backgroundColor: ink.a(0.07),
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderColor: ink.a(0.16),
  },
  cardFirst: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: ink.a(0.28),
    paddingTop: 13,
  },
  cardLast: {
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: 13,
    marginBottom: 12,
  },
  cardDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: ink.a(0.07) },
  rowPressed: { backgroundColor: ink.a(0.12) },
  rowText: { flex: 1, minWidth: 0 },
  rowName: { color: ink.text, fontSize: 16.5, fontWeight: '600' },
  rowSub: { color: ink.a(0.55), fontSize: 13, marginTop: 2, flexShrink: 1 },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  count: { color: ink.a(0.5), fontWeight: '500' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  shrink: { flexShrink: 1 },
  when: { color: ink.a(0.5), fontSize: 13 },
  contactName: { color: ink.text, fontSize: 16.5, fontWeight: '500' },

  // Favourites
  favGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 18, paddingTop: 4, paddingBottom: 18, rowGap: 18 },
  fav: { width: '33.33%', alignItems: 'center', gap: 6 },
  favName: { color: ink.text, fontSize: 13.5, fontWeight: '600', maxWidth: '92%' },
  favKind: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: -3 },
  favKindText: { color: ink.a(0.55), fontSize: 11.5, fontWeight: '500' },
  addTile: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ink.a(0.07),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: ink.a(0.16),
  },

  // Recents
  chips: { flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingBottom: 12 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: ink.a(0.09),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: ink.a(0.16),
  },
  chipOn: { backgroundColor: ink.text, borderColor: ink.text },
  chipText: { color: ink.a(0.75), fontSize: 14, fontWeight: '600' },
  chipTextOn: { color: ink.inverse },

  // Contacts
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 20,
    marginBottom: 14,
    paddingHorizontal: 14,
    height: 42,
    borderRadius: 21,
    backgroundColor: ink.a(0.09),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: ink.a(0.16),
  },
  searchInput: { flex: 1, color: ink.text, fontSize: 16, paddingVertical: 0 },
  me: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, paddingHorizontal: 14 },
  letter: { color: ink.a(0.5), fontSize: 13, fontWeight: '700', paddingHorizontal: 20, paddingTop: 4, paddingBottom: 8 },
  alpha: { position: 'absolute', right: 2, justifyContent: 'center', alignItems: 'center' },
  alphaLetter: { color: BLUE, fontSize: 10, fontWeight: '600', paddingHorizontal: 3, lineHeight: 13.5 },

  // Favourite picker
  sheet: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheetInner: { flex: 1, backgroundColor: isLightScheme() ? '#F3F3FA' : '#0D1222', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 14 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 12 },
  sheetTitle: { color: ink.text, fontSize: 20, fontWeight: '700' },
  sheetDone: { color: BLUE, fontSize: 16, fontWeight: '600' },
  sheetSearch: { marginHorizontal: 16 },

  // Keypad
  keypadPage: { alignItems: 'center' },
  number: { color: ink.text, fontSize: 40, fontWeight: '300', letterSpacing: 1, paddingHorizontal: 24, minHeight: 50 },
  matchArea: { alignItems: 'center', minHeight: 110, paddingTop: 12, gap: 12 },
  match: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingLeft: 8, paddingRight: 16, maxWidth: 340 },
  matchText: { flexShrink: 1 },
  matchName: { color: ink.text, fontSize: 15, fontWeight: '600' },
  matchSub: { color: ink.a(0.55), fontSize: 13, marginTop: 1 },
  matchBold: { color: ink.text, fontWeight: '700' },
  more: { color: ink.a(0.5), fontSize: 13, marginLeft: 6 },
  addNumber: { paddingVertical: 6 },
  addNumberText: { color: BLUE, fontSize: 16, fontWeight: '500' },
  simPick: { flexDirection: 'row', gap: 8 },
  simChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: ink.a(0.09),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: ink.a(0.16),
    maxWidth: 160,
  },
  simChipText: { color: ink.text, fontSize: 12, fontWeight: '600' },
  callRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },

  // Default phone app, return to call
  defaultCard: { position: 'absolute', left: 16, right: 16 },
  defaultInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 18,
  },
  defaultText: { flex: 1, color: ink.text, fontSize: 15, fontWeight: '500' },
  returnBar: { backgroundColor: '#30D158', paddingTop: 40, paddingBottom: 8, alignItems: 'center' },
  returnText: { color: ink.text, fontSize: 14, fontWeight: '600' },

  // Tab bar
  tabBar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  tabGlass: { flex: 1, height: 64, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 5 },
  // Four equal shares of the bar, so the last tab is never pushed past its edge.
  tab: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2, paddingVertical: 6, paddingHorizontal: 2, marginHorizontal: 1, borderRadius: 24 },
  tabActive: { backgroundColor: ink.a(0.12) },
  tabLabel: { color: ink.a(0.72), fontSize: 10.5, fontWeight: '600' },
  tabLabelActive: { color: BLUE },
  searchCircle: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center' },
}));
