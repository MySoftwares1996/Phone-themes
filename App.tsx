import { openAndroidPanel } from './src/systemPanels';
import { BlurTargetView } from 'expo-blur';
import { type ComponentProps, type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, BackHandler, Dimensions, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from './src/design/systemFont';
import { Clear, SafeArea } from './src/design/SafeArea';
import { BarWords } from './src/design/BarWords';

import { LauncherKit } from './modules/launcher-kit';
import { dockShortcuts } from './src/apps';
import { useDoubleTap } from './src/doubleTap';
import { editorAsked, editorPending } from './src/lockscreen/config';
import { AppDrawer } from './src/components/AppDrawer';
import { Dock } from './src/components/Dock';
import { EarCard } from './src/components/EarCard';
import type { SettingsPage } from './src/components/help/nav';
import { HomeBackdrop } from './src/components/HomeBackdrop';
import { requestWidgets } from './src/widgets/widgetLayout';
import { SearchBar } from './src/components/SearchBar';
import { SetupCard, SwipeOffCard } from './src/components/SetupCard';
import { Comes, useComing } from './src/design/Comes';
import { noteTouch } from './src/design/lastTouch';
import { later, loadTheRest } from './src/design/later';
import { TakeOff } from './src/components/TakeOff';
import { stepped } from './src/takeOff';
import { UpdateCard } from './src/components/UpdateCard';
import { keepMissedOnce } from './src/hooks/missedCalls';
import { easeNight } from './src/easeNight';
import { type SheetController, useHomeSheets, useSheetMoves } from './src/hooks/useHomeSheets';
import { useStepBack } from './src/hooks/useUnfold';
import { useInstalledApps } from './src/hooks/useInstalledApps';
import { useIconPreload } from './src/components/InstalledAppIcon';
import { useLauncherSetup } from './src/hooks/useLauncherSetup';
import { useOtaUpdates } from './src/hooks/useOtaUpdates';
import { WidgetsPage } from './src/widgets/WidgetsPage';
import { AppMenu } from './src/components/AppMenu';
import { CallIsland } from './src/components/CallIsland';
import { ConfirmDialog } from './src/components/ConfirmDialog';
import { closeConfirm } from './src/confirm';
import type { PanelKind } from './src/controlcenter/Panel';
import { closeAppMenu } from './src/appMenu';
import { makeDialerReady } from './src/dialer/ready';
import { tellPhoneWallpaper } from './src/wallpaper/phone';
import { hideRecentsForHome, showRecentsForPhone, tellRecentsGround, useRecentsOpen } from './src/recents';
import { setRecentsInPlace } from './src/recentsInPlace';
import { runBackLayer, useBackLayer } from './src/backStack';
import { LiveWeather } from './src/wallpaper/LiveWeather';
import { useFocusHome } from './src/focus';
import { reach, useReachGoes, useReachOpen } from './src/reach';
import { front } from './src/dialer/native';
import { front as messagesInFront } from './src/messages/native';
import { steps } from './src/controlcenter/useStepBack';
import { useAutoBackup } from './src/hooks/useAutoBackup';
import { LauncherSettingsProvider, useLauncherSettings } from './src/settings/LauncherSettings';
import { isWorkTime, useNow, useScenery } from './src/scenery';
import { PhotoStripesReader, usePhotoStripes } from './src/wallpaper/photoColours';
import { glowOf, PHOTO_GLOW, type Wallpaper } from './src/wallpaper/wallpapers';

// Not there as the home screen comes up: loaded a while later, in this order, or as they are asked for.
const Recents = later(() => (require('./src/components/Recents') as typeof import('./src/components/Recents')).Recents);
const SearchScreen = later(() => (require('./src/components/SearchScreen') as typeof import('./src/components/SearchScreen')).SearchScreen);
const Panel = later(() => (require('./src/controlcenter/Panel') as typeof import('./src/controlcenter/Panel')).Panel);
const HelpSheet = later(() => (require('./src/components/HelpSheet') as typeof import('./src/components/HelpSheet')).HelpSheet);
const EasyHome = later(() => (require('./src/components/EasyHome') as typeof import('./src/components/EasyHome')).EasyHome);

/** All that is on the home screen: one picture for the phone while the app drawer comes over it, or goes. */
function StepsBack({ sheet, ...props }: ComponentProps<typeof Animated.View> & { sheet: SheetController }) {
  return <Animated.View renderToHardwareTextureAndroid={useSheetMoves(sheet)} {...props} />;
}

const REACHED = { transform: [{ translateY: reach.y }] };

function HomeScreen() {
  const { settings, update } = useLauncherSettings();
  // After "Not allowed" the question is not asked again by itself; Settings, Phone check still offers it.
  const { status, requestDefault } = useLauncherSetup(!settings.homeCardDismissed);
  const { apps, defaults, available } = useInstalledApps();
  useIconPreload(apps);
  // Hidden apps are left out of the app drawer, search and the widgets; the bottom icons keep what was chosen for them.
  const shownApps = useMemo(() => apps.filter((a) => !settings.hidden.includes(a.packageName)), [apps, settings.hidden]);
  const hiddenApps = useMemo(() => (settings.hiddenFolder ? apps.filter((a) => settings.hidden.includes(a.packageName)) : []), [apps, settings.hidden, settings.hiddenFolder]);
  const updates = useOtaUpdates();
  useAutoBackup();
  const [helpOpen, setHelpOpen] = useState(false);
  const openHelp = useCallback(() => setHelpOpen(true), []);
  /** A page of Settings asked for from outside: a new object each time. */
  const [askedPage, setAskedPage] = useState<{ page: SettingsPage } | null>(null);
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

  useEffect(makeDialerReady, []);
  useEffect(keepMissedOnce, []);
  useEffect(easeNight, []);
  // The lock screen and the pulled-down centres too: they are screens of their own in the same JavaScript.
  useEffect(() => loadTheRest([() => require('./src/lockscreen/LockScreen'), () => require('./src/controlcenter/PanelRoot')]), []);

  const [searchOpen, setSearchOpen] = useState(false);
  const search = useComing(searchOpen);
  const openSearch = useCallback(() => setSearchOpen(true), []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);
  const now = useNow();
  const { picture, photo, greeting } = useScenery(settings, now);
  // One's own photo: its own colours once they are read (PhotoStripesReader), not those of the picture hung before.
  const stripes = usePhotoStripes(photo);
  const glow = useMemo(() => (photo ? (stripes ? glowOf({ colors: stripes as Wallpaper['colors'] }) : PHOTO_GLOW) : glowOf(picture)), [photo, picture, stripes]);
  const backdrop = useMemo(() => ({ picture, photo }), [picture, photo]);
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
  useEffect(() => {
    setRecentsInPlace(settings.replaceRecents);
  }, [settings.replaceRecents]);
  useEffect(() => tellRecentsGround({ picture, photo }, Dimensions.get('window'), stripes), [picture, photo, stripes]);
  useEffect(() => tellPhoneWallpaper(settings.phoneWallpaper ? { picture, photo } : null, Dimensions.get('window')), [picture, photo, settings.phoneWallpaper]);
  const { homeHandlers, drawer } = useHomeSheets({
    onPanel: openPanel,
    drawerOn: settings.appDrawer,
    recentsOn: settings.recentApps,
    onDrawerOpened: settings.swipeHintSeen ? undefined : markSwipeHintSeen,
  });
  const { controller: drawerController, hide: hideDrawer } = drawer;
  // No picture of the home screen is kept for the way back while something lies over it.
  useEffect(() => {
    LauncherKit?.setHomeCovered?.(drawer.open || searchOpen);
  }, [drawer.open, searchOpen]);
  const stepBack = useStepBack(drawerController.translateY);
  const home = useFocusHome();
  const doubleTap = useDoubleTap();
  // The home screen pulled down to the thumb: a tap on the empty place above it, Back, Home or a sheet puts it back.
  const pulled = useReachOpen();
  const putBack = useCallback(() => reach.settle(false), []);
  useReachGoes();
  useBackLayer(pulled, putBack);
  useEffect(() => {
    if (helpOpen || searchOpen || panel || recentsOpen) reach.shut();
  }, [helpOpen, searchOpen, panel, recentsOpen]);
  // Covered widgets stop their timers: once the app drawer is there, and until it has gone.
  const widgetsShown = !drawer.covers;

  /** Search and the App Library go: an app was opened from Search, or something was put on the home screen behind them. */
  const clearHome = useCallback(() => {
    closeSearch();
    hideDrawer();
  }, [closeSearch, hideDrawer]);
  /** A page of Settings, found in Search. */
  const openPage = useCallback((page: SettingsPage) => {
    closeSearch();
    setAskedPage({ page });
    setHelpOpen(true);
  }, [closeSearch]);
  const { appDrawer } = settings;
  const allApps = useCallback(() => (appDrawer ? drawerController.settle(true) : openSearch()), [appDrawer, drawerController, openSearch]);
  const closeSheets = useCallback(() => {
    setHelpOpen(false);
    setSearchOpen(false);
    setPanel(null);
    closeAppMenu();
    closeConfirm();
    hideDrawer();
    if (reach.open) reach.settle(false);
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
    // "Manage" on the list of recent apps.
    const settingsPage = LauncherKit?.addListener('onOpenSettings', ({ page }) => {
      closeSheets();
      if (page !== 'recents' && page !== 'keyboard' && page !== 'messages' && page !== 'focus') return;
      setAskedPage({ page });
      setHelpOpen(true);
    });
    return () => {
      home?.remove();
      recents?.remove();
      settingsPage?.remove();
    };
  }, [closeSheets]);

  // A launcher is the home screen: Back closes the top layer (Updates & help, the app screen, widget edit mode),
  // but never the launcher.
  // Android gives Back to the handler added last. So the handler is added again whenever a sheet opens or this screen comes back to the front: it is then on top.
  // (Without drawing the home screen anew: that stood in the way of a centre just pulled down, which this hears of too.)
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const back = () => {
      // One JavaScript serves every screen: the phone app's Back is its own.
      if (front() || messagesInFront()) return false;
      // Nor is it this screen's while a centre lies over it in its own window: that one came first, so it is asked next.
      if (!panel && steps.now > 0) return false;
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
    };
    let sub = BackHandler.addEventListener('hardwareBackPress', back);
    const again = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      sub.remove();
      sub = BackHandler.addEventListener('hardwareBackPress', back);
    });
    return () => {
      sub.remove();
      again.remove();
    };
  }, [
    helpOpen,
    searchOpen,
    panel,
    drawer.open,
    drawerController,
    hideDrawer,
  ]);

  return (
    // Swipe up anywhere on the home screen: All apps. Swipe down: Android's own panel.
    // The gesture lives on the outermost view, outside the blur target, so the
    // blur layer can't get between it and the touches.
    <View style={styles.fill} onTouchStart={noteTouch} {...(helpOpen || searchOpen || panel || recentsOpen ? undefined : homeHandlers)}>
      {/* White: every wallpaper is dark at its top, and the light sheets put a dark strip behind the status bar (StatusBarBand). */}
      <BarWords />
      <PhotoStripesReader photo={photo} />
      <BlurTargetView ref={homeRef} style={styles.fill}>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, stepped.wallpaper]}>
          <Animated.View style={[StyleSheet.absoluteFill, stepBack.wallpaper]}>
            <HomeBackdrop picture={picture} photo={photo} soft />
            <LiveWeather seen={widgetsShown && !helpOpen && !searchOpen && !panel && !recentsOpen} sheet={drawerController} />
          </Animated.View>
        </Animated.View>
        {/* Touch and hold on the empty space around the Search button and the bottom icons opens Settings too. */}
        {/* collapsable: without it Android drops this view (it draws nothing) and the taps with it. */}
        {/* Hidden from screen readers, which have "Open Settings": to them this would be a button with no name. */}
        <Pressable accessible={false} focusable={false} importantForAccessibility="no" collapsable={false} style={StyleSheet.absoluteFill} onPress={pulled ? putBack : doubleTap} android_disableSound onLongPress={openHelp} />
        <Animated.View pointerEvents="box-none" style={[styles.fill, stepped.icons]}>
        <StepsBack sheet={drawerController} pointerEvents="box-none" style={[styles.fill, stepBack.icons]}>
        <Animated.View pointerEvents="box-none" style={[styles.fill, REACHED]}>
        <Clear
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
            {settings.easyMode ? (
              <EasyHome apps={shownApps} defaults={defaults} active={widgetsShown} onAllApps={allApps} onSettings={openHelp} />
            ) : (
              <WidgetsPage key={home} of={home} apps={shownApps} active={widgetsShown} onOpenSettings={openHelp} onAdded={clearHome} startPage={isWorkTime(settings, now) ? 1 : 0} />
            )}
          </View>
          {/* A View lets a tap on the hint through to Settings: Android ignores pointerEvents on text itself. */}
          {!settings.swipeHintSeen && !settings.easyMode && (
            <View pointerEvents="none">
              <Text style={[styles.lifted, styles.swipeHint]}>
                Swipe up for apps{settings.recentApps ? ', or swipe up and hold for recent apps' : ''}{'\n'}Swipe down: left for notifications, right for quick settings
              </Text>
            </View>
          )}
          {!!greeting && (
            <View pointerEvents="none">
              <Text style={[styles.lifted, styles.greeting]}>{greeting}</Text>
            </View>
          )}
          {updates.isUpdatePending && <UpdateCard publishedAt={updates.readyDate} onRestart={updates.apply} />}
          {/* With the app drawer off, Search is the way to every app: it stays. */}
          {!settings.easyMode && (settings.searchBar || !settings.appDrawer) && (
            <SearchBar onPress={openSearch} />
          )}
          {!settings.easyMode && <Dock shortcuts={dockShortcuts} defaults={defaults} apps={apps} />}
        </Clear>
        </Animated.View>
        </StepsBack>
        </Animated.View>
      </BlurTargetView>
      {stepBack.shade && <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.shade, stepBack.shade]} />}

      <AppDrawer
        open={drawer.open}
        controller={drawerController}
        blurTarget={homeRef}
        glow={glow}
        apps={shownApps}
        hidden={hiddenApps}
        available={available}
        onClose={drawer.hide}
        onSearch={openSearch}
        covered={searchOpen}
      />
      <Comes open={searchOpen} of={search}>
        <SearchScreen blurTarget={homeRef} apps={shownApps} onClose={closeSearch} onOpened={clearHome} onSettings={openPage} />
      </Comes>
      {settings.earCard && <EarCard active={widgetsShown && !helpOpen && !searchOpen && !panel && !recentsOpen} apps={shownApps} />}
      <TakeOff />
      {panel && <Panel key={panel} kind={panel} onClose={closePanel} />}
      <Recents shown={recentsOpen} apps={shownApps} backdrop={backdrop} />
      <AppMenu />
      <ConfirmDialog />
      <HelpSheet
        shown={helpOpen}
        visible={helpOpen}
        asked={askedPage}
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
    <SafeArea>
      <LauncherSettingsProvider>
        <HomeScreen />
      </LauncherSettingsProvider>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  shade: { backgroundColor: '#000000' },
  // Straight on the wallpaper, which may be pale just there.
  lifted: { color: '#FFFFFF', textAlign: 'center', marginBottom: 10, textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6 },
  greeting: { fontSize: 22, fontWeight: '700' },
  swipeHint: { fontSize: 13, lineHeight: 19 },
});
