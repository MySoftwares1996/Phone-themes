import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { PanResponder, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { SoftPressable as Pressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';

/** The parts every "edit on the screen itself" page is made of, the same everywhere. */

/** The lit edge of liquid glass. */
export const EDGE = 'inset 0px 1px 0px rgba(255,255,255,0.55), inset 0px 0px 0px 1px rgba(255,255,255,0.22)';

/** A glass pill: white when it is the one to press. */
export function Pill({ title, label, onPress, solid }: { title: string; label?: string; onPress: () => void; solid?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={[styles.pill, solid && styles.solid]}>
      <Text style={[styles.pillText, solid && styles.solidText]}>{title}</Text>
    </Pressable>
  );
}

/** Cancel on the left, Done on the right, anything else between them. */
export function EditBar({ onCancel, onDone, children, style }: { onCancel: () => void; onDone: () => void; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.bar, style]} pointerEvents="box-none">
      <Pill title="Cancel" onPress={onCancel} />
      {children}
      <Pill title="Done" onPress={onDone} solid />
    </View>
  );
}

/** The "−" on something that can be taken off. */
export function Minus({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${label}`} hitSlop={10} onPress={onPress} style={styles.minus}>
      <Ionicons name="remove" size={18} color="#17181d" />
    </Pressable>
  );
}

/** A finger dragging a part. Its answer is kept up to date without the responder being made again. */
class Drag {
  private from = 0;
  private value = 0;
  private done: (next: number) => void = () => {};
  keep(value: number, done: (next: number) => void) {
    this.value = value;
    this.done = done;
  }
  start() {
    this.from = this.value;
  }
  move(by: number) {
    this.done(this.from + by);
  }
}

/** The round grip at a clock's corner: down makes it bigger. `per` is how far a finger goes for one step. */
export function Grip({ label, value, min, max, per, onChange }: { label: string; value: number; min: number; max: number; per: number; onChange: (v: number) => void }) {
  const [drag] = useState(() => new Drag());
  const bounded = (v: number) => Math.round(Math.min(max, Math.max(min, v)));
  useEffect(() => {
    drag.keep(value, (next) => {
      const made = bounded(next);
      if (made !== value) onChange(made);
    });
  });
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderGrant: () => drag.start(),
        onPanResponderMove: (_e, g) => drag.move(g.dy / per),
        onPanResponderTerminationRequest: () => false,
      }),
    [drag, per],
  );
  return (
    <View
      {...pan.panHandlers}
      style={styles.grip}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onChange(bounded(value + (e.nativeEvent.actionName === 'increment' ? 10 : -10)))}
    >
      <Ionicons name="resize" size={20} color="#17181d" />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pill: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 20, backgroundColor: 'rgba(20,22,34,0.55)', boxShadow: EDGE },
  pillText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  solid: { backgroundColor: '#fff' },
  solidText: { color: '#000' },
  minus: { position: 'absolute', left: -6, top: -6, width: 22, height: 22, borderRadius: 11, backgroundColor: '#E9E9EE', alignItems: 'center', justifyContent: 'center' },
  grip: { alignSelf: 'flex-end', width: 38, height: 38, borderRadius: 19, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', marginTop: -8 },
});
