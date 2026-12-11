import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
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
import { Glass, softSurface } from '../components/Glass';
import { LauncherSettingsProvider } from '../settings/LauncherSettings';
import { CallScreen } from './CallScreen';
import { Keypad } from './Keypad';
import { avatarColor, formatWhen, initials, useCalls, useContacts, useRecents, useTicker } from './useCalls';
import { ThemeProvider, useTheme, useThemedStyles } from '../theme/ThemeContext';
import type { LauncherTheme } from '../theme/themes';

type IconName = ComponentProps<typeof Ionicons>['name'];
type Tab = 'favourites' | 'recents' | 'contacts' | 'keypad';

const TABS: { key: Tab; label: string; icon: IconName }[] = [
  { key: 'favourites', label: 'Favourites', icon: 'star' },
  { key: 'recents', label: 'Recents', icon: 'time' },
  { key: 'contacts', label: 'Contacts', icon: 'person-circle' },
  { key: 'keypad', label: 'Keypad', icon: 'keypad' },
];

const BG = ['#0B1026', '#141B3A', '#1E2446'] as const;
const RED = '#FF453A';

function call(number: string) {
  const clean = number.replace(/[^\d+*#]/g, '');
  if (clean) LauncherKit?.placeCall(clean);
}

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
        <ThemeProvider>
          <Themed>
            <Dialer initialNumber={number} openedForCall={!!openedForCall} />
          </Themed>
        </ThemeProvider>
      </LauncherSettingsProvider>
    </SafeAreaProvider>
  );
}

/** The launcher's theme background (soft UI), or the Phone app's own deep blue (glass). */
function Themed({ children }: { children: ReactNode }) {
  const styles = useThemedStyles(makeStyles);
  const theme = useTheme();
  return (
    <>
      <StatusBar style={theme.statusBar} />
      <LinearGradient colors={theme.style === 'soft' ? theme.wallpaper : BG} style={styles.fill}>
        {children}
      </LinearGradient>
    </>
  );
}

function Dialer({ initialNumber, openedForCall }: { initialNumber?: string; openedForCall: boolean }) {
  const styles = useThemedStyles(makeStyles);
  const { colors: pal } = useTheme();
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
            <Ionicons name="chevron-forward" size={16} color={pal.textMuted} />
          </Glass>
        </Pressable>
      )}
      <TabBar tab={tab} onTab={setTab} />
    </View>
  );
}

function TabBar({ tab, onTab }: { tab: Tab; onTab: (t: Tab) => void }) {
  const styles = useThemedStyles(makeStyles);
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.tabWrap, { paddingBottom: insets.bottom + 8 }]}>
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
                color={active ? (theme.style === 'soft' ? theme.colors.accent : '#64D2FF') : theme.colors.text}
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
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  return <Text style={[styles.title, { paddingTop: insets.top + 18 }]}>{title}</Text>;
}

// ---------- Keypad ----------

function KeypadTab({ initialNumber }: { initialNumber?: string }) {
  const styles = useThemedStyles(makeStyles);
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
              <Ionicons name="backspace" size={30} color={styles.number.color} style={styles.backspace} />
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
  const styles = useThemedStyles(makeStyles);
  const { colors: pal } = useTheme();
  const recents = useRecents(refresh);
  const [missedOnly, setMissedOnly] = useState(false);
  const list = missedOnly ? recents.filter((r) => r.type === 'missed') : recents;
  const now = useTicker(false);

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
              onPress={() => call(item.number)}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            >
              <View style={styles.typeIcon}>
                {TYPE_ICON[item.type] && <Ionicons name={TYPE_ICON[item.type]!} size={13} color={pal.textMuted} />}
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
            </Pressable>
          );
        }}
      />
    </View>
  );
}

// ---------- Contacts ----------

function ContactRow({ contact }: { contact: Contact }) {
  const styles = useThemedStyles(makeStyles);
  const [open, setOpen] = useState(false);
  const first = contact.numbers[0];
  return (
    <View>
      <Pressable
        onPress={() => (contact.numbers.length > 1 ? setOpen((o) => !o) : first && call(first.number))}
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
        <Ionicons name="call" size={18} color="#0A84FF" />
      </Pressable>
      {open &&
        contact.numbers.map((n) => (
          <Pressable
            key={n.number}
            onPress={() => call(n.number)}
            style={({ pressed }) => [styles.subRow, pressed && styles.rowPressed]}
          >
            <Text style={styles.subLabel}>{n.label}</Text>
            <Text style={styles.subNumber}>{n.number}</Text>
          </Pressable>
        ))}
    </View>
  );
}

function ContactsTab({ refresh }: { refresh: number }) {
  const styles = useThemedStyles(makeStyles);
  const theme = useTheme();
  const pal = theme.colors;
  const contacts = useContacts(refresh);
  const [query, setQuery] = useState('');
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

  return (
    <View style={styles.fill}>
      <Header title="Contacts" />
      <Glass radius={14} inset={theme.style === 'soft'} style={styles.search}>
        <Ionicons name="search" size={17} color={pal.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search"
          placeholderTextColor={pal.textMuted}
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
        renderItem={({ item }) => <ContactRow contact={item} />}
      />
    </View>
  );
}

// ---------- Favourites ----------

function FavouritesTab({ refresh }: { refresh: number }) {
  const styles = useThemedStyles(makeStyles);
  const contacts = useContacts(refresh);
  const favourites = contacts.filter((c) => c.starred);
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
        renderItem={({ item }) => <ContactRow contact={item} />}
      />
    </View>
  );
}

const makeStyles = ({ colors: pal, style }: LauncherTheme) =>
  StyleSheet.create({
  fill: { flex: 1 },
  pressed: { opacity: 0.6 },
  title: { color: pal.text, fontSize: 34, fontWeight: '700', paddingHorizontal: 20, paddingBottom: 10 },

  keypadPage: { alignItems: 'center' },
  number: { color: pal.text, fontSize: 40, fontWeight: '400', paddingHorizontal: 24, minHeight: 52 },
  callRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 18 },
  callButton: {
    backgroundColor: '#34C759',
    alignItems: 'center',
    justifyContent: 'center',
    ...(style === 'soft' ? { boxShadow: `-6px -6px 12px ${pal.shadowLight}, 6px 6px 12px ${pal.shadowDark}` } : {}),
  },
  backspace: { opacity: 0.8 },

  segment: {
    flexDirection: 'row',
    alignSelf: 'center',
    borderRadius: 9,
    padding: style === 'soft' ? 3 : 2,
    marginBottom: 8,
    ...(style === 'soft' ? softSurface(pal, 10, { inset: true }) : { backgroundColor: 'rgba(118,118,128,0.24)' }),
  },
  segmentItem: { paddingHorizontal: 34, paddingVertical: 6, borderRadius: 7 },
  segmentActive: style === 'soft' ? softSurface(pal, 7, { depth: 0.5 }) : { backgroundColor: 'rgba(255,255,255,0.22)' },
  segmentText: { color: pal.text, fontSize: 14, fontWeight: '500' },
  segmentTextActive: { fontWeight: '600' },

  listContent: { paddingBottom: 140 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, gap: 12 },
  rowPressed: { backgroundColor: pal.fill },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { color: pal.text, fontSize: 17, fontWeight: '600' },
  rowSub: { color: pal.textMuted, fontSize: 14, marginTop: 1 },
  when: { color: pal.textMuted, fontSize: 14 },
  typeIcon: { width: 14, alignItems: 'center' },
  subRow: { paddingLeft: 72, paddingRight: 16, paddingVertical: 8 },
  subLabel: { color: pal.textMuted, fontSize: 13 },
  subNumber: { color: '#0A84FF', fontSize: 16 },
  smallAvatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  smallAvatarText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  sectionHeader: {
    color: pal.textMuted,
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 2,
  },
  empty: { color: pal.textMuted, fontSize: 15, textAlign: 'center', paddingHorizontal: 40, paddingTop: 60, lineHeight: 21 },

  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 6,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, color: pal.text, fontSize: 17, paddingVertical: 9 },

  defaultCard: { position: 'absolute', left: 16, right: 16 },
  defaultInner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 13 },
  defaultText: { flex: 1, color: pal.text, fontSize: 15, fontWeight: '500' },

  returnBar: { backgroundColor: '#34C759', paddingTop: 40, paddingBottom: 8, alignItems: 'center' },
  returnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },

  tabWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  tabBar: { flexDirection: 'row', padding: 5, gap: 2 },
  tab: { alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 26, minWidth: 76 },
  tabActive: style === 'soft' ? softSurface(pal, 26, { inset: true, depth: 0.6 }) : { backgroundColor: 'rgba(255,255,255,0.22)' },
  tabLabel: { color: pal.text, fontSize: 11, marginTop: 2, fontWeight: '500' },
  tabLabelActive: { color: style === 'soft' ? pal.accent : '#64D2FF', fontWeight: '600' },
});
