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

import { Glass } from './Glass';
import { openLockEditor } from '../lockscreen/LockEditor';
import { openRecentApps } from './RecentApps';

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

const MENU_WIDTH = 230;
const ROW = 50;

type IconName = ComponentProps<typeof Ionicons>['name'];

export function HomeMenu({ onOpenSettings }: { onOpenSettings: () => void }) {
  const request = useMenuRequest();
  const { width, height } = useWindowDimensions();
  if (!request) return null;

  const items: { icon: IconName; label: string; onPress: () => void }[] = [
    ...(request.onEditWidgets
      ? [{ icon: 'apps' as IconName, label: 'Edit widgets', onPress: request.onEditWidgets }]
      : []),
    { icon: 'time-outline', label: 'Recent apps', onPress: openRecentApps },
    { icon: 'lock-closed-outline', label: 'Customize lock screen', onPress: openLockEditor },
    { icon: 'settings-outline', label: 'Home screen settings', onPress: onOpenSettings },
  ];
  const menuHeight = items.length * ROW;
  const left = Math.min(Math.max(request.x - MENU_WIDTH / 2, 12), width - MENU_WIDTH - 12);
  // Above the finger when there's room, otherwise below it.
  const top =
    request.y - menuHeight - 24 > 40 ? request.y - menuHeight - 24 : Math.min(request.y + 24, height - menuHeight - 40);

  const close = () => set(null);
  return (
    <Modal transparent visible animationType="fade" onRequestClose={close} statusBarTranslucent>
      <Pressable style={[StyleSheet.absoluteFill, styles.dim]} onPress={close} accessibilityLabel="Close menu" />
      <View style={[styles.menu, { left, top, width: MENU_WIDTH }]}>
        <Glass radius={22} intensity={1.2} style={styles.glass}>
          {items.map((item, i) => (
            <Pressable
              key={item.label}
              accessibilityRole="menuitem"
              onPress={() => {
                close();
                item.onPress();
              }}
              style={({ pressed }) => [styles.row, i > 0 && styles.divider, pressed && styles.pressed]}
            >
              <Text style={styles.label}>{item.label}</Text>
              <Ionicons name={item.icon} size={20} color="#FFFFFF" />
            </Pressable>
          ))}
        </Glass>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  menu: { position: 'absolute' },
  glass: { backgroundColor: 'rgba(28,32,46,0.96)', overflow: 'hidden' },
  dim: { backgroundColor: 'rgba(0,0,0,0.25)' },
  row: {
    height: ROW,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.18)' },
  pressed: { backgroundColor: 'rgba(255,255,255,0.12)' },
  label: { color: '#FFFFFF', fontSize: 16, fontWeight: '500' },
});
