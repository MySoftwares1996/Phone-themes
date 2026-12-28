import { SoftPressable as Pressable } from '../design/SoftPressable';
import { PopIn } from '../design/PopIn';
import { Modal, StyleSheet, View } from 'react-native';

import { closeConfirm, useQuestion } from '../confirm';
import { ui } from '../design/controls';
import { Text } from '../design/systemFont';
import { useLightScheme } from '../pixel/md';

/** Draws the question asked through askToConfirm: Cancel, or the action named. */
export function ConfirmDialog() {
  const q = useQuestion();
  useLightScheme(); // redraw when the light or dark scheme changes
  if (!q) return null;
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={closeConfirm}>
      <Pressable style={[StyleSheet.absoluteFill, ui.scrim]} onPress={closeConfirm} accessibilityLabel="Close" />
      <View style={styles.wrap} pointerEvents="box-none">
        <PopIn style={[ui.dialog, styles.card]}>
          <Text style={ui.title}>{q.title}</Text>
          <Text style={[ui.body, styles.body]}>{q.body}</Text>
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              onPress={closeConfirm}
              style={({ pressed }) => [ui.button, ui.quietButton, styles.grow, pressed && styles.pressed]}
            >
              <Text style={[ui.buttonText, ui.quietButtonText]}>Cancel</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={q.action}
              onPress={() => {
                closeConfirm();
                q.onYes();
              }}
              style={({ pressed }) => [ui.button, styles.grow, pressed && styles.pressed]}
            >
              <Text style={ui.buttonText}>{q.action}</Text>
            </Pressable>
          </View>
        </PopIn>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
  card: { padding: 20 },
  body: { marginTop: 6 },
  row: { flexDirection: 'row', gap: 8, marginTop: 18 },
  grow: { flex: 1 },
  pressed: { opacity: 0.7 },
});
