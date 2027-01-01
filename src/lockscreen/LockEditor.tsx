import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Modal, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { runBackLayer } from '../backStack';
import { ChoiceSheet } from '../components/help/choice';
import { reduceMotion } from '../design/motionPrefs';
import { RESTS_PART, soft } from '../design/soft';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';
import { clearKeptFiles, whereNow } from '../photoWallpaper';
import { noted } from '../support/errorLog';
import { tap } from './clockParts';
import { loadLock, loadScreens, saveLock, saveScreens, type LockConfig, type WidgetPlace } from './config';
import { EditorPanel, type Part } from './EditorSheets';
import { WallpaperInk } from './ink';
import { wallpaperOf } from './LockWallpaper';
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

/** Where the small picture of the screen that is changed lies, in the window. */
export type Small = { x: number; y: number; width: number };
export type FindSmall = (then: (at: Small | null) => void) => void;

/** The editor grows out of the small picture of its screen, and goes back into it: nothing is to be seen through it. */
function useGrowing(from: Small | null, find: FindSmall | undefined) {
  const { width, height } = useWindowDimensions();
  const [at] = useState(() => new Animated.Value(reduceMotion() ? 1 : 0));
  const [small, setSmall] = useState(from);
  // Its corners are round only on the way.
  const [there, setThere] = useState(reduceMotion);
  const begun = useRef(there);
  const come = useCallback(() => {
    if (begun.current) return;
    begun.current = true;
    Animated.spring(at, { ...soft(11), ...RESTS_PART, toValue: 1 }).start(({ finished }) => finished && setThere(true));
  }, [at]);
  // The window tells when it is there; should it not, it comes all the same.
  useEffect(() => {
    const timer = setTimeout(come, 300);
    return () => clearTimeout(timer);
  }, [come]);
  const leaving = useRef(false);
  const leave = (done: () => void) => {
    if (leaving.current) return;
    leaving.current = true;
    if (reduceMotion()) return done();
    const go = (to: Small | null) => {
      if (to) setSmall(to);
      setThere(false);
      Animated.spring(at, { ...soft(13), ...RESTS_PART, toValue: 0 }).start(done);
    };
    if (find) find(go);
    else go(null);
  };
  const w = small?.width ?? width * 0.42;
  const s = w / width;
  const x = small?.x ?? (width - w) / 2;
  const y = small?.y ?? height * 0.18;
  const way = (a: number, b: number) => at.interpolate({ inputRange: [0, 1], outputRange: [a, b] });
  const page = {
    // The two pictures differ in small things (room for the buttons): one becomes the other while they lie on each other.
    opacity: at.interpolate({ inputRange: [0, 0.05, 1], outputRange: [0, 1, 1] }),
    transform: [{ translateX: way(x + w / 2 - width / 2, 0) }, { translateY: way(y + (height * s) / 2 - height / 2, 0) }, { scale: way(s, 1) }],
  };
  return { come, leave, there, page, shade: way(0, 0.4), tools: at.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 0, 1] }) };
}

/**
 * The lock screen changed on the lock screen itself: a tap on a part of it, or on its name at the foot, opens one small
 * panel. Everything shows and is saved at once; Cancel puts it all back as it was.
 */
export function LockEditor({ from = null, find, onClose }: { from?: Small | null; find?: FindSmall; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState<{ part: Part; side?: 'left' | 'right' } | null>(null);
  const [lock, setLock] = useState(loadLock);
  const { come, leave, there, page, shade, tools } = useGrowing(from, find);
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
    setLock(loadLock());
    leave(onClose);
  };

  return (
    // Back closes the panel first (it is the newest back layer), then the editor, keeping what was changed.
    <Modal
      visible
      transparent
      animationType="none"
      onShow={come}
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {
        if (open) runBackLayer();
        else leave(onClose);
      }}
    >
      <Animated.View style={[StyleSheet.absoluteFill, styles.shade, { opacity: shade }]} />
      <Animated.View style={[styles.fill, there ? styles.arrived : styles.onTheWay, page]}>
        <LockScreen config={lock} preview edit={edit} />
        {!open && (
          <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { opacity: tools }]}>
            <View style={[styles.top, { top: insets.top + 8 }]} pointerEvents="box-none">
              <Pressable accessibilityRole="button" onPress={cancel} hitSlop={8} style={styles.cancel}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => leave(onClose)} hitSlop={8} style={styles.done}>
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
          </Animated.View>
        )}
        {open && (
          <WallpaperInk {...wallpaperOf(lock)} reads>
            <EditorPanel key={open.part} {...open} lock={lock} set={set} reread={reread} onClose={() => setOpen(null)} />
          </WallpaperInk>
        )}
        <ChoiceSheet />
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000000' },
  onTheWay: { borderRadius: 44, overflow: 'hidden' },
  arrived: { borderRadius: 0 },
  shade: { backgroundColor: '#000000' },
  top: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  cancel: { minHeight: 42, justifyContent: 'center', borderRadius: 21, paddingHorizontal: 20, backgroundColor: 'rgba(20,20,24,0.62)' },
  cancelText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  done: { minHeight: 42, justifyContent: 'center', borderRadius: 21, paddingHorizontal: 22, backgroundColor: '#FFFFFF' },
  doneText: { color: '#000000', fontSize: 15, fontWeight: '700' },
  bar: { position: 'absolute', left: 16, right: 16, height: 64, borderRadius: 32, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(24,24,28,0.72)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  item: { flex: 1, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', gap: 3 },
  itemText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '600' },
});
