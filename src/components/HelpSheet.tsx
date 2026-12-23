import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '../design/systemFont';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBackLayer } from '../backStack';
import { slide } from '../design/slide';
import type { useOtaUpdates } from '../hooks/useOtaUpdates';
import { ink, md } from '../pixel/md';
import { useLightScheme } from '../pixel/scheme';
import { HomeScreenSettings } from './help/homeScreen';
import { ReportSection, UpdatesRow, VersionNote } from './help/sections';
import { StatusBarBand } from './StatusBarBand';
import { Divider, Row, styles } from './help/ui';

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
  useLightScheme(); // redraw in the other colours when the phone's theme changes
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [anim] = useState(() => new Animated.Value(0));
  const [mounted, setMounted] = useState(visible);
  const [homePage, setHomePage] = useState(false);
  // Settings always opens on its first page.
  if (!visible && !mounted && homePage) setHomePage(false);
  useBackLayer(visible && homePage, () => setHomePage(false));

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
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: anim, backgroundColor: md.surface }]} />
      <Animated.View
        style={[
          styles.fill,
          {
            opacity: anim.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 0.7, 1] }),
            transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [height * 0.12, 0] }) }],
          },
        ]}
      >
        <StatusBarBand />
        <View style={[styles.header, { paddingTop: 10 }]}>
          {homePage && (
            <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => setHomePage(false)} style={styles.back}>
              <Ionicons name="chevron-back" size={26} color={ink.text} />
            </Pressable>
          )}
          <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={styles.title}>
            {homePage ? 'Home screen' : 'Settings'}
          </Text>
          <Pressable accessibilityRole="button" onPress={onClose} style={({ pressed }) => [styles.doneButton, pressed && styles.rowPressed]}>
            <Text style={styles.doneLink}>Done</Text>
          </Pressable>
        </View>
        <ScrollView
          style={styles.fill}
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
          showsVerticalScrollIndicator={false}
        >
          {homePage ? (
            <HomeScreenSettings />
          ) : (
            // One plain list, no headings; the version sits at the bottom.
            <View style={styles.grow}>
              <Row title="Home screen" icon="home-outline" onPress={() => setHomePage(true)} chevron />
              <Divider />
              <UpdatesRow updates={updates} />
              <ReportSection />
              <Divider />
              <VersionNote updates={updates} />
            </View>
          )}
        </ScrollView>
      </Animated.View>
    </View>
  );
}
