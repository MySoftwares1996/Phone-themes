import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Animated, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SOFT_SCROLL } from '../design/softScroll';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBackLayer } from '../backStack';
import { ControlCenterPage } from '../controlcenter/ControlCenterPage';
import { History } from '../controlcenter/History';
import { Reminders } from '../controlcenter/Reminders';
import { NotificationOptions } from './help/alerts';
import { controlCenter } from '../controlcenter/native';
import { useCallPermission } from '../emergency';
import { slide } from '../design/slide';
import { Appear } from '../design/Appear';
import type { useOtaUpdates } from '../hooks/useOtaUpdates';
import { HomeScreenSettings } from './help/homeScreen';
import { LockScreenSettings } from './help/lockScreen';
import { CrashCard, VersionCard } from './help/sections';
import { Board } from './help/Board';
import { editorAsked } from '../lockscreen/config';
import { readChecks, SetupCheck } from './help/setupCheck';
import { ThemeSettings } from './help/themes';
import { savedWords, SaveRestore } from './help/saveRestore';
import { SettingsFound, SettingsSearch } from './help/search';
import { BACKDROP, INK, styles } from './help/ui';

const TITLES = { home: 'Home screen', lock: 'Lock screen', themes: 'Themes', check: 'Phone check', about: 'About', save: 'Save and restore', control: 'Control Center', alerts: 'Notification options', history: 'Notification history', reminders: 'Reminders' } as const;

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
      {visible && <StatusBar style="light" />}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: anim }]}>
        <LinearGradient colors={BACKDROP} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.View
        style={[
          styles.fill,
          {
            paddingTop: insets.top,
            opacity: anim.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 0.7, 1] }),
            transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [height * 0.12, 0] }) }],
          },
        ]}
      >
        {page ? (
          <>
            {/* What is left of the board above the sheet: a tap goes back to it. */}
            <Pressable accessibilityRole="button" accessibilityLabel="Close this page" onPress={() => setPage(null)} style={styles.peek}>
              <Text style={styles.peekText}>Settings</Text>
            </Pressable>
            {/* A new one for each page, so that it slides up softly. */}
            <Appear key={page} style={styles.sheet}>
              <View style={styles.header}>
                <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => setPage(null)} style={styles.back}>
                  <Ionicons name="chevron-back" size={24} color={INK} />
                </Pressable>
                <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={styles.sheetTitle}>
                  {TITLES[page]}
                </Text>
              </View>
              <ScrollView {...SOFT_SCROLL}
                style={styles.fill}
                contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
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
                ) : page === 'alerts' ? (
                  <NotificationOptions />
                ) : page === 'history' ? (
                  controlCenter && <History cc={controlCenter} />
                ) : page === 'reminders' ? (
                  controlCenter && <Reminders cc={controlCenter} />
                ) : (
                  <ControlCenterPage />
                )}
              </ScrollView>
            </Appear>
          </>
        ) : (
          <ScrollView {...SOFT_SCROLL}
            style={styles.fill}
            contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <Text accessibilityRole="header" style={styles.title}>Settings</Text>
            {query.trim() ? (
              <SettingsFound
                query={query}
                onOpen={(to) => {
                  setQuery('');
                  setPage(to);
                }}
              />
            ) : (
              <Appear style={styles.grow}>
                <Board updates={updates} needed={needed} saved={savedWords()} onOpen={setPage} onAddWidgets={onAddWidgets} />
                <CrashCard />
              </Appear>
            )}
            <SettingsSearch query={query} onChange={setQuery} />
          </ScrollView>
        )}
      </Animated.View>
    </View>
  );
}
