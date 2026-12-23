import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { useSyncExternalStore } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
} from 'react-native';

import { ui } from '../design/controls';
import { ink, useLightScheme } from '../pixel/md';

/**
 * The menu that appears when you touch and hold empty space on the home
 * screen, like iOS: edit widgets, or open the home screen settings.
 * Any part of the home screen can ask for it with openHomeMenu.
 */
type MenuRequest = { x: number; y: number; onEditWidgets?: () => void };

let current: MenuRequest | null = null;
const listeners = new Set<() => void>();

function set(next: MenuRequest | null) {
  current = next;
  listeners.forEach((l) => l());
}

export function openHomeMenu(e: GestureResponderEvent, onEditWidgets?: () => void) {
  set({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, onEditWidgets });
}

function useMenuRequest() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}

const MENU_WIDTH = 248;
const ROW = 52;
const PAD = 6;

type IconName = ComponentProps<typeof Ionicons>['name'];

export function HomeMenu({ onOpenSettings }: { onOpenSettings: () => void }) {
  const request = useMenuRequest();
  useLightScheme(); // redraw when the light or dark scheme changes
  const { width, height } = useWindowDimensions();
  if (!request) return null;

  const items: { icon: IconName; label: string; onPress: () => void }[] = [
    ...(request.onEditWidgets
      ? [{ icon: 'apps' as IconName, label: 'Edit widgets', onPress: request.onEditWidgets }]
      : []),
    { icon: 'settings-outline', label: 'Home screen settings', onPress: onOpenSettings },
  ];
  const menuHeight = items.length * ROW + PAD * 2;
  const left = Math.min(Math.max(request.x - MENU_WIDTH / 2, 12), width - MENU_WIDTH - 12);
  // Above the finger when there's room, otherwise below it.
  const top =
    request.y - menuHeight - 24 > 40 ? request.y - menuHeight - 24 : Math.min(request.y + 24, height - menuHeight - 40);

  const close = () => set(null);
  return (
    <Modal transparent visible animationType="fade" onRequestClose={close} statusBarTranslucent>
      <Pressable style={[StyleSheet.absoluteFill, ui.scrim]} onPress={close} accessibilityLabel="Close menu" />
      <View style={[ui.dialog, styles.menu, { left, top, width: MENU_WIDTH }]}>
          {items.map((item) => (
            <Pressable
              key={item.label}
              accessibilityRole="menuitem"
              onPress={() => {
                close();
                item.onPress();
              }}
              style={({ pressed }) => [ui.row, styles.row, pressed && ui.pressed]}
            >
              <Text style={ui.item}>{item.label}</Text>
              <Ionicons name={item.icon} size={20} color={ink.muted} />
            </Pressable>
          ))}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  menu: { position: 'absolute', paddingVertical: PAD },
  row: { height: ROW, justifyContent: 'space-between' },
});
