import {memo, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {LauncherKit} from '../../modules/launcher-kit';
import {Animated, Easing, View, useWindowDimensions} from 'react-native';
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
import {Aurora, IconBtn, LargeTitle} from './components/ui';
import {useTopInset} from './components/insets';
import {ContactUIProvider, useContactUI} from './contacts/ContactUI';
import {FavouritesScreen as FavouritesBase} from './screens/Favourites';
import {RecentsScreen as RecentsBase} from './screens/Recents';
import {ContactsScreen as ContactsBase} from './screens/Contacts';
import {KeypadScreen as KeypadBase} from './screens/Keypad';
import {PAGE_TITLES, SettingsPage, SettingsScreen} from './screens/Settings';
import {Welcome} from './screens/Welcome';
import {formatNumber, isBlankNumber} from './logic/dial';
import {elapsedSec, formatElapsed} from './logic/format';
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
const NAV: BarTab[] = [
  {id: TAB.FAVOURITES, icon: 'star', activeIcon: 'starFilled', label: 'Favourites'},
  {id: TAB.RECENTS, icon: 'clock', label: 'Recents', search: true},
  {id: TAB.CONTACTS, icon: 'user', label: 'Contacts', search: true},
  {id: TAB.KEYPAD, icon: 'keypad', label: 'Keypad'},
];
const TITLES = ['Favourites', 'Recents', 'Contacts', 'Keypad'];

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

function Main({dial, tab}: LaunchProps) {
  const t = useTheme();
  const {get, loaded} = usePrefs();
  const {ui} = useCallState();
  const contactUI = useContactUI();
  const {contacts} = useData();
  // People, not phone-number rows: the same count the Contacts search box shows.
  const peopleCount = useMemo(() => new Set(contacts.map(c => c.contactId)).size, [contacts]);
  const {width} = useWindowDimensions();
  const initialTab = dial ? TAB.KEYPAD : tab === TAB.MISSED ? TAB.RECENTS : tab != null && tab >= 0 && tab <= TAB.KEYPAD ? tab : TAB.RECENTS;
  const top = useTopInset();
  const [current, setCurrent] = useState(initialTab);
  const [visited, setVisited] = useState<Set<number>>(() => new Set([initialTab]));
  const initialSettings = settingsFor(tab);
  const [settings, setSettings] = useState<SettingsPage | 'root' | null>(initialSettings);
  const [dialReq, setDialReq] = useState(dial ? {number: dial, seq: 1} : undefined);
  /** Counts how often a notification of missed calls was tapped: Recents shows those then. */
  const [missedReq, setMissedReq] = useState(tab === TAB.MISSED ? 1 : 0);
  const [skipWelcome, setSkipWelcome] = useState(false);

  // Smooth transitions, all on the native driver.
  const fade = useRef(new Animated.Value(1)).current;
  const slide = useRef(new Animated.Value(initialSettings ? 0 : 1)).current;

  const leaving = useRef(false);

  const go = (id: number) => {
    if (id === current) return;
    setVisited(v => (v.has(id) ? v : new Set(v).add(id)));
    setCurrent(id);
    fade.setValue(0.4);
    Animated.timing(fade, {toValue: 1, duration: lasting(170), easing: Easing.out(Easing.quad), useNativeDriver: true}).start();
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
    Animated.timing(slide, {toValue: 1, duration: lasting(200), easing: Easing.in(Easing.cubic), useNativeDriver: true}).start(({finished}) => {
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
  const latest = useRef({go, openSettings, back, settings, current});
  latest.current = {go, openSettings, back, settings, current};
  const select = useCallback((id: number) => latest.current.go(id), []);
  const openContacts = useCallback(() => latest.current.go(TAB.CONTACTS), []);
  const {bar, scope} = useGlassBar(NAV, current, select);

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
          L.go(v.tab === TAB.MISSED ? TAB.RECENTS : v.tab);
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

  // Recents in sight for a moment: the missed calls have been seen.
  const atRecents = current === TAB.RECENTS && !settings;
  useEffect(() => {
    if (!atRecents) return;
    let wait: ReturnType<typeof setTimeout> | undefined;
    const look = () => {
      clearTimeout(wait);
      wait = setTimeout(() => front() === 'dialer' && Native.missedSeen(), 1500);
    };
    look();
    const off = onFront(screen => screen === 'dialer' && look());
    return () => {
      clearTimeout(wait);
      off();
    };
  }, [atRecents]);

  if (!loaded) return <View style={{flex: 1, backgroundColor: t.bg}} />;
  if (!get('onboarded') && !skipWelcome) return <Welcome onDone={() => setSkipWelcome(true)} />;

  const screen = (id: number) => {
    switch (id) {
      case TAB.FAVOURITES:
        return <FavouritesScreen onOpenContacts={openContacts} />;
      case TAB.CONTACTS:
        return <ContactsScreen />;
      case TAB.KEYPAD:
        return <KeypadScreen request={dialReq} />;
      default:
        return <RecentsScreen missedReq={missedReq} />;
    }
  };

  return (
    <View style={{flex: 1, backgroundColor: t.bg}}>
      <Aurora />
      <View style={{flex: 1, paddingTop: top}}>
        {ui ? <LiveCall ui={ui} /> : null}
        {current !== TAB.KEYPAD ? (
          <LargeTitle
            title={TITLES[current]}
            right={
              <>
                {current === TAB.CONTACTS && peopleCount > 0 ? <Text style={{color: t.sub, fontSize: 15, fontWeight: '600', marginRight: 10}}>{peopleCount}</Text> : null}
                {current === TAB.CONTACTS ? <IconBtn glass icon="plus" label="New contact" onPress={() => contactUI.newContact()} /> : null}
                <View style={{width: 8}} />
                <IconBtn glass icon="settings" label="Settings" onPress={() => openSettings('root')} />
              </>
            }
          />
        ) : (
          <View style={{flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 12, paddingTop: 8}}>
            <IconBtn glass icon="settings" label="Settings" onPress={() => openSettings('root')} />
          </View>
        )}

        {/* Tabs stay mounted after their first visit: switching back is instant and keeps the scroll position. */}
        <Animated.View style={{flex: 1, opacity: fade}}>
          {NAV.map(({id}) =>
            visited.has(id) ? (
              <View key={id} style={{flex: 1, display: id === current ? 'flex' : 'none'}}>
                {scope(id, screen(id))}
              </View>
            ) : null,
          )}
        </Animated.View>
      </View>

      {/* Floating glass tab bar: shrinks to a pill while you scroll down, comes back when you scroll up. */}
      {bar}

      {settings ? (
        <Animated.View
          style={{
            position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: t.bg,
            transform: [{translateX: slide.interpolate({inputRange: [0, 1], outputRange: [0, width]})}],
          }}>
          <Aurora />
          <View style={{flex: 1, paddingTop: top}}>
            <View style={{flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingTop: 8, paddingBottom: 4}}>
              <IconBtn glass icon="back" label="Back" onPress={back} />
              <Text style={{color: t.text, fontSize: 20, fontWeight: '700', marginLeft: 12, flex: 1}} numberOfLines={1} accessibilityRole="header">
                {settings === 'root' ? 'Settings' : PAGE_TITLES[settings]}
              </Text>
            </View>
            <SettingsScreen page={settings === 'root' ? null : settings} onPage={p => setSettings(p)} />
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

/** Dark capsule at the top while a call is on: who, how long, and a red button to hang up. Tap to return. */
function LiveCall({ui}: {ui: CallUi}) {
  const t = useTheme();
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
  // The status bar's own pill says it, while a call goes on.
  if (!ringing && LauncherKit?.callInBar?.()) return null;
  // The pill over the screen already says it: this bar would lie under it. Its room is kept, so the pill covers nothing.
  if (LauncherKit?.callIslandShowing?.()) return <View style={{height: 44}} />;
  return (
    <Tap onPress={() => Native.openInCall()} accessibilityRole="button" accessibilityLabel={`${status}, ${who}. Open call screen`} scaleTo={0.97} style={{marginHorizontal: 14, marginTop: 6}}>
      <View style={{height: 50, borderRadius: 25, backgroundColor: '#0B0B10', flexDirection: 'row', alignItems: 'center', paddingLeft: 8, paddingRight: 6, elevation: 6}}>
        <View style={{width: 36, height: 36, borderRadius: 18, backgroundColor: ringing ? t.primary : t.green, alignItems: 'center', justifyContent: 'center'}}>
          <Icon name="phoneFill" size={18} color="#fff" />
        </View>
        <View style={{flex: 1, marginLeft: 10}}>
          <Text style={{color: '#fff', fontWeight: '700', fontSize: 15}} numberOfLines={1}>{who}</Text>
          <Text style={{color: ringing ? '#7DB8FF' : '#6EE39A', fontSize: 13, fontVariant: ['tabular-nums']}}>{status}</Text>
        </View>
        <Tap
          onPress={() => {
            Native.hangUp().catch(quiet);
          }}
          accessibilityRole="button"
          accessibilityLabel={ringing ? 'Decline' : 'End call'}
          style={{width: 38, height: 38, borderRadius: 19, backgroundColor: t.red, alignItems: 'center', justifyContent: 'center'}}>
          <Icon name="endFill" size={18} color="#fff" />
        </Tap>
      </View>
    </Tap>
  );
}
