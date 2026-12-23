import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

import { ui } from '../design/controls';
import { space } from '../design/tokens';
import { ink, themed } from '../pixel/md';

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  /** One line that says what to do or why it is empty. */
  body?: string;
  /** A single next step, as a button. */
  action?: { label: string; onPress: () => void };
  /** Text colours for places that draw on their own background (the App Library). */
  color?: string;
  mutedColor?: string;
  minHeight?: number;
};

/**
 * The one empty (or error) state of the interface: an icon, what happened, and at most one thing to do about it.
 * Used by the App Library search.
 */
export function EmptyState({ icon, title, body, action, color, mutedColor, minHeight }: Props) {
  return (
    <View style={[styles.box, minHeight ? { minHeight } : null]} accessible accessibilityRole="text" accessibilityLabel={body ? `${title}. ${body}` : title}>
      <Ionicons name={icon} size={54} color={mutedColor ?? ink.a(0.4)} />
      <Text style={[styles.title, color ? { color } : null]}>{title}</Text>
      {body ? <Text style={[styles.body, mutedColor ? { color: mutedColor } : null]}>{body}</Text> : null}
      {action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action.label}
          onPress={action.onPress}
          style={({ pressed }) => [ui.button, styles.action, pressed && { opacity: 0.8 }]}
        >
          <Text style={ui.buttonText}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = themed(() => ({
  box: { alignItems: 'center', justifyContent: 'center', gap: space.sm, paddingHorizontal: space.xxl, paddingVertical: space.xxl },
  title: { ...ui.title, textAlign: 'center', marginTop: space.sm },
  body: { ...ui.body, textAlign: 'center' },
  action: { marginTop: space.md },
}));
