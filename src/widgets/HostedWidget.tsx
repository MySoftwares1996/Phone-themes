import Ionicons from '@expo/vector-icons/Ionicons';
import { requireNativeView } from 'expo';
import type { ComponentType } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '../design/systemFont';

import { LauncherKit } from '../../modules/launcher-kit';
import { Glass } from '../components/Glass';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { widgetRadius } from './widgetLayout';
import type { WidgetProps } from './widgets';

type NativeProps = { widgetId: number; clear?: boolean; onHold?: () => void; style?: StyleProp<ViewStyle> };

/** The native widget view; null without the Android code (tests, Expo Go). */
const Native: ComponentType<NativeProps> | null = (() => {
  try {
    return LauncherKit ? requireNativeView<NativeProps>('LauncherKit') : null;
  } catch {
    return null;
  }
})();

/** Whether this build of the app can put widgets from other apps on the widgets page. */
export function canHostWidgets() {
  return !!LauncherKit && Native !== null;
}

/**
 * A widget from another app (a bank, a music player, Google search), drawn by that app through Android.
 * Touch and hold starts editing, like the launcher's own widgets; while editing it takes no touches.
 */
export function HostedWidget({ widget, width, height, editing, onLongPress }: WidgetProps) {
  const radius = widgetRadius(height);
  // "Clear": nothing of ours behind the other app's widget, and its own card is taken away. The Android code keeps a
  // card with dark words see-through instead, so that they can still be read on the wallpaper.
  const { widgetStyle } = useLauncherSettings().settings;
  const clear = widgetStyle === 'clear';
  if (!Native || widget.hostId == null) {
    return (
      <Glass radius={radius} intensity={1.1} style={[styles.missing, { width, height }]}>
        <Ionicons name="apps" size={26} color="rgba(255,255,255,0.74)" />
        <Text style={styles.missingText} numberOfLines={2}>
          {widget.label ?? 'App widget'}
        </Text>
      </Glass>
    );
  }
  return (
    <View
      accessibilityLabel={widget.label ?? 'App widget'}
      pointerEvents={editing ? 'none' : 'auto'}
      style={[!clear && styles.frame, { width, height, borderRadius: radius }]}
    >
      {/* The same rounded glass frame and shadow as the launcher's own widgets. */}
      {widgetStyle === 'glass' && <Glass radius={radius} intensity={0.6} style={StyleSheet.absoluteFill} />}
      {widgetStyle === 'solid' && <View style={[StyleSheet.absoluteFill, styles.solid, { borderRadius: radius }]} />}
      {clear && widget.words === 'panel' && <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.light, { borderRadius: radius }]} />}
      {/* The app's card is gone, and most such widgets have dark words, lost on the wallpaper: the colours are turned
          round, dark to light, keeping greens green and oranges orange. */}
      <View style={[{ width, height, borderRadius: radius, overflow: 'hidden' }, clear && !widget.words && styles.turned]}>
        <Native widgetId={widget.hostId} clear={clear} onHold={onLongPress} style={{ width, height }} />
      </View>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.rim, { borderRadius: radius }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { boxShadow: '0px 8px 20px rgba(0,0,0,0.26)' },
  solid: { backgroundColor: '#1C2030' },
  turned: { filter: [{ invert: 1 }, { hueRotate: '180deg' }] },
  light: { backgroundColor: 'rgba(255,255,255,0.72)' },
  rim: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  missing: { alignItems: 'center', justifyContent: 'center', gap: 6, padding: 12 },
  missingText: { color: '#FFFFFF', fontWeight: '600', textAlign: 'center' },
});
