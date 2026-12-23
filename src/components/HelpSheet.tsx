import { useEffect, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { slide } from '../design/slide';
import type { useOtaUpdates } from '../hooks/useOtaUpdates';
import { md } from '../pixel/md';
import { useLightScheme } from '../pixel/scheme';
import { MissingFeaturesSection, ReportSection, UpdatesSection } from './help/sections';
import { styles } from './help/ui';

/** Updates & help: the running version, updates and the problem report, on one page over the home screen. */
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
        <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
          <Text accessibilityRole="header" style={styles.title}>
            Updates & help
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
          <UpdatesSection updates={updates} />
          <MissingFeaturesSection />
          <ReportSection />
        </ScrollView>
      </Animated.View>
    </View>
  );
}
