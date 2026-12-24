import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '../design/systemFont';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBackLayer } from '../backStack';
import { slide } from '../design/slide';
import type { useOtaUpdates } from '../hooks/useOtaUpdates';
import { HomeScreenSettings } from './help/homeScreen';
import { LockScreenSettings } from './help/lockScreen';
import { LauncherKit } from '../../modules/launcher-kit';
import { ReportSection, UpdatesRow, VersionCard } from './help/sections';
import { isLockOn, LAYOUT_NAMES, loadLock } from '../lockscreen/config';
import { ChargingCard } from './help/charging';
import { readChecks, SetupCheck } from './help/setupCheck';
import { ThemeSettings } from './help/themes';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { THEMES } from '../settings/themes';
import { BACKDROP, Card, Row, styles, TINTS } from './help/ui';

/** Settings: the running version, updates and the problem report, on one page over the home screen. */
export function HelpSheet({
  visible,
  updates,
  onClose,
}: {
  visible: boolean;
  updates: ReturnType<typeof useOtaUpdates>;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [anim] = useState(() => new Animated.Value(0));
  const [mounted, setMounted] = useState(visible);
  const [page, setPage] = useState<'home' | 'lock' | 'themes' | 'check' | null>(null);
  const { settings } = useLauncherSettings();
  const needed = visible && !page ? readChecks().filter((c) => !c.ok).length : 0;
  // Settings always opens on its first page.
  if (!visible && !mounted && page) setPage(null);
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
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: anim }]}>
        <LinearGradient colors={BACKDROP} style={StyleSheet.absoluteFill} />
      </Animated.View>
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
              <Ionicons name="chevron-back" size={28} color="#FFFFFF" />
            </Pressable>
          )}
          <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={styles.title}>
            {page === 'home' ? 'Home screen' : page === 'lock' ? 'Lock screen' : page === 'themes' ? 'Themes' : page === 'check' ? 'Phone check' : 'Settings'}
          </Text>
          <Pressable accessibilityRole="button" onPress={onClose} style={({ pressed }) => [styles.doneButton, pressed && styles.rowPressed]}>
            <Text style={styles.doneText}>Done</Text>
          </Pressable>
        </View>
        <ScrollView
          style={styles.fill}
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
          showsVerticalScrollIndicator={false}
        >
          {page === 'themes' ? (
            <ThemeSettings />
          ) : page === 'check' ? (
            <SetupCheck />
          ) : page === 'home' ? (
            <HomeScreenSettings />
          ) : page === 'lock' ? (
            <LockScreenSettings />
          ) : (
            <View style={styles.grow}>
              <VersionCard updates={updates} />
              <Card>
                <Row title="Themes" subtitle={THEMES[settings.theme].name} icon="color-palette" tint={TINTS.blue} onPress={() => setPage('themes')} chevron />
              </Card>
              <Card>
                <Row title="Phone check" subtitle={needed ? `${needed} to fix` : 'All good'} icon={needed ? 'alert' : 'checkmark'} tint={needed ? TINTS.orange : TINTS.green} onPress={() => setPage('check')} chevron />
              </Card>
              <Card>
                <Row title="Home screen" subtitle="Grid, icons, search bar" icon="home" tint={TINTS.violet} onPress={() => setPage('home')} chevron />
              </Card>
              {LauncherKit?.supportsLockScreen?.() && (
                <Card>
                  <Row
                    title="Lock screen"
                    subtitle={`${LAYOUT_NAMES[loadLock().layout]} · ${isLockOn() ? 'on' : 'off'}`}
                    icon="lock-closed"
                    tint={TINTS.orange}
                    onPress={() => setPage('lock')}
                    chevron
                  />
                </Card>
              )}
              {LauncherKit?.supportsChargingAnimation?.() && <ChargingCard />}
              <UpdatesRow updates={updates} />
              <ReportSection />
            </View>
          )}
        </ScrollView>
      </Animated.View>
    </View>
  );
}
