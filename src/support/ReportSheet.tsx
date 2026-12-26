import Ionicons from '@expo/vector-icons/Ionicons';
import { themed } from '../pixel/md';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, Share, View } from 'react-native';
import { SOFT_SCROLL } from '../design/softScroll';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DIM, INK, PAGE, styles as page, CARD } from '../components/help/ui';
import { radius, space } from '../design/tokens';
import { buildReport, clearReport } from './report';
import { noted } from './errorLog';

/**
 * Shows the problem report in full before it goes anywhere, then hands it to Android's share sheet (WhatsApp to
 * yourself, Gmail, Drive…). Nothing is sent by the launcher itself.
 */
export function ReportSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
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
      <View style={[styles.backdrop, { paddingTop: insets.top + 30 }]}>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 14 }]}>
          <View style={styles.head}>
            <Text style={styles.title}>Problem report</Text>
            <View style={styles.links}>
              <Pressable
                accessibilityRole="button"
                disabled={!text}
                onPress={() => {
                  clearReport();
                  setRound((n) => n + 1);
                }}
                style={page.doneButton}
              >
                <Text style={page.doneText}>Clear</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={onClose} style={page.doneButton}>
                <Text style={page.doneText}>Close</Text>
              </Pressable>
            </View>
          </View>
          <Text style={styles.body}>
            This is everything in the report: the app version, your phone model, what the launcher is allowed to do,
            the last crash and recent errors. No contacts, numbers, messages or notifications. Share it to yourself,
            then paste or attach it in your chat with Claude.
          </Text>
          <ScrollView {...SOFT_SCROLL} style={styles.box} contentContainerStyle={styles.boxInner}>
            {text ? <Text style={styles.mono} selectable>{text}</Text> : <ActivityIndicator color={INK} />}
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            disabled={!text}
            onPress={share}
            style={({ pressed }) => [styles.button, (pressed || !text) && styles.pressed]}
          >
            <Ionicons name="share-outline" size={20} color="#FFFFFF" />
            <Text style={styles.buttonText}>Share report</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = themed(() => ({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: { flex: 1, overflow: 'hidden', backgroundColor: PAGE, borderTopLeftRadius: radius.large, borderTopRightRadius: radius.large, padding: space.xl, gap: space.md },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: INK, fontSize: 22, fontWeight: '700' },
  links: { flexDirection: 'row', gap: space.sm },
  body: { color: DIM, fontSize: 13, lineHeight: 19 },
  box: { flex: 1, borderRadius: radius.medium, backgroundColor: CARD },
  boxInner: { padding: space.md },
  mono: { color: INK, fontSize: 12, fontFamily: 'monospace', lineHeight: 17 },
  button: { minHeight: 52, flexDirection: 'row', gap: space.sm, alignItems: 'center', justifyContent: 'center', borderRadius: 26, backgroundColor: '#1C1C1E' },
  buttonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  pressed: { opacity: 0.5 },
}));
