import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Share, View } from 'react-native';
import { Text } from '../design/systemFont';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ui } from '../design/controls';
import { hitSlopFor, radius, space } from '../design/tokens';
import { ink, md, themed, useLightScheme } from '../pixel/md';
import { buildReport, clearReport } from './report';
import { noted } from './errorLog';

/**
 * Shows the problem report in full before it goes anywhere, then hands it to Android's share sheet (WhatsApp to
 * yourself, Gmail, Drive…). Nothing is sent by the launcher itself.
 */
export function ReportSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  useLightScheme(); // redraw when the light or dark scheme changes
  const insets = useSafeAreaInsets();
  const [text, setText] = useState<string | null>(null);
  /** Goes up when the report is cleared, so it is made again. */
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    buildReport()
      .then((t) => alive && setText(t))
      .catch((e) => alive && setText(`The report could not be made: ${String(e)}`));
    return () => {
      alive = false;
      setText(null);
    };
  }, [visible, round]);

  const share = () => {
    if (text) Share.share({ title: 'Phone Themes problem report', message: text }).catch(noted('ReportSheet'));
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.backdrop, ui.scrim, { paddingTop: insets.top + 30 }]}>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 14 }]}>
          <View style={styles.head}>
            <Text style={ui.pageTitle}>Problem report</Text>
            <View style={styles.links}>
              <Pressable
                accessibilityRole="button"
                disabled={!text}
                onPress={() => {
                  clearReport();
                  setRound((n) => n + 1);
                }}
                hitSlop={hitSlopFor(20)}
              >
                <Text style={ui.link}>Clear</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={onClose} hitSlop={hitSlopFor(20)}>
                <Text style={ui.link}>Close</Text>
              </Pressable>
            </View>
          </View>
          <Text style={ui.body}>
            This is everything in the report: the app version, your phone model, what the launcher is allowed to do,
            the last crash and recent errors. No contacts, numbers, messages or notifications. Share it to yourself,
            then paste or attach it in your chat with Claude.
          </Text>
          <ScrollView style={styles.box} contentContainerStyle={styles.boxInner}>
            {text ? <Text style={styles.mono} selectable>{text}</Text> : <ActivityIndicator color={md.primary} />}
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            disabled={!text}
            onPress={share}
            style={({ pressed }) => [ui.button, (pressed || !text) && styles.pressed]}
          >
            <Ionicons name="share-outline" size={20} color={md.onPrimary} />
            <Text style={ui.buttonText}>Share report</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = themed(() => ({
  backdrop: { flex: 1 },
  sheet: { flex: 1, backgroundColor: md.surface, borderTopLeftRadius: radius.large, borderTopRightRadius: radius.large, padding: space.xl, gap: space.md },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  links: { flexDirection: 'row', gap: space.xl },
  box: { flex: 1, borderRadius: radius.medium, backgroundColor: md.surfaceContainer },
  boxInner: { padding: space.md },
  mono: { color: ink.text, fontSize: 12, fontFamily: 'monospace', lineHeight: 17 },
  pressed: { opacity: 0.5 },
}));
