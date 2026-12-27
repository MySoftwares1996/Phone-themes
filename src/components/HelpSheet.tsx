import Ionicons from '@expo/vector-icons/Ionicons';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Animated, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SOFT_SCROLL } from '../design/softScroll';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBackLayer } from '../backStack';
import { ControlCenterPage } from '../controlcenter/ControlCenterPage';
import { controlCenter } from '../controlcenter/native';
import { useCallPermission } from '../emergency';
import { slide } from '../design/slide';
import { Appear } from '../design/Appear';
import type { useOtaUpdates } from '../hooks/useOtaUpdates';
import { HomeScreenSettings } from './help/homeScreen';
import { LockScreenSettings } from './help/lockScreen';
import { LauncherKit } from '../../modules/launcher-kit';
import { CrashCard, ReportRow, UpdatesRow, VersionCard } from './help/sections';
import { editorAsked, isLockOn } from '../lockscreen/config';
import { ChargingRow } from './help/charging';
import { readChecks, SetupCheck } from './help/setupCheck';
import { ThemeSettings } from './help/themes';
import { Appearance } from './help/appearance';
import { useLightScheme } from '../pixel/scheme';
import { savedWords, SaveRestore } from './help/saveRestore';
import { SettingsFound, SettingsSearch } from './help/search';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { THEMES } from '../settings/themes';
import { Card, INK, PAGE, Row, styles, TINTS } from './help/ui';

const TITLES = { home: 'Home screen', lock: 'Lock screen', themes: 'Themes', check: 'Phone check', about: 'About', save: 'Save and restore', control: 'Control Center' } as const;

/** Settings: the running version, updates and the problem report, on one page over the home screen. */
export function HelpSheet({
  visible,
  updates,
  onAddWidgets,
}: {
  onAddWidgets: () => void;
  visible: boolean;
  updates: ReturnType<typeof useOtaUpdates>;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [anim] = useState(() => new Animated.Value(0));
  const [mounted, setMounted] = useState(visible);
  const [page, setPage] = useState<keyof typeof TITLES | null>(null);
  const { settings } = useLauncherSettings();
  const light = useLightScheme();
  const calls = useCallPermission(visible ? page : '');
  const needed = visible && !page ? readChecks(calls.allowed).filter((c) => !c.ok && !c.optional).length : 0;
  const [query, setQuery] = useState('');
  // Settings always opens on its first page, with nothing searched.
  if (!visible && !mounted && page) setPage(null);
  if (!visible && !mounted && query) setQuery('');
  // Back empties a search first, then closes Settings.
  useBackLayer(visible && !page && !!query, () => setQuery(''));
  // Touch and hold on the lock screen: straight to its page, which opens the editor.
  if (visible && !page && editorAsked()) setPage('lock');
  useBackLayer(visible && !!page, () => setPage(null));

  useEffect(() => {
    if (visible) {
      const t = setTimeout(() => setMounted(true), 0);
      slide(anim, 1);
      return () => clearTimeout(t);
    }
    slide(anim, 0, () => setMounted(false));
  }, [visible, anim]);

  if (!mounted && !visible) return null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={visible ? 'auto' : 'none'}>
      {/* The clock and battery stand out from the page. */}
      {visible && <StatusBar style={light ? 'dark' : 'light'} />}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: anim, backgroundColor: PAGE }]} />
      <Animated.View
        style={[
          styles.fill,
          {
            opacity: anim.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 0.7, 1] }),
            transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [height * 0.12, 0] }) }],
          },
        ]}
      >
        <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
          {page && (
            <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => setPage(null)} style={styles.back}>
              <Ionicons name="chevron-back" size={24} color={INK} />
            </Pressable>
          )}
          <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={styles.title}>
            {page ? TITLES[page] : 'Settings'}
          </Text>
        </View>
        <ScrollView {...SOFT_SCROLL}
          style={styles.fill}
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {!page && <SettingsSearch query={query} onChange={setQuery} />}
          {/* A new one for each page, so that it arrives softly. */}
          <Appear key={`${page ?? 'first'}-${light}`} style={styles.grow}>
            {page === 'themes' ? (
              <ThemeSettings />
            ) : page === 'check' ? (
              <SetupCheck />
            ) : page === 'home' ? (
              <HomeScreenSettings />
            ) : page === 'lock' ? (
              <LockScreenSettings />
            ) : page === 'about' ? (
              <VersionCard updates={updates} />
            ) : page === 'save' ? (
              <SaveRestore />
            ) : page === 'control' ? (
              <ControlCenterPage />
            ) : query.trim() ? (
              <SettingsFound
                query={query}
                onOpen={(to) => {
                  setQuery('');
                  setPage(to);
                }}
              />
            ) : (
              <View style={styles.grow}>
                <Appearance />
                <Card>
                  <Row title="Phone Themes" subtitle="Version and updates" icon="layers" tint={TINTS.violet} onPress={() => setPage('about')} chevron />
                </Card>
                {controlCenter && (
                  <Card icons>
                    <Row title="Control Center" subtitle="Switches, notification history, reminders" icon="options" tint={TINTS.green} onPress={() => setPage('control')} chevron />
                  </Card>
                )}
                <Card icons>
                  <Row title="Themes" value={THEMES[settings.theme].name} icon="color-palette" tint={TINTS.blue} onPress={() => setPage('themes')} chevron />
                  <Row title="Home screen" icon="home" tint={TINTS.violet} onPress={() => setPage('home')} chevron />
                  <Row title="Add widgets" icon="apps" tint={TINTS.green} onPress={onAddWidgets} chevron />
                  {LauncherKit?.supportsLockScreen?.() && (
                    <Row title="Lock screen" value={isLockOn() ? 'On' : 'Off'} icon="lock-closed" tint={TINTS.orange} onPress={() => setPage('lock')} chevron />
                  )}
                  {LauncherKit?.supportsChargingAnimation?.() && <ChargingRow />}
                </Card>
                <Card icons>
                  <Row title="Save and restore" value={savedWords()} icon="save" tint={TINTS.blue} onPress={() => setPage('save')} chevron />
                </Card>
                <CrashCard />
                <Card icons>
                  <Row title="Phone check" value={needed ? `${needed} to fix` : 'All good'} icon={needed ? 'alert' : 'checkmark'} tint={needed ? TINTS.orange : TINTS.green} onPress={() => setPage('check')} chevron />
                  {updates.supported && <UpdatesRow updates={updates} />}
                  <ReportRow />
                </Card>
              </View>
            )}
          </Appear>
        </ScrollView>
      </Animated.View>
    </View>
  );
}
