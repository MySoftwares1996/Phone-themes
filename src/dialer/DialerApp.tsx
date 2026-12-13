import Ionicons from '@expo/vector-icons/Ionicons';
import * as IntentLauncher from 'expo-intent-launcher';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import {
  AppState,
  BackHandler,
  FlatList,
  PermissionsAndroid,
  Platform,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaInsetsContext, SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit, type Contact } from '../../modules/launcher-kit';
import { CallScreen } from './CallScreen';
import { PanelStatusBar } from '../components/PanelStatusBar';
import { LauncherSettingsProvider, useLauncherSettings } from '../settings/LauncherSettings';
import { DialerBackdrop, GlassCircle, GlassPane } from './glass';
import { Keypad } from './Keypad';
import { CallHistory, type HistoryTarget } from './CallHistory';
import { formatWhen, placeCall, useCalls, useContacts, useRecents, useTicker } from './useCalls';

type IconName = ComponentProps<typeof Ionicons>['name'];
type Tab = 'favourites' | 'recents' | 'contacts' | 'keypad';

const TABS: { key: Tab; label: string; icon: IconName }[] = [
  { key: 'favourites', label: 'Favourites', icon: 'star' },
  { key: 'recents', label: 'Recents', icon: 'time' },
  { key: 'contacts', label: 'Contacts', icon: 'person-circle' },
  { key: 'keypad', label: 'Keypad', icon: 'keypad' },
];

const BLUE = '#0A84FF';
const GREEN = '#34C759';
const MUTED = 'rgba(235,235,245,0.6)';
const RED = '#FF453A';
const SEPARATOR = 'rgba(255,255,255,0.16)';

const call = placeCall;

async function askPermissions() {
  if (Platform.OS !== 'android') return;
  const P = PermissionsAndroid.PERMISSIONS;
  const wanted = [P.READ_CALL_LOG, P.READ_CONTACTS, P.CALL_PHONE, P.POST_NOTIFICATIONS].filter(Boolean);
  const missing: (typeof wanted)[number][] = [];
  for (const p of wanted) if (!(await PermissionsAndroid.check(p))) missing.push(p);
  if (missing.length) await PermissionsAndroid.requestMultiple(missing);
}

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
  return <PanelStatusBar show={settings.statusEverywhere} />;
}

function Dialer({ initialNumber, openedForCall }: { initialNumber?: string; openedForCall: boolean }) {
  const { calls, audio } = useCalls();
  const [tab, setTab] = useState<Tab>('keypad');
  const [hidden, setHidden] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [isDefault, setIsDefault] = useState(() => LauncherKit?.isDefaultDialer() ?? true);
  const hadCall = useRef(false);
  const insets = useSafeAreaInsets();

  const live = calls.filter((c) => c.state !== 'ended');
  const showCall = live.length > 0 && !hidden;

  useEffect(() => {
    const t = setTimeout(() => {
      askPermissions()
        .then(() => setRefresh((r) => r + 1))
        .catch(() => {});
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

  if (showCall) return <CallScreen calls={live} audio={audio} onHide={(to) => {
    if (to) setTab(to);
    setHidden(true);
  }} />;

  return (
    <View style={styles.fill}>
      {live.length > 0 && (
        <Pressable onPress={() => setHidden(false)} accessibilityRole="button" style={styles.returnBar}>
          <Text style={styles.returnText}>Touch to return to call</Text>
        </Pressable>
      )}
      {tab === 'keypad' ? (
        <View style={styles.fill}>
          <KeypadTab initialNumber={initialNumber} />
        </View>
      ) : (
        // The lists sit on one big frosted glass sheet; inside it the top inset is already taken.
        <View style={[styles.fill, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 92, paddingHorizontal: 12 }]}>
          <GlassPane radius={32} intensity={0.9} style={styles.fill}>
            <SafeAreaInsetsContext.Provider value={{ ...insets, top: 0 }}>
              {tab === 'recents' && <RecentsTab refresh={refresh} />}
              {tab === 'contacts' && <ContactsTab refresh={refresh} />}
              {tab === 'favourites' && <FavouritesTab refresh={refresh} />}
            </SafeAreaInsetsContext.Provider>
          </GlassPane>
        </View>
      )}
      {!isDefault && LauncherKit && (
        <Pressable
          accessibilityRole="button"
          onPress={() => LauncherKit?.requestDefaultDialer()}
          style={({ pressed }) => [styles.defaultCard, { top: insets.top + 6 }, pressed && styles.pressed]}
        >
          <View style={styles.defaultInner}>
            <Ionicons name="call" size={18} color="#34C759" />
            <Text style={styles.defaultText}>Make this your default phone app</Text>
            <Ionicons name="chevron-forward" size={16} color={MUTED} />
          </View>
        </Pressable>
      )}
      <TabBar tab={tab} onTab={setTab} />
    </View>
  );
}

function TabBar({ tab, onTab }: { tab: Tab; onTab: (t: Tab) => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.tabBar, { paddingBottom: insets.bottom + 8 }]} pointerEvents="box-none">
      <GlassPane radius={32} intensity={1.2} style={styles.tabGlass}>
      {TABS.map((t) => {
        const active = t.key === tab;
        return (
          <Pressable
            key={t.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onTab(t.key)}
            style={styles.tab}
          >
            <Ionicons name={t.icon} size={26} color={active ? '#5AC8FA' : 'rgba(255,255,255,0.72)'} />
            <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{t.label}</Text>
          </Pressable>
        );
      })}
      </GlassPane>
    </View>
  );
}

function Header({ title, top = true }: { title: string; top?: boolean }) {
  const insets = useSafeAreaInsets();
  return <Text style={[styles.title, { paddingTop: top ? insets.top + 18 : 4 }]}>{title}</Text>;
}

/** iOS shows a contact's last name in bold. */
function ContactName({ name }: { name: string }) {
  const parts = name.trim().split(/\s+/);
  if (parts.length < 2) return <Text style={styles.contactName}>{name}</Text>;
  const last = parts.pop();
  return (
    <Text style={styles.contactName} numberOfLines={1}>
      {parts.join(' ')} <Text style={styles.contactLast}>{last}</Text>
    </Text>
  );
}

// ---------- Keypad ----------

function KeypadTab({ initialNumber }: { initialNumber?: string }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [number, setNumber] = useState(initialNumber ?? '');
  const size = Math.min(80, (width - 2 * 36 - 44) / 3, (height - 380) / 5.2);

  const addNumber = () => {
    IntentLauncher.startActivityAsync('android.intent.action.INSERT', {
      type: 'vnd.android.cursor.dir/contact',
      extra: { phone: number },
    }).catch(() => {});
  };

  return (
    <View style={[styles.fill, styles.keypadPage, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 64 }]}>
      <View style={styles.display}>
        <Text style={styles.number} numberOfLines={1} adjustsFontSizeToFit>
          {number}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={addNumber}
          disabled={!number}
          style={[styles.addNumber, !number && styles.hidden]}
        >
          <Text style={styles.addNumberText}>Add Number</Text>
        </Pressable>
      </View>
      <View style={styles.fill} />
      <Keypad size={size} onKey={(k) => setNumber((n) => n + k)} />
      <View style={[styles.callRow, { width: size * 3 + 44 }]}>
        <View style={{ width: size }} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Call"
          onPress={() => call(number)}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <GlassCircle size={size} tint={GREEN}>
            <Ionicons name="call" size={size * 0.46} color="#FFFFFF" />
          </GlassCircle>
        </Pressable>
        <View style={{ width: size, alignItems: 'center' }}>
          {number.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Delete"
              onPress={() => setNumber((n) => n.slice(0, -1))}
              onLongPress={() => setNumber('')}
              hitSlop={14}
            >
              <Ionicons name="backspace-outline" size={32} color="rgba(235,235,245,0.6)" />
            </Pressable>
          )}
        </View>
      </View>
      <View style={{ height: 8 }} />
    </View>
  );
}

// ---------- Recents ----------

function RecentsTab({ refresh }: { refresh: number }) {
  const insets = useSafeAreaInsets();
  const recents = useRecents(refresh);
  const [missedOnly, setMissedOnly] = useState(false);
  const list = missedOnly ? recents.filter((r) => r.type === 'missed') : recents;
  const now = useTicker(false);
  const [detail, setDetail] = useState<HistoryTarget | null>(null);

  if (detail) return <CallHistory target={detail} onBack={() => setDetail(null)} />;

  return (
    <View style={styles.fill}>
      <View style={{ height: insets.top + 8 }} />
      <View style={styles.segment}>
        {(['All', 'Missed'] as const).map((s) => {
          const active = (s === 'Missed') === missedOnly;
          return (
            <Pressable
              key={s}
              onPress={() => setMissedOnly(s === 'Missed')}
              style={[styles.segmentItem, active && styles.segmentActive]}
            >
              <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{s}</Text>
            </Pressable>
          );
        })}
      </View>
      <FlatList
        data={list}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={<Header title="Recents" top={false} />}
        ListEmptyComponent={<Text style={styles.empty}>No recent calls</Text>}
        renderItem={({ item }) => {
          const name = item.name || item.number || 'Unknown';
          const missed = item.type === 'missed';
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Call ${name}`}
              onPress={() => call(item.number)}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            >
              <View style={styles.typeIcon}>
                {item.type === 'outgoing' && <Ionicons name="call" size={12} color={MUTED} />}
              </View>
              <View style={[styles.rowText, styles.rowLine]}>
                <View style={styles.fill}>
                  <Text style={[styles.rowTitle, missed && { color: RED }]} numberOfLines={1}>
                    {name}
                  </Text>
                  <Text style={styles.rowSub} numberOfLines={1}>
                    {item.name ? item.number : item.type === 'declined' ? 'declined' : 'phone'}
                  </Text>
                </View>
                <Text style={styles.when}>{formatWhen(item.date, now)}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Call history of ${name}`}
                  onPress={() => setDetail({ name: item.name, numbers: [{ number: item.number }] })}
                  hitSlop={10}
                  style={({ pressed }) => pressed && styles.pressed}
                >
                  <Ionicons name="information-circle-outline" size={26} color={BLUE} />
                </Pressable>
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

// ---------- Contacts ----------

function ContactRow({ contact, onOpen, subtitle }: { contact: Contact; onOpen: (c: Contact) => void; subtitle?: string }) {
  const first = contact.numbers[0];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Shows the numbers and call history"
      onPress={() => onOpen(contact)}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <View style={[styles.rowText, styles.rowLine, styles.contactLine]}>
        <View style={styles.fill}>
          <ContactName name={contact.name} />
          {subtitle ? (
            <Text style={styles.rowSub} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {first && subtitle ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Call ${contact.name}`}
            onPress={() => (contact.numbers.length > 1 ? onOpen(contact) : call(first.number))}
            hitSlop={10}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Ionicons name="call-outline" size={22} color={BLUE} />
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
}

const targetOf = (c: Contact): HistoryTarget => ({ name: c.name, numbers: c.numbers });

function ContactsTab({ refresh }: { refresh: number }) {
  const contacts = useContacts(refresh);
  const [query, setQuery] = useState('');
  const [detail, setDetail] = useState<HistoryTarget | null>(null);
  const listRef = useRef<SectionList<Contact, { title: string; data: Contact[] }>>(null);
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

  if (detail) return <CallHistory target={detail} onBack={() => setDetail(null)} />;

  return (
    <View style={styles.fill}>
      <Header title="Contacts" />
      <View style={styles.search}>
        <Ionicons name="search" size={17} color={MUTED} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search"
          placeholderTextColor={MUTED}
          style={styles.searchInput}
        />
      </View>
      <SectionList
        ref={listRef}
        sections={sections}
        keyExtractor={(c) => c.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.listContent}
        stickySectionHeadersEnabled={false}
        ListEmptyComponent={<Text style={styles.empty}>{query ? 'No results' : 'No contacts'}</Text>}
        renderSectionHeader={({ section }) => <Text style={styles.sectionHeader}>{section.title}</Text>}
        renderItem={({ item }) => <ContactRow contact={item} onOpen={(c) => setDetail(targetOf(c))} />}
        onScrollToIndexFailed={() => {}}
      />
      {/* The letters down the side: tap one to jump there. */}
      {!query && sections.length > 3 && (
        <View style={styles.index} pointerEvents="box-none">
          {sections.map((sec, i) => (
            <Pressable
              key={sec.title}
              hitSlop={{ left: 14, right: 8 }}
              onPress={() =>
                listRef.current?.scrollToLocation({ sectionIndex: i, itemIndex: 0, animated: false, viewOffset: 24 })
              }
            >
              <Text style={styles.indexLetter}>{sec.title}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

// ---------- Favourites ----------

function FavouritesTab({ refresh }: { refresh: number }) {
  const contacts = useContacts(refresh);
  const favourites = contacts.filter((c) => c.starred);
  const [detail, setDetail] = useState<HistoryTarget | null>(null);
  if (detail) return <CallHistory target={detail} onBack={() => setDetail(null)} />;
  return (
    <View style={styles.fill}>
      <Header title="Favourites" />
      <FlatList
        data={favourites}
        keyExtractor={(c) => c.id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <Text style={styles.empty}>No favourites yet. Star a contact in your contacts app to add it here.</Text>
        }
        renderItem={({ item }) => (
          <ContactRow contact={item} subtitle="mobile" onOpen={(c) => setDetail(targetOf(c))} />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  black: { backgroundColor: '#000000' },
  pressed: { opacity: 0.6 },
  hidden: { opacity: 0 },
  title: { color: '#FFFFFF', fontSize: 34, fontWeight: '700', paddingHorizontal: 20, paddingBottom: 6 },

  keypadPage: { alignItems: 'center' },
  display: { alignItems: 'center', minHeight: 84, justifyContent: 'flex-end', alignSelf: 'stretch' },
  number: { color: '#FFFFFF', fontSize: 38, fontWeight: '300', paddingHorizontal: 24, minHeight: 50 },
  addNumber: { paddingVertical: 6 },
  addNumberText: { color: BLUE, fontSize: 17 },
  callRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 },
  callButton: { backgroundColor: GREEN, alignItems: 'center', justifyContent: 'center' },

  segment: {
    flexDirection: 'row',
    alignSelf: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 12,
    padding: 2,
    marginBottom: 4,
  },
  segmentItem: { paddingHorizontal: 34, paddingVertical: 6, borderRadius: 7 },
  segmentActive: { backgroundColor: 'rgba(255,255,255,0.30)' },
  segmentText: { color: '#FFFFFF', fontSize: 14, fontWeight: '500' },
  segmentTextActive: { fontWeight: '600' },

  listContent: { paddingBottom: 110 },
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: 8, minHeight: 60 },
  rowPressed: { backgroundColor: 'rgba(255,255,255,0.10)' },
  rowText: { flex: 1, minWidth: 0 },
  rowLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingRight: 16,
    paddingVertical: 9,
    minHeight: 60,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: SEPARATOR,
  },
  contactLine: { paddingLeft: 8 },
  rowTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '600' },
  rowSub: { color: MUTED, fontSize: 15, marginTop: 1 },
  when: { color: MUTED, fontSize: 15 },
  typeIcon: { width: 18, alignItems: 'center' },
  contactName: { color: '#FFFFFF', fontSize: 17, fontWeight: '400' },
  contactLast: { fontWeight: '700' },
  sectionHeader: {
    color: MUTED,
    fontSize: 14,
    fontWeight: '700',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 4,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  empty: { color: MUTED, fontSize: 15, textAlign: 'center', paddingHorizontal: 40, paddingTop: 60, lineHeight: 21 },

  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  searchInput: { flex: 1, color: '#FFFFFF', fontSize: 17, paddingVertical: 8 },

  index: { position: 'absolute', right: 2, top: 120, bottom: 110, justifyContent: 'center', alignItems: 'center' },
  indexLetter: { color: BLUE, fontSize: 11, fontWeight: '700', paddingHorizontal: 4, lineHeight: 14 },

  defaultCard: { position: 'absolute', left: 16, right: 16 },
  defaultInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 18,
    backgroundColor: 'rgba(20,24,40,0.82)',
  },
  defaultText: { flex: 1, color: '#FFFFFF', fontSize: 15, fontWeight: '500' },

  returnBar: { backgroundColor: GREEN, paddingTop: 40, paddingBottom: 8, alignItems: 'center' },
  returnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },

  tabBar: { position: 'absolute', left: 14, right: 14, bottom: 0 },
  tabGlass: { flexDirection: 'row', paddingTop: 9, paddingBottom: 7 },
  tab: { flex: 1, alignItems: 'center', gap: 2 },
  tabLabel: { color: 'rgba(255,255,255,0.72)', fontSize: 10, fontWeight: '600' },
  tabLabelActive: { color: '#5AC8FA' },
});
