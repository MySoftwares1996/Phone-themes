import {memo, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {LauncherKit} from '../../modules/launcher-kit';
import {Animated, Easing, StyleSheet, View, useWindowDimensions} from 'react-native';
import {Text} from '../design/systemFont';
import {DataProvider, useData} from './data';
import {DialProvider} from './dialing';
import {useCallState} from './calls';
import {CALL_STATE, CallUi, Native, front, onFront, onNative, quiet, onBack} from './native';
import {P} from './permissions';
import {loadPrefs, setPref, usePrefs} from './prefs';
import {useTheme} from './theme';
import {LockGate} from './components/LockGate';
import {Icon} from './components/Icon';
import {Tap} from './components/Tap';
import {BarTab, useGlassBar} from './components/GlassBar';
import {Avatar, IconBtn, Page, TOP_BAR, TopBar} from './components/ui';
import {TopRoom, useTopInset} from './components/insets';
import {ContactUIProvider} from './contacts/ContactUI';
import {FavouritesScreen as FavouritesBase} from './screens/Favourites';
import {RecentsScreen as RecentsBase} from './screens/Recents';
import {ContactsScreen as ContactsBase} from './screens/Contacts';
import {KeypadScreen as KeypadBase} from './screens/Keypad';
import {SearchScreen} from './screens/Search';
import {PAGE_TITLES, SettingsPage, SettingsScreen} from './screens/Settings';
import {Welcome} from './screens/Welcome';
import {formatNumber, isBlankNumber} from './logic/dial';
import {elapsedSec, formatElapsed} from './logic/format';
import {isMissed} from './logic/recents';
import {BarWords} from '../design/BarWords';
import {glide} from '../design/glide';
import {lasting} from '../design/motionPrefs';
import {motion} from '../design/tokens';

// Memoised so the tab bar shrinking/growing (which re-renders this component) never re-renders the lists.
const FavouritesScreen = memo(FavouritesBase);
const RecentsScreen = memo(RecentsBase);
const ContactsScreen = memo(ContactsBase);
const KeypadScreen = memo(KeypadBase);

/** Must match DialerActivity.TAB_* (notifications open a tab by number). */
export const TAB = {FAVOURITES: 0, RECENTS: 1, CONTACTS: 2, KEYPAD: 3, SETTINGS: 4, BLOCKED: 5, MISSED: 6};

interface LaunchProps {
  dial?: string;
  tab?: number;
}

export default function App(props: LaunchProps) {
  const {dark} = useTheme();
  return (
    <View style={{flex: 1}}>
      {/* For all of its pages, the locked one and the welcome too. */}
      <BarWords of="dialer" dark={!dark} />
      <LockGate>
        <DataProvider>
          <DialProvider>
            <ContactUIProvider>
              <Main {...props} />
            </ContactUIProvider>
          </DialProvider>
        </DataProvider>
      </LockGate>
    </View>
  );
}

/** Settings (or one of its pages) requested by a notification / tel: link; null = stay on tabs. */
function settingsFor(tab?: number): SettingsPage | 'root' | null {
  if (tab === TAB.SETTINGS) return 'root';
  if (tab === TAB.BLOCKED) return 'blocked';
  return null;
}

/** How many missed calls nobody has looked at yet. */
function useUnseen() {
  const {recents, ready} = useData();
  const {loaded, get} = usePrefs();
  const seen = Number(get('missed_seen')) || 0;
  // The first time, all that is there counts as seen.
  useEffect(() => {
    if (loaded && ready && !seen) setPref('missed_seen', String(Date.now()));
  }, [loaded, ready, seen]);
  return useMemo(() => {
    if (!seen) return 0;
    let n = 0;
    for (const r of recents) {
      if (r.date <= seen) break; // newest first
      if (isMissed(r.type)) n++;
    }
    return n;
  }, [recents, seen]);
}

function Main({dial, tab}: LaunchProps) {
  const t = useTheme();
  const {get, loaded} = usePrefs();
  const {ui} = useCallState();
  const {width} = useWindowDimensions();
  const classic = get('calls_view') === 1;
  // With favourites and recents on one page there is no page of favourites alone.
  const pageOf = (id: number) => (id === TAB.MISSED || (id === TAB.FAVOURITES && !classic) ? TAB.RECENTS : id);
  const initialTab = dial ? TAB.KEYPAD : tab != null && ((tab >= 0 && tab <= TAB.KEYPAD) || tab === TAB.MISSED) ? pageOf(tab) : TAB.RECENTS;
  const live = useLive(ui);
  const top = useTopInset() + (live === 'capsule' ? 62 : live === 'room' ? 44 : 0);
  const [chosen, setCurrent] = useState(initialTab);
  const current = pageOf(chosen);
  const [visited, setVisited] = useState<Set<number>>(() => new Set([initialTab]));
  const initialSettings = settingsFor(tab);
  const [settings, setSettings] = useState<SettingsPage | 'root' | null>(initialSettings);
  const [searching, setSearching] = useState(false);
  const [dialReq, setDialReq] = useState(dial ? {number: dial, seq: 1} : undefined);
  /** Counts how often a notification of missed calls was tapped: Recents shows those then. */
  const [missedReq, setMissedReq] = useState(tab === TAB.MISSED ? 1 : 0);
  const [skipWelcome, setSkipWelcome] = useState(false);
  const unseen = useUnseen();

  // Smooth transitions, all on the native driver.
  const fade = useRef(new Animated.Value(1)).current;
  const slide = useRef(new Animated.Value(initialSettings ? 0 : 1)).current;

  const leaving = useRef(false);

  const go = (to: number) => {
    const id = pageOf(to);
    setSearching(false);
    if (id === current) return;
    setVisited(v => (v.has(id) ? v : new Set(v).add(id)));
    setCurrent(id);
    fade.setValue(0.3);
    Animated.timing(fade, {toValue: 1, duration: lasting(190), easing: Easing.out(Easing.quad), useNativeDriver: true}).start();
  };
  const openSettings = (page: SettingsPage | 'root') => {
    const wasClosed = settings === null;
    setSettings(page);
    // Also while it is on its way out: it turns round and comes back.
    if (wasClosed || leaving.current) {
      leaving.current = false;
      if (wasClosed) slide.setValue(1);
      Animated.timing(slide, {toValue: 0, duration: lasting(motion.enter), easing: glide, useNativeDriver: true}).start();
    }
  };
  const closeSettings = () => {
    leaving.current = true;
    Animated.timing(slide, {toValue: 1, duration: lasting(motion.base), easing: glide, useNativeDriver: true}).start(({finished}) => {
      if (!finished || !leaving.current) return;
      leaving.current = false;
      setSettings(null);
    });
  };
  const back = () => {
    if (settings && settings !== 'root') setSettings('root');
    else if (settings) closeSettings();
  };

  // Stable callbacks that always run the latest closures (the tab bar is memoised; listeners register once).
  const latest = useRef({go, openSettings, back, settings, current, searching});
  latest.current = {go, openSettings, back, settings, current, searching};
  const select = useCallback((id: number) => latest.current.go(id), []);
  const openContacts = useCallback(() => latest.current.go(TAB.CONTACTS), []);
  const toSettings = useCallback(() => latest.current.openSettings('root'), []);
  const search = useCallback(() => setSearching(true), []);
  const tabs = useMemo<BarTab[]>(
    () => [
      ...(classic ? [{id: TAB.FAVOURITES, icon: 'starFilled' as const, label: 'Favourites'}] : []),
      {id: TAB.RECENTS, icon: 'clockFill', label: classic ? 'Recents' : 'Calls', badge: unseen},
      {id: TAB.CONTACTS, icon: 'personCircle', label: 'Contacts'},
      {id: TAB.KEYPAD, icon: 'grid', label: 'Keypad'},
    ],
    [classic, unseen],
  );
  const {bar, scope} = useGlassBar(tabs, current, select, search);

  useEffect(() => {
    loadPrefs();
    // People upgrading with everything already set up never see the welcome screen.
    (async () => {
      const ready = (await Native.isDefaultDialer().catch(() => false)) && (await Native.hasPermission(P.READ_CALL_LOG).catch(() => false));
      if (ready) {
        setPref('onboarded', true);
        setSkipWelcome(true);
      }
    })();
    const off = onNative<{dial: string | null; tab: number}>('newIntent', v => {
      if (!v) return;
      const L = latest.current;
      if (v.dial) {
        const n = v.dial;
        setSettings(null);
        setDialReq(r => ({number: n, seq: (r?.seq ?? 0) + 1}));
        L.go(TAB.KEYPAD);
      } else {
        const s = settingsFor(v.tab);
        if (s) L.openSettings(s);
        else if (v.tab >= 0) {
          setSettings(null);
          if (v.tab === TAB.MISSED) setMissedReq(n => n + 1);
          L.go(v.tab);
        }
      }
    });
    // Registered once, before any contact page: pages and the editor register later, so their Back runs first.
    const sub = onBack('dialer', () => {
      const L = latest.current;
      if (L.settings) {
        L.back();
        return true;
      }
      if (L.searching) {
        setSearching(false);
        return true;
      }
      if (L.current !== TAB.RECENTS) {
        L.go(TAB.RECENTS);
        return true;
      }
      return LauncherKit?.backHome?.() === true;
    });
    return () => {
      off();
      sub.remove();
    };
  }, []);

  // Recents in sight for a moment: the missed calls have been seen. Their dots stay until the page is left.
  const atRecents = current === TAB.RECENTS && !settings && !searching;
  useEffect(() => {
    if (!atRecents) return;
    let wait: ReturnType<typeof setTimeout> | undefined;
    let looked = false;
    const look = () => {
      clearTimeout(wait);
      wait = setTimeout(() => {
        if (front() !== 'dialer') return;
        looked = true;
        void Native.missedSeen();
      }, 1500);
    };
    const leave = () => {
      clearTimeout(wait);
      if (looked) setPref('missed_seen', String(Date.now()));
      looked = false;
    };
    look();
    const off = onFront(screen => (screen === 'dialer' ? look() : leave()));
    return () => {
      leave();
      off();
    };
  }, [atRecents]);

  if (!loaded) return <View style={{flex: 1, backgroundColor: t.bg}} />;
  if (!get('onboarded') && !skipWelcome) return <Welcome onDone={() => setSkipWelcome(true)} />;

  const screen = (id: number) => {
    switch (id) {
      case TAB.FAVOURITES:
        return <FavouritesScreen onOpenContacts={openContacts} onSettings={toSettings} />;
      case TAB.CONTACTS:
        return <ContactsScreen onSettings={toSettings} />;
      case TAB.KEYPAD:
        return <KeypadScreen request={dialReq} onSettings={toSettings} />;
      default:
        return <RecentsScreen missedReq={missedReq} together={!classic} onSettings={toSettings} />;
    }
  };

  return (
    <View style={{flex: 1, backgroundColor: t.bg}}>
      <TopRoom.Provider value={top}>
        {/* Under a page that comes in from the right, this one moves a little aside. */}
        <Animated.View style={{flex: 1, transform: [{translateX: slide.interpolate({inputRange: [0, 1], outputRange: [-width * 0.26, 0]})}]}}>
          <Page over={searching ? null : bar}>
            {/* Tabs stay mounted after their first visit: switching back is instant and keeps the scroll position. */}
            <Animated.View style={{flex: 1, opacity: fade, backgroundColor: t.bg}}>
              {tabs.map(({id}) =>
                visited.has(id) || id === current ? (
                  <View key={id} style={{flex: 1, display: id === current ? 'flex' : 'none'}}>
                    {scope(id, screen(id))}
                  </View>
                ) : null,
              )}
            </Animated.View>
          </Page>
          {searching ? <SearchScreen from={tabs.find(x => x.id === current)} onClose={() => setSearching(false)} /> : null}
        </Animated.View>
      </TopRoom.Provider>

      {settings ? (
        <Animated.View
          style={{
            position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: t.grouped, boxShadow: '0px 0px 30px rgba(0,0,0,0.12)',
            transform: [{translateX: slide.interpolate({inputRange: [0, 1], outputRange: [0, width + 30]})}],
          }}>
          <TopRoom.Provider value={top + TOP_BAR}>
            <SettingsScreen page={settings === 'root' ? null : settings} onPage={p => setSettings(p)} />
          </TopRoom.Provider>
          <TopBar room={top} color={t.grouped} title={settings === 'root' ? 'Settings' : PAGE_TITLES[settings]} left={<IconBtn glass icon="back" label="Back" onPress={back} />} />
        </Animated.View>
      ) : null}
      {ui && live === 'capsule' ? <LiveCall ui={ui} /> : null}
    </View>
  );
}

/** Where a call that goes on is shown: here, or already by the launcher's own pill (whose room is kept free then). */
function useLive(ui: CallUi | null): 'capsule' | 'room' | null {
  const where = () => {
    if (!ui) return null;
    // The status bar's own pill says it, while a call goes on.
    if (ui.state !== CALL_STATE.RINGING && LauncherKit?.callInBar?.()) return null;
    // The pill over the screen already says it: a capsule would lie under it.
    return LauncherKit?.callIslandShowing?.() ? 'room' : 'capsule';
  };
  const [, again] = useState(0);
  const on = ui !== null;
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => again(n => n + 1), 1000);
    return () => clearInterval(id);
  }, [on]);
  return where();
}

/** Dark capsule at the top while a call is on: who, how long, and a red button to hang up. Tap to return. */
function LiveCall({ui}: {ui: CallUi}) {
  const t = useTheme();
  const top = useTopInset();
  const {index} = useData();
  const ringing = ui.state === CALL_STATE.RINGING;
  const active = ui.state === CALL_STATE.ACTIVE && ui.connectTimeMs > 0;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  const who = ui.name ?? (isBlankNumber(ui.number) ? 'Private number' : formatNumber(ui.number));
  const status = ringing ? 'Incoming call' : active ? formatElapsed(elapsedSec(ui.connectTimeMs, now)) : ui.state === CALL_STATE.HOLDING ? 'On hold' : 'Calling…';
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, {top: top + 4, left: 14, right: 14}]}>
      <Tap onPress={() => Native.openInCall()} accessibilityRole="button" accessibilityLabel={`${status}, ${who}. Open call screen`} scaleTo={0.97}>
        <View style={{height: 56, borderRadius: 28, backgroundColor: '#000', flexDirection: 'row', alignItems: 'center', paddingLeft: 8, paddingRight: 8, boxShadow: `0px 6px 20px rgba(0,0,0,0.2), inset 0px 0px 0px 0.8px rgba(255,255,255,${t.dark ? 0.16 : 0})`}}>
          <Avatar name={ui.name} uri={ui.number ? index.find(ui.number)?.photoUri : null} size={40} />
          <View style={{flex: 1, marginLeft: 11}}>
            <Text style={{color: '#fff', fontWeight: '600', fontSize: 16}} numberOfLines={1}>{who}</Text>
            <Text style={{color: ringing ? '#7DB8FF' : '#30D158', fontSize: 14, fontVariant: ['tabular-nums']}}>{status}</Text>
          </View>
          <Icon name="wave" size={24} color={ringing ? '#7DB8FF' : '#30D158'} strokeWidth={2.6} />
          <Tap
            onPress={() => {
              Native.hangUp().catch(quiet);
            }}
            accessibilityRole="button"
            accessibilityLabel={ringing ? 'Decline' : 'End call'}
            style={{marginLeft: 12, width: 40, height: 40, borderRadius: 20, backgroundColor: '#FF3B30', alignItems: 'center', justifyContent: 'center'}}>
            <Icon name="endFill" size={21} color="#fff" />
          </Tap>
        </View>
      </Tap>
    </View>
  );
}
