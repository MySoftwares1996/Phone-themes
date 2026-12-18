import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { buildReport } from './report';
import { noted } from './errorLog';

/**
 * Shows the problem report in full before it goes anywhere, then hands it to Android's share sheet (WhatsApp to
 * yourself, Gmail, Drive…). Nothing is sent by the launcher itself.
 */
export function ReportSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState<string | null>(null);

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
  }, [visible]);

  const share = () => {
    if (text) Share.share({ title: 'Phone Themes problem report', message: text }).catch(noted('ReportSheet'));
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.backdrop, { paddingTop: insets.top + 30 }]}>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 14 }]}>
          <View style={styles.head}>
            <Text style={styles.title}>Problem report</Text>
            <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10}>
              <Text style={styles.close}>Close</Text>
            </Pressable>
          </View>
          <Text style={styles.note}>
            This is everything in the report: the app version, your phone model, what the launcher is allowed to do,
            the last crash and recent errors. No contacts, numbers, messages or notifications. Share it to yourself,
            then paste or attach it in your chat with Claude.
          </Text>
          <ScrollView style={styles.box} contentContainerStyle={styles.boxInner}>
            {text ? <Text style={styles.mono} selectable>{text}</Text> : <ActivityIndicator color="#FFFFFF" />}
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            disabled={!text}
            onPress={share}
            style={({ pressed }) => [styles.share, (pressed || !text) && styles.pressed]}
          >
            <Ionicons name="share-outline" size={20} color="#FFFFFF" />
            <Text style={styles.shareText}>Share report</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: { flex: 1, backgroundColor: '#11151F', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 18, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: '#FFFFFF', fontSize: 20, fontWeight: '700' },
  close: { color: '#0A84FF', fontSize: 16, fontWeight: '600' },
  note: { color: 'rgba(255,255,255,0.6)', fontSize: 13, lineHeight: 18 },
  box: { flex: 1, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.06)' },
  boxInner: { padding: 12 },
  mono: { color: 'rgba(255,255,255,0.85)', fontSize: 11.5, fontFamily: 'monospace', lineHeight: 16 },
  share: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#0A84FF',
  },
  shareText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  pressed: { opacity: 0.5 },
});
