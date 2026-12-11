import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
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
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit, type Contact, type RecentCall } from '../../modules/launcher-kit';
import { Glass } from '../components/Glass';
import { CallScreen } from './CallScreen';
import { Keypad } from './Keypad';
import { CallHistory, type HistoryTarget } from './CallHistory';
import { avatarColor, formatWhen, initials, placeCall, useCalls, useContacts, useRecents, useTicker } from './useCalls';

type IconName = ComponentProps<typeof Ionicons>['name'];
type Tab = 'favourites' | 'recents' | 'contacts' | 'keypad';

const TABS: { key: Tab; label: string; icon: IconName }[] = [
  { key: 'favourites', label: 'Favourites', icon: 'star' },
  { key: 'recents', label: 'Recents', icon: 'time' },
  { key: 'contacts', label: 'Contacts', icon: 'person-circle' },
  { key: 'keypad', label: 'Keypad', icon: 'keypad' },
];

const BG = ['#0B1026', '#141B3A', '#1E2446'] as const;
const MUTED = 'rgba(235,235,245,0.6)';
const RED = '#FF453A';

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
      <StatusBar style="light" />
      <LinearGradient colors={BG} style={styles.fill}>
        <Dialer initialNumber={number} openedForCall={!!openedForCall} />
      </LinearGradient>
    </SafeAreaProvider>
  );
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
      askPermissions().then(() => setRefresh((r) => r + 1));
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

  if (showCall) return <CallScreen calls={live} audio={audio} onHide={() => setHidden(true)} />;

  return (
    <View style={styles.fill}>
      {live.length > 0 && (
        <Pressable onPress={() => setHidden(false)} accessibilityRole="button" style={styles.returnBar}>
          <Text style={styles.returnText}>Touch to return to call</Text>
        </Pressable>
      )}
      <View style={styles.fill}>
        {tab === 'keypad' && <KeypadTab initialNumber={initialNumber} />}
        {tab === 'recents' && <RecentsTab refresh={refresh} />}
        {tab === 'contacts' && <ContactsTab refresh={refresh} />}
        {tab === 'favourites' && <FavouritesTab refresh={refresh} />}
      </View>
      {!isDefault && LauncherKit && (
        <Pressable
          accessibilityRole="button"
          onPress={() => LauncherKit?.requestDefaultDialer()}
          style={({ pressed }) => [styles.defaultCard, { top: insets.top + 6 }, pressed && styles.pressed]}
        >
          <Glass radius={18} style={styles.defaultInner}>
            <Ionicons name="call" size={18} color="#34C759" />
            <Text style={styles.defaultText}>Make this your default phone app</Text>
            <Ionicons name="chevron-forward" size={16} color={MUTED} />
          </Glass>
        </Pressable>
      )}
      <TabBar tab={tab} onTab={setTab} />
    </View>
  );
}

function TabBar({ tab, onTab }: { tab: Tab; onTab: (t: Tab) => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.tabWrap, { paddingBottom: insets.bottom + 8 }]}>
      {/* Fades the list out behind the bar, so its text doesn't show through. */}
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(26,32,64,0)', 'rgba(26,32,64,0.96)', 'rgba(26,32,64,1)']}
        locations={[0, 0.55, 1]}
        style={StyleSheet.absoluteFill}
      />
      <Glass radius={30} intensity={1.1} style={styles.tabBar}>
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
              <Ionicons
                name={active ? t.icon : (`${t.icon}-outline` as IconName)}
                size={22}
                color={active ? '#64D2FF' : '#FFFFFF'}
              />
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </Glass>
    </View>
  );
}

function Header({ title }: { title: string }) {
  const insets = useSafeAreaInsets();
  return <Text style={[styles.title, { paddingTop: insets.top + 18 }]}>{title}</Text>;
}

// ---------- Keypad ----------

function KeypadTab({ initialNumber }: { initialNumber?: string }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [number, setNumber] = useState(initialNumber ?? '');
  const size = Math.min(82, (width - 2 * 26 - 60) / 3, (height - 420) / 5.4);

  return (
    <View style={[styles.fill, styles.keypadPage, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 84 }]}>
      <Text style={styles.number} numberOfLines={1} adjustsFontSizeToFit>
        {number}
      </Text>
      <View style={styles.fill} />
      <Keypad size={size} onKey={(k) => setNumber((n) => n + k)} />
      <View style={[styles.callRow, { width: size * 3 + 52 }]}>
        <View style={{ width: size }} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Call"
          onPress={() => call(number)}
          style={({ pressed }) => [
            styles.callButton,
            { width: size, height: size, borderRadius: size / 2 },
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="call" size={size * 0.42} color="#FFFFFF" />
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
              <Ionicons name="backspace" size={30} color="rgba(255,255,255,0.8)" />
            </Pressable>
          )}
        </View>
      </View>
      <View style={{ height: 14 }} />
    </View>
  );
}

// ---------- Recents ----------

const TYPE_ICON: Record<RecentCall['type'], IconName | null> = {
  outgoing: 'call-outline',
  incoming: null,
  missed: null,
  declined: null,
};

function RecentsTab({ refresh }: { refresh: number }) {
  const recents = useRecents(refresh);
  const [missedOnly, setMissedOnly] = useState(false);
  const list = missedOnly ? recents.filter((r) => r.type === 'missed') : recents;
  const now = useTicker(false);
  const [detail, setDetail] = useState<HistoryTarget | null>(null);

  if (detail) return <CallHistory target={detail} onBack={() => setDetail(null)} />;

  return (
    <View style={styles.fill}>
      <Header title="Recents" />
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
        ListEmptyComponent={<Text style={styles.empty}>No recent calls</Text>}
        renderItem={({ item }) => {
          const name = item.name || item.number || 'Unknown';
          const missed = item.type === 'missed';
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityHint="Shows every call with this number"
              onPress={() => setDetail({ name: item.name, numbers: [{ number: item.number }] })}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            >
              <View style={styles.typeIcon}>
                {TYPE_ICON[item.type] && <Ionicons name={TYPE_ICON[item.type]!} size={13} color={MUTED} />}
              </View>
              <View style={styles.rowText}>
                <Text style={[styles.rowTitle, missed && { color: RED }]} numberOfLines={1}>
                  {name}
                </Text>
                <Text style={styles.rowSub}>
                  {item.name ? item.number : item.type === 'declined' ? 'declined' : 'phone'}
                </Text>
              </View>
              <Text style={styles.when}>{formatWhen(item.date, now)}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Call ${name}`}
                onPress={() => call(item.number)}
                hitSlop={10}
                style={({ pressed }) => [styles.rowCall, pressed && styles.pressed]}
              >
                <Ionicons name="call" size={17} color="#FFFFFF" />
              </Pressable>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

// ---------- Contacts ----------

function ContactRow({ contact, onOpen }: { contact: Contact; onOpen: (c: Contact) => void }) {
  const first = contact.numbers[0];
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Shows the numbers and call history"
        onPress={() => onOpen(contact)}
        style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      >
        <View style={[styles.smallAvatar, { backgroundColor: avatarColor(contact.name) }]}>
          <Text style={styles.smallAvatarText}>{initials(contact.name)}</Text>
        </View>
        <View style={styles.rowText}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {contact.name}
          </Text>
          {first && (
            <Text style={styles.rowSub} numberOfLines={1}>
              {contact.numbers.length > 1 ? `${contact.numbers.length} numbers` : first.number}
            </Text>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Call ${contact.name}`}
          onPress={() => (contact.numbers.length > 1 ? onOpen(contact) : first && call(first.number))}
          hitSlop={10}
          style={({ pressed }) => [styles.rowCall, pressed && styles.pressed]}
        >
          <Ionicons name="call" size={17} color="#FFFFFF" />
        </Pressable>
      </Pressable>
    </View>
  );
}

const targetOf = (c: Contact): HistoryTarget => ({ name: c.name, numbers: c.numbers });

function ContactsTab({ refresh }: { refresh: number }) {
  const contacts = useContacts(refresh);
  const [query, setQuery] = useState('');
  const [detail, setDetail] = useState<HistoryTarget | null>(null);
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
      <Glass radius={14} style={styles.search}>
        <Ionicons name="search" size={17} color={MUTED} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search"
          placeholderTextColor={MUTED}
          style={styles.searchInput}
        />
      </Glass>
      <SectionList
        sections={sections}
        keyExtractor={(c) => c.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.listContent}
        stickySectionHeadersEnabled={false}
        ListEmptyComponent={<Text style={styles.empty}>{query ? 'No results' : 'No contacts'}</Text>}
        renderSectionHeader={({ section }) => <Text style={styles.sectionHeader}>{section.title}</Text>}
        renderItem={({ item }) => <ContactRow contact={item} onOpen={(c) => setDetail(targetOf(c))} />}
      />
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
        renderItem={({ item }) => <ContactRow contact={item} onOpen={(c) => setDetail(targetOf(c))} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pressed: { opacity: 0.6 },
  title: { color: '#FFFFFF', fontSize: 34, fontWeight: '700', paddingHorizontal: 20, paddingBottom: 10 },

  keypadPage: { alignItems: 'center' },
  number: { color: '#FFFFFF', fontSize: 40, fontWeight: '400', paddingHorizontal: 24, minHeight: 52 },
  callRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 18 },
  callButton: { backgroundColor: '#34C759', alignItems: 'center', justifyContent: 'center' },

  segment: {
    flexDirection: 'row',
    alignSelf: 'center',
    backgroundColor: 'rgba(118,118,128,0.24)',
    borderRadius: 9,
    padding: 2,
    marginBottom: 8,
  },
  segmentItem: { paddingHorizontal: 34, paddingVertical: 6, borderRadius: 7 },
  segmentActive: { backgroundColor: 'rgba(255,255,255,0.22)' },
  segmentText: { color: '#FFFFFF', fontSize: 14, fontWeight: '500' },
  segmentTextActive: { fontWeight: '600' },

  listContent: { paddingBottom: 140 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, gap: 12 },
  rowPressed: { backgroundColor: 'rgba(255,255,255,0.08)' },
  rowCall: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#34C759', alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '600' },
  rowSub: { color: MUTED, fontSize: 14, marginTop: 1 },
  when: { color: MUTED, fontSize: 14 },
  typeIcon: { width: 14, alignItems: 'center' },
  subRow: { paddingLeft: 72, paddingRight: 16, paddingVertical: 8 },
  subLabel: { color: MUTED, fontSize: 13 },
  subNumber: { color: '#0A84FF', fontSize: 16 },
  smallAvatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  smallAvatarText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  sectionHeader: {
    color: MUTED,
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 2,
  },
  empty: { color: MUTED, fontSize: 15, textAlign: 'center', paddingHorizontal: 40, paddingTop: 60, lineHeight: 21 },

  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 6,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, color: '#FFFFFF', fontSize: 17, paddingVertical: 9 },

  defaultCard: { position: 'absolute', left: 16, right: 16 },
  defaultInner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 13 },
  defaultText: { flex: 1, color: '#FFFFFF', fontSize: 15, fontWeight: '500' },

  returnBar: { backgroundColor: '#34C759', paddingTop: 40, paddingBottom: 8, alignItems: 'center' },
  returnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },

  tabWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  tabBar: { flexDirection: 'row', padding: 5, gap: 2, backgroundColor: 'rgba(34,41,78,0.92)' },
  tab: { alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 26, minWidth: 76 },
  tabActive: { backgroundColor: 'rgba(255,255,255,0.22)' },
  tabLabel: { color: '#FFFFFF', fontSize: 11, marginTop: 2, fontWeight: '500' },
  tabLabelActive: { color: '#64D2FF', fontWeight: '600' },
});
