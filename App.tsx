import { openAndroidPanel } from './src/systemPanels';
import { BlurTargetView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { type ComponentRef, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Image, AppState, BackHandler, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from './src/design/systemFont';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { LauncherKit } from './modules/launcher-kit';
import { dockShortcuts } from './src/apps';
import { editorAsked, editorPending } from './src/lockscreen/config';
import { AppDrawer } from './src/components/AppDrawer';
import { Dock } from './src/components/Dock';
import { HelpSheet } from './src/components/HelpSheet';
import { requestWidgets } from './src/widgets/widgetLayout';
import { SearchBar } from './src/components/SearchBar';
import { SearchScreen } from './src/components/SearchScreen';
import { SetupCard, SwipeOffCard } from './src/components/SetupCard';
import { UpdateCard } from './src/components/UpdateCard';
import { useHomeSheets } from './src/hooks/useHomeSheets';
import { useInstalledApps } from './src/hooks/useInstalledApps';
import { useIconPreload } from './src/components/InstalledAppIcon';
import { useLauncherSetup } from './src/hooks/useLauncherSetup';
import { useOtaUpdates } from './src/hooks/useOtaUpdates';
import { WidgetsPage } from './src/widgets/WidgetsPage';
import { AppMenu } from './src/components/AppMenu';
import { CallIsland } from './src/components/CallIsland';
import { ConfirmDialog } from './src/components/ConfirmDialog';
import { closeConfirm } from './src/confirm';
import { Panel, type PanelKind } from './src/controlcenter/Panel';
import { closeAppMenu } from './src/appMenu';
import { Recents } from './src/components/Recents';
import { hideRecentsForHome, showRecentsForPhone, useRecentsAsked, useRecentsOpen } from './src/recents';
import { runBackLayer } from './src/backStack';
import { front } from './src/dialer/native';
import { LauncherSettingsProvider, useLauncherSettings } from './src/settings/LauncherSettings';
import { THEMES } from './src/settings/themes';
import { isWorkTime, useNow, useScenery } from './src/scenery';
import { useTheme } from './src/theme/ThemeContext';

function HomeScreen() {
  const theme = useTheme();
  const { settings, update } = useLauncherSettings();
  // After "Not allowed" the question is not asked again by itself; Settings, Phone check still offers it.
  const { status, requestDefault } = useLauncherSetup(!settings.homeCardDismissed);
  const { apps, defaults, available } = useInstalledApps();
  useIconPreload(apps);
  // Hidden apps are left out of the app drawer, search and the widgets; the bottom icons keep what was chosen for them.
  const shownApps = useMemo(() => apps.filter((a) => !settings.hidden.includes(a.packageName)), [apps, settings.hidden]);
  const updates = useOtaUpdates();
  const [helpOpen, setHelpOpen] = useState(false);
  const openHelp = useCallback(() => setHelpOpen(true), []);
  // Touch and hold on the lock screen asks for its editor: open Settings once the phone is unlocked. A moment
  // later than the Home press that comes with it, which closes everything.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (editorAsked()) setHelpOpen(true);
        else if (editorPending()) check(); // still locked: look again shortly
      }, 500);
    };
    check();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    const home = LauncherKit?.addListener('onHomePress', check);
    return () => {
      clearTimeout(timer);
      sub.remove();
      home?.remove();
    };
  }, []);
  /** The home screen, blurred behind the app drawer. */
  const homeRef = useRef<ComponentRef<typeof View>>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const openSearch = useCallback(() => setSearchOpen(true), []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);
  const now = useNow();
  const scenery = useScenery(settings, THEMES[settings.theme].home, now);
  const markSwipeHintSeen = useCallback(() => update({ swipeHintSeen: true }), [update]);
  // The hint teaches once: gone after the first swipe up, or after a while on the home screen (a person who has
  // not swiped up by then has read it).
  useEffect(() => {
    if (settings.swipeHintSeen) return;
    const id = setTimeout(markSwipeHintSeen, 20000);
    return () => clearTimeout(id);
  }, [settings.swipeHintSeen, markSwipeHintSeen]);
  const [panel, setPanel] = useState<PanelKind | null>(null);
  // The same window as a swipe from the top edge, so that the phone blurs behind both; drawn here where it can't open.
  const openPanel = useCallback((quick: boolean) => {
    const kind = quick ? 'controls' : 'notifications';
    // Switched off in Settings: Android's own comes down instead.
    if (!(quick ? settings.controlCenter : settings.notificationCenter)) openAndroidPanel(quick);
    else if (!LauncherKit?.openPanelWindow?.(kind)) setPanel(kind);
  }, [settings.controlCenter, settings.notificationCenter]);
  const closePanel = useCallback(() => setPanel(null), []);
  const dismissHomeCard = useCallback(() => update({ homeCardDismissed: true }), [update]);
  const recentsOpen = useRecentsOpen();
  const recentsAsked = useRecentsAsked();
  useEffect(() => {
    LauncherKit?.setRecentsOverride?.(settings.replaceRecents);
  }, [settings.replaceRecents]);
  const coverColors = scenery.colors.join(',');
  useEffect(() => {
    LauncherKit?.setRecentsColors?.(coverColors.split(','));
  }, [coverColors]);
  const { homeHandlers, drawer } = useHomeSheets({
    onPanel: openPanel,
    drawerOn: settings.appDrawer,
    recentsOn: settings.recentApps,
    onDrawerOpened: settings.swipeHintSeen ? undefined : markSwipeHintSeen,
  });
  const { controller: drawerController, hide: hideDrawer } = drawer;
  // Covered widgets stop their timers. A moment later than the app drawer opens: it comes first.
  const widgetsShown = useDeferredValue(!drawer.open);

  const openedFromSearch = useCallback(() => {
    closeSearch();
    hideDrawer();
  }, [closeSearch, hideDrawer]);
  const closeSheets = useCallback(() => {
    setHelpOpen(false);
    setSearchOpen(false);
    setPanel(null);
    closeAppMenu();
    closeConfirm();
    hideDrawer();
  }, [hideDrawer]);
  // Home pressed (button or gesture bar): close everything. Recent apps asked for: the same, or they would open
  // behind Settings.
  useEffect(() => {
    const home = LauncherKit?.addListener('onHomePress', () => {
      closeSheets();
      hideRecentsForHome();
    });
    const recents = LauncherKit?.addListener('onShowRecents', () => {
      closeSheets();
      showRecentsForPhone();
    });
    return () => {
      home?.remove();
      recents?.remove();
    };
  }, [closeSheets]);

  // A launcher is the home screen: Back closes the top layer (Updates & help, the app screen, widget edit mode),
  // but never the launcher.
  // Android gives Back to the handler added last. So the handler is added again whenever a sheet opens or this screen comes back to the front: it is then on top.
  const [backEpoch, setBackEpoch] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setBackEpoch((n) => n + 1));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // One JavaScript serves every screen: the phone app's Back is its own.
      if (front()) return false;
      if (panel) {
        // Inside the history's rules or settings, Back returns to the list first.
        if (!runBackLayer()) setPanel(null);
      }
      else if (searchOpen) setSearchOpen(false);
      else if (helpOpen) {
        if (!runBackLayer()) setHelpOpen(false);
      }
      else if (drawerController.isOpen) {
        // Inside an App Library group, Back returns to the groups first.
        if (!runBackLayer()) hideDrawer();
      }
      else runBackLayer();
      return true;
    });
    return () => sub.remove();
  }, [
    helpOpen,
    searchOpen,
    panel,
    drawer.open,
    backEpoch,
    drawerController,
    hideDrawer,
  ]);

  return (
    // Swipe up anywhere on the home screen: All apps. Swipe down: Android's own panel.
    // The gesture lives on the outermost view, outside the blur target, so the
    // blur layer can't get between it and the touches.
    <View style={styles.fill} {...(helpOpen || searchOpen || panel || recentsOpen ? undefined : homeHandlers)}>
      {/* Always white: the light sheets put a dark strip behind the status bar (StatusBarBand). */}
      <StatusBar style="light" />
      <BlurTargetView ref={homeRef} style={styles.fill}>
        <LinearGradient colors={scenery.colors} style={StyleSheet.absoluteFill} />
        {!!settings.photo && (
          <>
            <Image source={{ uri: settings.photo }} resizeMode="cover" style={StyleSheet.absoluteFill} />
            {/* Dimmed, so the white text on it can always be read. */}
            <View style={[StyleSheet.absoluteFill, styles.dim]} />
          </>
        )}
        {/* Touch and hold on the empty space around the Search button and the bottom icons opens Settings too. */}
        {/* collapsable: without it Android drops this view (it draws nothing) and the taps with it. */}
        {/* Hidden from screen readers, which have "Open Settings": to them this would be a button with no name. */}
        <Pressable accessible={false} importantForAccessibility="no" collapsable={false} style={StyleSheet.absoluteFill} onLongPress={openHelp} />
        <SafeAreaView
          style={styles.fill}
          pointerEvents="box-none"
          // Behind Settings or the app drawer the home screen is covered: screen readers must not reach it.
          importantForAccessibility={helpOpen || searchOpen || panel || recentsOpen || drawer.open ? 'no-hide-descendants' : 'auto'}
        >
          <CallIsland />
          {!settings.homeCardDismissed && (
            <SetupCard status={status} onSetDefault={requestDefault} onDeny={dismissHomeCard} />
          )}
          {status === 'ready' && <SwipeOffCard />}
          <View style={styles.fill}>
            <WidgetsPage apps={shownApps} active={widgetsShown} onOpenSettings={openHelp} startPage={isWorkTime(settings, now) ? 1 : 0} />
          </View>
          {/* A View lets a tap on the hint through to Settings: Android ignores pointerEvents on text itself. */}
          {!settings.swipeHintSeen && (
            <View pointerEvents="none">
              <Text style={[styles.swipeHint, { color: theme.colors.textMuted }]}>
                Swipe up for apps{settings.recentApps ? ', or swipe up and hold for recent apps' : ''}{'\n'}Swipe down: left for notifications, right for quick settings
              </Text>
            </View>
          )}
          {!!scenery.greeting && (
            <View pointerEvents="none">
              <Text style={[styles.greeting, { color: theme.colors.text }]}>{scenery.greeting}</Text>
            </View>
          )}
          {updates.isUpdatePending && <UpdateCard publishedAt={updates.readyDate} onRestart={updates.apply} />}
          {/* With the app drawer off, Search is the way to every app: it stays. */}
          {(settings.searchBar || !settings.appDrawer) && (
            <SearchBar onPress={openSearch} />
          )}
          <Dock shortcuts={dockShortcuts} defaults={defaults} apps={apps} />
        </SafeAreaView>
      </BlurTargetView>

      <AppDrawer
        open={drawer.open}
        controller={drawerController}
        blurTarget={homeRef}
        apps={shownApps}
        available={available}
        onClose={drawer.hide}
        onSearch={openSearch}
        covered={searchOpen}
      />
      {searchOpen && (
        <SearchScreen
          apps={shownApps}
          onClose={closeSearch}
          onOpened={openedFromSearch}
        />
      )}
      {panel && <Panel kind={panel} onClose={closePanel} />}
      {recentsOpen && <Recents key={recentsAsked} apps={shownApps} colors={scenery.colors} photo={settings.photo} />}
      <AppMenu />
      <ConfirmDialog />
      <HelpSheet
        visible={helpOpen}
        updates={updates}
        onAddWidgets={() => {
          setHelpOpen(false);
          requestWidgets({ kind: 'gallery' });
        }}
      />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <LauncherSettingsProvider>
        <HomeScreen />
      </LauncherSettingsProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  dim: { backgroundColor: 'rgba(0,0,0,0.3)' },
  greeting: { textAlign: 'center', fontSize: 20, marginBottom: 8 },
  swipeHint: { textAlign: 'center', fontSize: 12, marginBottom: 8 },
});
