import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBackLayer } from '../backStack';
import { ButtonsPage, ControlCenterPage } from '../controlcenter/ControlCenterPage';
import { History, HistoryEntry, HistoryOptions, Statistics } from '../controlcenter/History';
import { ReminderPage, Reminders } from '../controlcenter/Reminders';
import { RulePage, Rules } from '../controlcenter/Rules';
import { Arrival } from '../controlcenter/Arrives';
import { BarWords } from '../design/BarWords';
import { reduceMotion } from '../design/motionPrefs';
import { slide } from '../design/slide';
import { RESTS_PART, soft } from '../design/soft';
import { PageScroll } from '../design/PageScroll';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';
import type { useOtaUpdates } from '../hooks/useOtaUpdates';
import { editorAsked } from '../lockscreen/config';
import { useLightScheme } from '../pixel/scheme';
import { BlockedApps, HiddenWords, NotificationSettings } from './help/alerts';
import { SearchBox } from './help/AppList';
import { DialerPart, DialerSettings } from './help/dialer';
import { ChargingSettings } from './help/charging';
import { MoneySettings } from './help/money';
import { ChoiceSheet } from './help/choice';
import { EasyPlace, EasySettings, easyTitle } from './help/easy';
import { NightSettings } from './help/night';
import { FocusModePage, FocusSettings, focusTitle } from './help/focus';
import { KeyboardSettings } from './help/keyboard';
import { LimitApps, ScreenTimeSettings } from './help/screenTime';
import { ShortWord, ShortWords } from './help/shorts';
import { MessageSettings } from './help/messages';
import { EmergencySettings } from './help/emergency';
import { FirstPage, ThemePage } from './help/FirstPage';
import { DockApp, DockSettings, dockTitle, DrawerSettings, HiddenApps, HomeSettings, RecentsSettings, WidgetSettings, WorkSettings } from './help/homeScreen';
import { Level } from './help/Level';
import { useWallpaperBehind, WallpaperStrip } from './WallpaperStrip';
import { LockNotes, LockScreenSettings } from './help/lockScreen';
import { MovementSettings } from './help/movement';
import { PagesContext, type SettingsPage } from './help/nav';
import { SaveRestore } from './help/saveRestore';
import { SettingsFound } from './help/search';
import { About } from './help/AboutPage';
import { SetupCheck } from './help/setupCheck';
import { BarRoomSettings, PillApps, PillSettings, StatusBarSettings } from './help/statusBar';
import { ThemeSettings } from './help/themes';
import { INK, PAGE, styles } from './help/ui';
import { WallpaperSettings } from './help/wallpaper';

type Updates = ReturnType<typeof useOtaUpdates>;
type Shared = { updates: Updates; onAddWidgets: () => void };

type Page = {
  title: string | ((at: number) => string);
  draw: (at: number, shared: Shared) => ReactNode;
  /** A long list that scrolls by itself. */
  list?: boolean;
};

/** Every page: its name and what is on it. */
const PAGES: Record<SettingsPage, Page> = {
  theme: { title: 'Themes', draw: () => <ThemePage /> },
  wallpaper: { title: 'Wallpaper', draw: () => <WallpaperSettings /> },
  themes: { title: 'Ready themes', draw: () => <ThemeSettings /> },
  movement: { title: 'Movement and touch', draw: () => <MovementSettings /> },
  home: { title: 'Home screen', draw: () => <HomeSettings /> },
  dock: { title: 'Bottom icons', draw: () => <DockSettings /> },
  dockApp: { title: dockTitle, draw: (at) => <DockApp at={at} />, list: true },
  drawer: { title: 'App drawer', draw: () => <DrawerSettings /> },
  hidden: { title: 'Hidden apps', draw: () => <HiddenApps />, list: true },
  recents: { title: 'Recent apps', draw: () => <RecentsSettings /> },
  work: { title: 'Work screen', draw: () => <WorkSettings /> },
  night: { title: 'Night routine', draw: () => <NightSettings /> },
  easy: { title: 'Easy mode', draw: () => <EasySettings /> },
  easyApp: { title: easyTitle, draw: (at) => <EasyPlace at={at} />, list: true },
  widgets: { title: 'Widgets', draw: (_, { onAddWidgets }) => <WidgetSettings onAdd={onAddWidgets} /> },
  statusBar: { title: 'iPhone status bar', draw: () => <StatusBarSettings /> },
  barRoom: { title: 'Empty space', draw: () => <BarRoomSettings /> },
  pill: { title: 'Black pill', draw: () => <PillSettings /> },
  pillApps: { title: 'Apps in the pill', draw: () => <PillApps /> },
  lock: { title: 'Lock screen', draw: () => <LockScreenSettings /> },
  lockNotes: { title: 'Notifications', draw: () => <LockNotes /> },
  emergency: { title: 'Emergency card', draw: () => <EmergencySettings /> },
  alerts: { title: 'Notification Center', draw: () => <NotificationSettings /> },
  words: { title: 'Hide message words', draw: () => <HiddenWords />, list: true },
  blocked: { title: 'Blocked apps', draw: () => <BlockedApps /> },
  history: { title: 'Notification history', draw: () => <History /> },
  entry: { title: 'Notification', draw: (at) => <HistoryEntry at={at} /> },
  stats: { title: 'Statistics', draw: () => <Statistics /> },
  rules: { title: 'Rules', draw: () => <Rules /> },
  rule: { title: (at) => (at ? 'Rule' : 'New rule'), draw: (at) => <RulePage at={at} /> },
  historyOptions: { title: 'History settings', draw: () => <HistoryOptions /> },
  reminders: { title: 'Reminders', draw: () => <Reminders /> },
  reminder: { title: (at) => (at ? 'Reminder' : 'New reminder'), draw: (at) => <ReminderPage at={at} /> },
  control: { title: 'Control Center', draw: () => <ControlCenterPage /> },
  buttons: { title: 'Buttons', draw: () => <ButtonsPage /> },
  dialer: { title: 'Dialer', draw: () => <DialerSettings /> },
  dialCalls: { title: 'Calls', draw: () => <DialerPart page="calls" />, list: true },
  dialVoice: { title: 'Voice clarity', draw: () => <DialerPart page="voice" />, list: true },
  dialRecordings: { title: 'Recordings', draw: () => <DialerPart page="recordings" />, list: true },
  dialBlocked: { title: 'Blocked numbers', draw: () => <DialerPart page="blocked" />, list: true },
  dialClean: { title: 'Clean up contacts', draw: () => <DialerPart page="cleaner" />, list: true },
  dialLook: { title: 'Display and sounds', draw: () => <DialerPart page="display" />, list: true },
  dialAbout: { title: 'Backup and help', draw: () => <DialerPart page="about" />, list: true },
  focus: { title: 'Focus', draw: () => <FocusSettings /> },
  focusMode: { title: focusTitle, draw: (at) => <FocusModePage at={at} /> },
  screenTime: { title: 'Screen time', draw: () => <ScreenTimeSettings /> },
  limitApps: { title: 'Limit an app', draw: () => <LimitApps />, list: true },
  shorts: { title: 'Short words', draw: () => <ShortWords /> },
  short: { title: (at) => (at ? 'Short word' : 'New short word'), draw: (at) => <ShortWord at={at} /> },
  keyboard: { title: 'Keyboard', draw: () => <KeyboardSettings /> },
  messages: { title: 'Messages', draw: () => <MessageSettings /> },
  money: { title: 'Money card', draw: () => <MoneySettings /> },
  charging: { title: 'Charging', draw: () => <ChargingSettings /> },
  check: { title: 'Phone check', draw: () => <SetupCheck /> },
  save: { title: 'Backup and Restore', draw: () => <SaveRestore /> },
  about: { title: 'About and updates', draw: (_, { updates }) => <About updates={updates} /> },
};

function Scroll({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <PageScroll
      style={styles.fill}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </PageScroll>
  );
}

/** One page: Back and its name at the top. Not drawn again when another one opens over it. */
const PageOf = memo(function PageOf({ page, at, onBack, light, ...shared }: Shared & { page: SettingsPage; at: number; onBack: () => void; light: boolean }) {
  const { title, draw, list } = PAGES[page];
  const inside = draw(at, shared);
  return (
    <View key={String(light)} style={styles.fill}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} hitSlop={8} style={styles.back}>
          <Ionicons name="chevron-back" size={24} color={INK} />
        </Pressable>
        <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={styles.barTitle}>
          {typeof title === 'string' ? title : title(at)}
        </Text>
      </View>
      {list ? inside : <Scroll>{inside}</Scroll>}
    </View>
  );
});

/** The first page: the search box, then every group; while something is searched for, what was found. */
const First = memo(function First({ query, onQuery, updates, light }: { query: string; onQuery: (q: string) => void; updates: Updates; light: boolean }) {
  return (
    <Scroll key={String(light)}>
      <Text accessibilityRole="header" style={styles.title}>Settings</Text>
      <SearchBox value={query} onChange={onQuery} label="Search settings" />
      {query.trim() ? <SettingsFound query={query} /> : <FirstPage updates={updates} />}
    </Scroll>
  );
});

const round = { borderRadius: 40, overflow: 'hidden' } as const;
// Said, not left out: React Native notes each radius that goes away as a fault, and those notes crowd the problem report.
const square = { borderRadius: 0 } as const;

type Open = { key: string; page: SettingsPage; at: number; leaving?: boolean };
let opened = 0;

/** Settings, over the home screen: a first page, and the others sliding in over it one by one. */
export function HelpSheet({ visible, asked = null, updates, onAddWidgets }: { visible: boolean; asked?: { page: SettingsPage } | null } & Shared) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [anim] = useState(() => new Animated.Value(0));
  const [mounted, setMounted] = useState(visible);
  // Round-cornered on its way, and to the very edges once it is up.
  const [up, setUp] = useState(false);
  if (!visible && up) setUp(false);
  const [pages, setPages] = useState<Open[]>([]);
  const [query, setQuery] = useState('');
  const light = useLightScheme();
  const wallpaperBehind = useWallpaperBehind();
  const front = pages.findLast((p) => !p.leaving);

  const open = useCallback((page: SettingsPage, at = 0) => {
    setPages((now) => {
      const stay = now.filter((p) => !p.leaving);
      const top = stay.at(-1);
      // The second of two quick taps on one row.
      if (top?.page === page && top.at === at) return now;
      return [...stay, { key: `${page}-${++opened}`, page, at }];
    });
  }, []);
  // The page slides out before it goes: it is taken off once it has left.
  const close = useCallback(() => setPages((now) => {
    const top = now.findLast((p) => !p.leaving);
    return now.map((p) => (p === top ? { ...p, leaving: true } : p));
  }), []);
  const gone = useCallback((key: string) => setPages((now) => now.filter((p) => p.key !== key)), []);
  const context = useMemo(() => ({ open, close }), [open, close]);

  // Settings always opens on its first page, with nothing searched.
  if (!visible && !mounted && pages.length) setPages([]);
  if (!visible && !mounted && query) setQuery('');
  // Touch and hold on the lock screen: straight to its page, which opens the editor.
  if (visible && !pages.length && editorAsked()) setPages([{ key: 'asked', page: 'lock', at: 0 }]);
  // A page asked for from outside, over whatever is open.
  // (Nothing answered at first: it may be what this was drawn for.)
  const [answered, setAnswered] = useState<typeof asked>(null);
  if (asked !== answered) {
    setAnswered(asked);
    if (asked) setPages((now) => [...now.filter((p) => !p.leaving), { key: `asked-${now.length}-${asked.page}`, page: asked.page, at: 0 }]);
  }
  // Back empties a search first, then closes Settings.
  useBackLayer(visible && !front && !!query, () => setQuery(''));
  useBackLayer(visible && !!front, close);

  useEffect(() => {
    if (visible) {
      const t = setTimeout(() => setMounted(true), 0);
      if (reduceMotion()) slide(anim, 1);
      else Animated.spring(anim, { ...soft(12), ...RESTS_PART, toValue: 1 }).start(({ finished }) => finished && setUp(true));
      return () => clearTimeout(t);
    }
    slide(anim, 0, () => setMounted(false));
  }, [visible, anim]);

  if (!mounted && !visible) return null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={visible ? 'auto' : 'none'}>
      {/* The clock and battery stand out from the page. */}
      {visible && <BarWords dark={light && !wallpaperBehind} />}
      <Animated.View
        style={[
          styles.fill,
          !up && !reduceMotion() ? round : square,
          {
            backgroundColor: PAGE,
            opacity: anim.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
            transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [height * 0.14, 0] }) }, { scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }],
          },
        ]}
      >
        <PagesContext.Provider value={context}>
          <Level top={insets.top} covered={!!front}>
            <Arrival value={anim}>
              <First query={query} onQuery={setQuery} updates={updates} light={light} />
            </Arrival>
          </Level>
          {pages.map((p) => (
            <Level key={p.key} id={p.key} top={insets.top} covered={!p.leaving && p !== front} leaving={p.leaving} onGone={gone}>
              <PageOf page={p.page} at={p.at} onBack={close} updates={updates} onAddWidgets={onAddWidgets} light={light} />
            </Level>
          ))}
        </PagesContext.Provider>
        <ChoiceSheet />
      </Animated.View>
      {/* The wallpaper itself behind the clock and battery, over every page, and standing still while Settings comes up. */}
      {wallpaperBehind && visible && <WallpaperStrip />}
    </View>
  );
}
