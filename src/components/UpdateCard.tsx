import { StyleSheet, View } from 'react-native';

import { SoftPressable as Pressable } from '../design/SoftPressable';
import { Appear } from '../design/Appear';
import { ui } from '../design/controls';
import { Text } from '../design/systemFont';
import { space } from '../design/tokens';
import { useLightScheme } from '../pixel/md';

/** Over the dock while a downloaded update waits: the app restarts into it only when asked. */
export function UpdateCard({ publishedAt, onRestart }: { publishedAt: Date | null; onRestart: () => void }) {
  useLightScheme(); // redraw when the light or dark scheme changes
  return (
    <Appear style={[ui.dialog, styles.card]}>
      <View style={styles.words}>
        <Text style={ui.title}>Update ready</Text>
        {publishedAt && (
          <Text style={ui.body}>
            Published {publishedAt.toLocaleDateString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
          </Text>
        )}
      </View>
      <Pressable accessibilityRole="button" onPress={onRestart} style={({ pressed }) => [ui.button, pressed && styles.pressed]}>
        <Text style={ui.buttonText}>Restart</Text>
      </Pressable>
    </Appear>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginHorizontal: space.lg, marginBottom: space.md, padding: space.lg },
  words: { flex: 1 },
  pressed: { opacity: 0.7 },
});
