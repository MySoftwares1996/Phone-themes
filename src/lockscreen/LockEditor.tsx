import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, useCallback, useEffect, useState } from 'react';
import { Modal, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { runBackLayer } from '../backStack';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';
import { clearKeptFiles, whereNow } from '../photoWallpaper';
import { noted } from '../support/errorLog';
import { tap } from './clockParts';
import { loadLock, loadScreens, saveLock, saveScreens, type LockConfig, type WidgetPlace } from './config';
import { EditorPanel, type Part } from './EditorSheets';
import { LockScreen, type LockEdit } from './LockScreen';

type Picture = { lock: LockConfig; scale: number };
/** Read again from the phone's memory a screen is another object, but the same picture. */
const same = (a: Picture, b: Picture) => a.scale === b.scale && JSON.stringify(a.lock) === JSON.stringify(b.lock);

/** A small live picture of a saved screen. */
export const Mini = memo(function Mini({ lock, scale }: Picture) {
  const { width, height } = useWindowDimensions();
  return (
    <View pointerEvents="none" style={{ width: width * scale, height: height * scale, borderRadius: 44 * scale, overflow: 'hidden', backgroundColor: '#000000' }}>
      <View style={{ width, height, transformOrigin: 'top left', transform: [{ scale }] }}>
        <LockScreen config={lock} preview />
      </View>
    </View>
  );
}, same);

const BAR: { part: Part; name: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { part: 'clock', name: 'Clock', icon: 'time' },
  { part: 'wall', name: 'Wallpaper', icon: 'image' },
  { part: 'widgets', name: 'Widgets', icon: 'apps' },
  { part: 'buttons', name: 'Buttons', icon: 'flashlight' },
];

/**
 * The lock screen changed on the lock screen itself: a tap on a part of it, or on its name at the foot, opens one small
 * panel. Everything shows and is saved at once; Cancel puts it all back as it was.
 */
export function LockEditor({ onClose }: { onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState<{ part: Part; side?: 'left' | 'right' } | null>(null);
  const [lock, setLock] = useState(loadLock);
  // Every saved screen, since a photo chosen here goes to all of them.
  const [before] = useState(loadScreens);
  useEffect(() => {
    clearKeptFiles().catch(noted('LockEditor'));
  }, []);
  // Applied to the newest settings, not the ones drawn: a chosen photo arrives after the chooser closes.
  const set = useCallback((patch: Partial<LockConfig>) => {
    const next = { ...loadLock(), ...patch };
    saveLock(next);
    setLock(next);
  }, []);
  const reread = useCallback(() => setLock(loadLock()), []);
  const show = (part: Part, side?: 'left' | 'right') => {
    tap();
    setOpen({ part, side });
  };
  const edit: LockEdit = {
    onDate: () => show('date'),
    onClock: () => show('clock'),
    onResize: (clockSize) => set({ clockSize }),
    onAddWidgets: () => show('widgets'),
    onRemoveWidget: (id) => {
      tap();
      set({ widgets: loadLock().widgets.filter((w) => w !== id) });
    },
    onMoveWidgets: useCallback(
      (widgetsAt: WidgetPlace) => {
        tap();
        set({ widgetsAt });
      },
      [set],
    ),
    onRemoveButton: (side) => {
      tap();
      set({ [side]: 'none' });
    },
    onAddButton: (side) => show('buttons', side),
  };
  const cancel = () => {
    saveScreens(
      before.screens.map((s) => ({ ...s, photo: whereNow(s.photo), cutout: whereNow(s.cutout) })),
      before.at,
    );
    onClose();
  };

  return (
    // Back closes the panel first (it is the newest back layer), then the editor, keeping what was changed.
    <Modal
      visible
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {
        if (open) runBackLayer();
        else onClose();
      }}
    >
      <View style={styles.fill}>
        <LockScreen config={lock} preview edit={edit} />
        {!open && (
          <>
            <View style={[styles.top, { top: insets.top + 8 }]} pointerEvents="box-none">
              <Pressable accessibilityRole="button" onPress={cancel} hitSlop={8} style={styles.cancel}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={onClose} hitSlop={8} style={styles.done}>
                <Text style={styles.doneText}>Done</Text>
              </Pressable>
            </View>
            <View style={[styles.bar, { bottom: Math.max(insets.bottom, 12) + 86 }]}>
              {BAR.map(({ part, name, icon }) => (
                <Pressable key={part} accessibilityRole="button" accessibilityLabel={name} onPress={() => show(part)} style={styles.item}>
                  <Ionicons name={icon} size={22} color="#FFFFFF" />
                  <Text numberOfLines={1} style={styles.itemText}>
                    {name}
                  </Text>
                </Pressable>
              ))}
            </View>
          </>
        )}
        {open && <EditorPanel key={open.part} {...open} lock={lock} set={set} reread={reread} onClose={() => setOpen(null)} />}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000000' },
  top: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  cancel: { minHeight: 42, justifyContent: 'center', borderRadius: 21, paddingHorizontal: 20, backgroundColor: 'rgba(20,20,24,0.62)' },
  cancelText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  done: { minHeight: 42, justifyContent: 'center', borderRadius: 21, paddingHorizontal: 22, backgroundColor: '#FFFFFF' },
  doneText: { color: '#000000', fontSize: 15, fontWeight: '700' },
  bar: { position: 'absolute', left: 16, right: 16, height: 64, borderRadius: 32, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(24,24,28,0.72)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  item: { flex: 1, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', gap: 3 },
  itemText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '600' },
});
