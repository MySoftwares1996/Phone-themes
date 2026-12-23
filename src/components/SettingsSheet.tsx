import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { useEffect, useMemo, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Animated, AppState, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit, type InstalledApp } from '../../modules/launcher-kit';
import { useSheetLayer } from '../backStack';
import type { useEdgeTrigger } from '../hooks/useEdgeTrigger';
import type { useOtaUpdates } from '../hooks/useOtaUpdates';
import { usePowerSave } from '../hooks/powerSave';
import { useLiveSettings } from '../liveAlerts/liveAlerts';
import { isStillPhoneApp, openDefaultAppsSettings } from '../phoneApp';
import { ink, md } from '../pixel/md';
import { useLightScheme } from '../pixel/scheme';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { buildFeatureChecks, buildSetupChecks } from '../settings/health';
import { PAGE_TITLES, searchSettings, type Route, type SectionId } from './settings/catalog';
import { AlertsPage, HelpPage, HomePage, LAYOUT_TEXT, LookPage, PanelsPage, PhonePage, SCHEME_LABEL, SectionPlaces } from './settings/pages';
import { SetupProgressCard, askWifiName, batteryScreen, useWifiNameAllowed } from './settings/sections';
import { BLUE, Divider, GREEN, Row, Section, SwitchRow, styles } from './settings/ui';

function useOnResume<T>(read: () => T) {
  const [value, setValue] = useState(read);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setValue(read()));
    return () => sub.remove();
  }, [read]);
  return value;
}

const readNotificationAccess = () => LauncherKit?.hasNotificationAccess() ?? false;

const readDefaultLauncher = () => LauncherKit?.isDefaultLauncher() ?? false;

/**
 * Settings: a full-screen page over the home screen. One short list of six groups; each opens one page with
 * everything about it, and the search jumps to the right place on that page.
 */
export function SettingsSheet({
  visible,
  updates,
  edge,
  apps,
  blurTarget,
  onClose,
}: {
  visible: boolean;
  updates: ReturnType<typeof useOtaUpdates>;
  edge: ReturnType<typeof useEdgeTrigger>;
  apps: InstalledApp[];
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
  onClose: () => void;
}) {
  useLightScheme(); // redraw in the other colours when the phone's theme changes
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const { settings, update } = useLauncherSettings();
  const liveSettings = useLiveSettings();
  // Hot or on Battery saver: no live blur behind Settings (the tint alone is light work).
  const saving = usePowerSave();
  // iOS-style navigation: the list, and one page pushed on top of it.
  const [route, setRoute] = useState<Route | null>(null);
  const [shown, setShown] = useState<Route | null>(null);
  const [push] = useState(() => new Animated.Value(0));
  const pageScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  /** The section a search result is on: the page scrolls to it while it is being laid out. */
  const wanted = useRef<SectionId | null>(null);
  const place = useMemo(
    () => (id: SectionId, y: number) => {
      if (wanted.current === id && y > 0) pageScroll.current?.scrollTo({ y: y - 8, animated: false });
    },
    [],
  );
  const go = (r: Route, section?: SectionId) => {
    wanted.current = section ?? null;
    setTimeout(() => (wanted.current = null), 700);
    setShown(r);
    setRoute(r);
    Animated.spring(push, { toValue: 1, stiffness: 320, damping: 34, mass: 1, useNativeDriver: true }).start();
  };
  const back = () => {
    setRoute(null);
    Animated.timing(push, { toValue: 0, duration: 230, useNativeDriver: true }).start(({ finished }) => {
      if (finished) setShown(null);
    });
  };
  // One switch for the theme's notification centre, control centre and status row (details live under Options).
  const panelsOn = settings.panelStatusBar || settings.homeStatusBar || settings.statusEverywhere || (edge.supported && edge.enabled);
  const setPanels = (on: boolean) => {
    update({ panelStatusBar: on, homeStatusBar: on, statusEverywhere: on });
    if (edge.supported && edge.enabled !== on) edge.setEnabled(on);
  };
  const [anim] = useState(() => new Animated.Value(0));
  const [mounted, setMounted] = useState(visible);
  const [query, setQuery] = useState('');
  const results = query.trim() ? searchSettings(query) : null;
  const notificationAccess = useOnResume(readNotificationAccess);
  const isDefault = useOnResume(readDefaultLauncher);
  const stillPhoneApp = useOnResume(isStillPhoneApp);
  const wifiNameAllowed = useWifiNameAllowed();
  const setupChecks = buildSetupChecks({
    isDefault,
    notificationAccess,
    overlayWanted: edge.supported && edge.enabled,
    overlayPermitted: edge.permitted,
    topEdge: edge.topEdge,
    topEdgeEnabled: edge.topEdgeEnabled,
    wifiName: wifiNameAllowed,
    stillPhoneApp,
  });
  const todo = setupChecks.filter((c) => c.state === 'todo').length;
  const missingFeatures = buildFeatureChecks().some((f) => !f.available && f.inLatestApp);
  /** Opens the Android screen for one of the setup checks. */
  const doNext = (id: string) => {
    if (id === 'home') LauncherKit?.openHomeSettings();
    else if (id === 'phoneApp') openDefaultAppsSettings();
    else if (id === 'notifications') LauncherKit?.requestNotificationAccess();
    else if (id === 'topEdge') edge.openAccessibilitySettings();
    else if (id === 'overlay') edge.requestPermission();
    else if (id === 'wifiName') void askWifiName();
    else if (id === 'battery') batteryScreen(edge);
    else go('phone');
  };

  // Android Back: out of a page first (the home screen's Back handler asks this layer before closing Settings).
  useSheetLayer('settings', visible && route !== null, () => back());

  // Closed: the next opening starts at the list.
  useEffect(() => {
    if (visible) return;
    const t = setTimeout(() => {
      setRoute(null);
      setShown(null);
      setQuery('');
      push.setValue(0);
    }, 300);
    return () => clearTimeout(t);
  }, [visible, push]);

  useEffect(() => {
    if (visible) {
      const t = setTimeout(() => setMounted(true), 0);
      Animated.spring(anim, { toValue: 1, stiffness: 300, damping: 32, mass: 1, useNativeDriver: true }).start();
      return () => clearTimeout(t);
    }
    Animated.timing(anim, { toValue: 0, duration: 200, useNativeDriver: true }).start(({ finished }) => {
      if (finished) setMounted(false);
    });
  }, [visible, anim]);

  if (!mounted && !visible) return null;

  const pageStyle = {
    opacity: anim.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 0.7, 1] }),
    transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [height * 0.12, 0] }) }],
  };

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={visible ? 'auto' : 'none'}>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: anim }]}>
        {blurTarget && !saving ? (
          <BlurView
            blurTarget={blurTarget}
            blurMethod="dimezisBlurViewSdk31Plus"
            intensity={90}
            tint="dark"
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: md.surface },
          ]}
        />
      </Animated.View>

      <Animated.View style={[styles.fill, pageStyle]}>
        {/* Main list: iOS Settings. Each row opens its own page, sliding in from the right. */}
        <Animated.View
          style={[
            styles.fill,
            {
              opacity: push.interpolate({ inputRange: [0, 0.6], outputRange: [1, 0], extrapolate: 'clamp' }),
              transform: [{ translateX: push.interpolate({ inputRange: [0, 1], outputRange: [0, -width * 0.28] }) }],
            },
          ]}
          pointerEvents={route ? 'none' : 'auto'}
        >
          <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
            <Text style={styles.title}>Settings</Text>
            <Pressable
              accessibilityRole="button"
              onPress={onClose}
              style={({ pressed }) => [styles.doneButton, pressed && styles.rowPressed]}
            >
              <Text style={styles.doneLink}>Done</Text>
            </Pressable>
          </View>
          {/* Search: finds any setting and opens the page it is on. */}
          <View style={styles.searchBox}>
            <Ionicons name="search" size={18} color={ink.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search settings"
              placeholderTextColor={ink.muted}
              style={styles.searchInput}
              returnKeyType="search"
              autoCorrect={false}
              accessibilityLabel="Search settings"
            />
            {query ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery('')} hitSlop={16}>
                <Ionicons name="close-circle" size={18} color={ink.muted} />
              </Pressable>
            ) : null}
          </View>
          <ScrollView
            style={styles.fill}
            contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {results ? (
              results.length ? (
                <Section>
                  {results.map((r, i) => (
                    <View key={r.title}>
                      {i > 0 && <Divider />}
                      <Row icon="search" color="#636366" title={r.title} subtitle={PAGE_TITLES[r.route]} onPress={() => go(r.route, r.section)} chevron />
                    </View>
                  ))}
                </Section>
              ) : (
                <Text style={styles.noResults}>No settings match “{query.trim()}”</Text>
              )
            ) : (
              <>
                {LauncherKit && <SetupProgressCard checks={setupChecks} onNext={doNext} />}
                <Section>
                  <SwitchRow
                    icon="toggle"
                    color="#30B0C7"
                    title="Notification centre, control centre & status bar"
                    subtitle={!panelsOn ? 'Off: Android’s own' : edge.supported && !edge.topEdge ? 'Needs access: tap here' : 'The theme’s own, in every app'}
                    value={panelsOn}
                    onChange={setPanels}
                    onOpen={() => go('panels')}
                  />
                  <Divider />
                  <Row
                    icon="color-palette"
                    color="#5E5CE6"
                    title={PAGE_TITLES.look}
                    subtitle="Light or dark · wallpaper · theme"
                    right={<Text style={styles.value}>{SCHEME_LABEL[settings.pixelColors]}</Text>}
                    onPress={() => go('look')}
                    chevron
                  />
                  <Divider />
                  <Row
                    icon="grid"
                    color="#FF6B35"
                    title={PAGE_TITLES.home}
                    subtitle="Layout · icons · widgets"
                    right={<Text style={styles.value}>{LAYOUT_TEXT[settings.layout].label}</Text>}
                    onPress={() => go('home')}
                    chevron
                  />
                  <Divider />
                  <Row
                    icon="notifications"
                    color="#FF375F"
                    title={PAGE_TITLES.alerts}
                    subtitle="Capsule · charging animation"
                    right={<Text style={styles.value}>{liveSettings.enabled ? 'On' : 'Off'}</Text>}
                    onPress={() => go('alerts')}
                    chevron
                  />
                  {LauncherKit && (
                    <>
                      <Divider />
                      <Row
                        icon="shield-checkmark"
                        color={GREEN}
                        title={PAGE_TITLES.phone}
                        subtitle="Home app · access · battery"
                        right={
                          todo > 0 ? (
                            <View style={styles.badge} accessibilityLabel={`${todo} to do`}>
                              <Text style={styles.badgeText}>{todo}</Text>
                            </View>
                          ) : (
                            <Text style={styles.value}>All set</Text>
                          )
                        }
                        onPress={() => go('phone')}
                        chevron
                      />
                    </>
                  )}
                  <Divider />
                  <Row
                    icon="cloud-download"
                    color={BLUE}
                    title={PAGE_TITLES.help}
                    subtitle="Version · send a report"
                    right={
                      updates.isUpdatePending || missingFeatures ? (
                        <Text style={styles.valueWarn}>{updates.isUpdatePending ? 'Restart' : 'Install app'}</Text>
                      ) : undefined
                    }
                    onPress={() => go('help')}
                    chevron
                  />
                </Section>
              </>
            )}
          </ScrollView>
        </Animated.View>

        {/* Detail page. */}
        {shown && (
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              {
                opacity: push.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 1, 1] }),
                transform: [{ translateX: push.interpolate({ inputRange: [0, 1], outputRange: [width, 0] }) }],
              },
            ]}
            pointerEvents={route ? 'auto' : 'none'}
          >
            <View style={[styles.navBar, { paddingTop: insets.top + 6 }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back to Settings"
                onPress={back}
                style={({ pressed }) => [styles.backButton, pressed && styles.rowPressed]}
              >
                <Ionicons name="arrow-back" size={24} color={ink.text} />
              </Pressable>
              <Text accessibilityRole="header" numberOfLines={1} style={styles.navTitle}>
                {PAGE_TITLES[shown]}
              </Text>
            </View>
            <ScrollView
              key={shown}
              ref={pageScroll}
              style={styles.fill}
              contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
              showsVerticalScrollIndicator={false}
            >
              <SectionPlaces.Provider value={place}>
                {shown === 'look' && <LookPage />}
                {shown === 'home' && <HomePage apps={apps} />}
                {shown === 'panels' && <PanelsPage edge={edge} on={panelsOn} onChange={setPanels} />}
                {shown === 'alerts' && <AlertsPage notificationAccess={notificationAccess} />}
                {shown === 'phone' && <PhonePage edge={edge} checks={setupChecks} onOpen={doNext} />}
                {shown === 'help' && <HelpPage updates={updates} />}
              </SectionPlaces.Provider>
            </ScrollView>
          </Animated.View>
        )}
      </Animated.View>
    </View>
  );
}
