import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Animated, Easing, Modal, ScrollView, StyleProp, StyleSheet, View, ViewStyle, useWindowDimensions} from 'react-native';
import { dragging } from '../../design/dragging';
import { SOFT_SCROLL } from '../../design/softScroll';
import { SoftPressable as Pressable } from '../../design/SoftPressable';
import {Text} from '../../design/systemFont';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme} from '../theme';
import {Icon, IconName} from './Icon';
import {Blur, Glass} from './glass';
import {Tap} from './Tap';
import {glide} from '../../design/glide';
import {lasting} from '../../design/motionPrefs';
import {RESTS, soft} from '../../design/soft';
import {motion} from '../../design/tokens';

/**
 * Overlays open in their own window. Each keeps itself mounted until its closing motion ends, then runs `afterClose` (so an
 * action can open the next overlay without two being on screen).
 */
function useOverlay(visible: boolean) {
  const [mounted, setMounted] = useState(visible);
  const a = useRef(new Animated.Value(0)).current;
  const after = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.timing(a, {toValue: 1, duration: lasting(motion.enter), easing: glide, useNativeDriver: true}).start();
    } else {
      Animated.timing(a, {toValue: 0, duration: lasting(170), easing: Easing.in(Easing.quad), useNativeDriver: true}).start(({finished}) => {
        if (!finished) return; // opened again before it had closed
        setMounted(false);
        const run = after.current;
        after.current = null;
        run?.();
      });
    }
  }, [visible, a]);
  return {mounted, a, after};
}

function Backdrop({a, onPress, clear}: {a: Animated.Value; onPress?: () => void; /** The page stays as it is: under a small menu. */ clear?: boolean}) {
  const t = useTheme();
  return (
    <Animated.View style={[StyleSheet.absoluteFill, {opacity: a.interpolate({inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp'})}]}>
      <Blur tint={clear ? 'rgba(0,0,0,0.05)' : t.scrim} />
      <Pressable style={StyleSheet.absoluteFill} onPress={onPress} accessibilityRole="button" accessibilityLabel="Close" />
    </Animated.View>
  );
}

function Window({visible, onClose, children}: {visible: boolean; onClose: () => void; children: React.ReactNode}) {
  return (
    <Modal visible={visible} transparent statusBarTranslucent animationType="none" onRequestClose={onClose} hardwareAccelerated>
      <View style={{flex: 1}}>{children}</View>
    </Modal>
  );
}

/** What a panel floats on. */
const PANEL_SHADOW = '0px 12px 48px rgba(0,0,0,0.22)';

function Panel({radius, style, children}: {radius: number; style?: StyleProp<ViewStyle>; children: React.ReactNode}) {
  const t = useTheme();
  return (
    <View style={{borderRadius: radius, boxShadow: PANEL_SHADOW}}>
      <View style={[{borderRadius: radius, overflow: 'hidden', backgroundColor: t.sheet}, style]}>{children}</View>
      {/* A fine light edge, by night the only thing that parts it from a black page. */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, {borderRadius: radius, boxShadow: `inset 0px 0px 0px 0.7px ${t.dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.8)'}`}]} />
    </View>
  );
}

/** Panel from below. Drag its top down (or tap outside) to close. */
export function Sheet({
  visible, onClose, children, scroll = true, title, right,
}: {
  visible: boolean; onClose: () => void; children: React.ReactNode; scroll?: boolean; title?: string; right?: React.ReactNode;
}) {
  const t = useTheme();
  const {height} = useWindowDimensions();
  const {mounted, a} = useOverlay(visible);
  const drag = useRef(new Animated.Value(0)).current;
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (visible) drag.setValue(0);
  }, [visible, drag]);
  const {bottom} = useSafeAreaInsets();
  const pan = useMemo(
    () =>
      dragging({
        onMoveShouldSetPanResponder: (_e, g) => g.dy > 6 && g.dy > Math.abs(g.dx),
        onPanResponderMove: (_e, g) => drag.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_e, g) => {
          if (g.dy > 110 || g.vy > 0.9) close.current();
          else Animated.spring(drag, {...soft(14), ...RESTS, toValue: 0}).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(drag, {...soft(14), ...RESTS, toValue: 0}).start();
        },
        onPanResponderTerminationRequest: () => false,
      }),
    [drag],
  );
  if (!mounted) return null;
  return (
    <Window visible onClose={onClose}>
      <Backdrop a={a} onPress={onClose} />
      <Animated.View
        style={{
          position: 'absolute', left: 6, right: 6, bottom: 6 + bottom, maxHeight: height * 0.9,
          transform: [{translateY: Animated.add(a.interpolate({inputRange: [0, 1], outputRange: [height * 0.7, 0]}), drag)}],
        }}>
        <Panel radius={38} style={{maxHeight: height * 0.9}}>
          <View {...pan.panHandlers} style={{paddingTop: 7, paddingBottom: title ? 6 : 8}}>
            <View style={{alignSelf: 'center', width: 38, height: 5, borderRadius: 3, backgroundColor: t.faint, opacity: 0.7}} />
            {title ? (
              <View style={{flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 7}}>
                <Tap accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} scaleTo={0.9}>
                  <Glass blur radius={22} style={{width: 44, height: 44, alignItems: 'center', justifyContent: 'center'}}><Icon name="close" size={19} color={t.text} strokeWidth={2.2} /></Glass>
                </Tap>
                <Text style={{flex: 1, color: t.text, fontSize: 17, fontWeight: '600', textAlign: 'center'}} numberOfLines={1} accessibilityRole="header">{title}</Text>
                <View style={{minWidth: 44, alignItems: 'flex-end'}}>{right}</View>
              </View>
            ) : null}
          </View>
          {scroll ? (
            <ScrollView {...SOFT_SCROLL} keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingHorizontal: 16, paddingBottom: 18}}>{children}</ScrollView>
          ) : (
            children
          )}
        </Panel>
      </Animated.View>
    </Window>
  );
}

export interface SheetAction {
  label: string;
  onPress: () => void;
  icon?: IconName;
  destructive?: boolean;
  disabled?: boolean;
  /** Draw a gap above this action (groups in menus). */
  divider?: boolean;
  checked?: boolean;
}

/** A list of choices from below, and a button that takes it away. */
export function ActionSheet({
  visible, onClose, title, message, actions, cancel = 'Cancel',
}: {
  visible: boolean; onClose: () => void; title?: string; message?: string; actions: SheetAction[]; cancel?: string;
}) {
  const t = useTheme();
  const {height} = useWindowDimensions();
  const {mounted, a, after} = useOverlay(visible);
  // Callers usually clear their state on close: keep showing what was there while it animates away.
  const shown = useRef({title, message, actions});
  if (visible) shown.current = {title, message, actions};
  const {bottom} = useSafeAreaInsets();
  if (!mounted) return null;
  ({title, message, actions} = shown.current);
  const picks = actions.some(act => act.checked !== undefined);
  const pick = (act: SheetAction) => {
    after.current = act.onPress;
    onClose();
  };
  return (
    <Window visible onClose={onClose}>
      <Backdrop a={a} onPress={onClose} />
      <Animated.View style={{position: 'absolute', left: 10, right: 10, bottom: 10 + bottom, transform: [{translateY: a.interpolate({inputRange: [0, 1], outputRange: [height * 0.6, 0]})}]}}>
        <Panel radius={34} style={{maxHeight: height * 0.68}}>
          <ScrollView {...SOFT_SCROLL} bounces={false} contentContainerStyle={{padding: 14}}>
            {title || message ? (
              <View style={{paddingHorizontal: 10, paddingTop: 6, paddingBottom: 14}}>
                {title ? <Text style={{color: t.text, fontSize: 17, fontWeight: '600'}}>{title}</Text> : null}
                {message ? <Text style={{color: t.sub, fontSize: 15, marginTop: title ? 2 : 0, lineHeight: 20}}>{message}</Text> : null}
              </View>
            ) : null}
            <View style={{gap: picks ? 0 : 8}}>
              {actions.map((act, i) => (
                <Pressable
                  key={act.label + i}
                  accessibilityRole="button"
                  accessibilityState={{disabled: !!act.disabled, checked: act.checked}}
                  disabled={act.disabled}
                  onPress={() => pick(act)}
                  style={({pressed}) => ({
                    minHeight: 50, borderRadius: 25, paddingHorizontal: picks ? 10 : 20, flexDirection: 'row', alignItems: 'center', justifyContent: picks ? 'flex-start' : 'center',
                    backgroundColor: pressed ? t.fillStrong : picks ? 'transparent' : t.fill, opacity: act.disabled ? 0.4 : 1,
                  })}>
                  {picks ? <View style={{width: 28}}>{act.checked ? <Icon name="check" size={19} color={t.primary} strokeWidth={2.8} /> : null}</View> : null}
                  {act.icon ? <Icon name={act.icon} size={20} color={act.destructive ? t.red : t.text} /> : null}
                  <Text style={{color: act.destructive ? t.red : t.text, fontSize: 17, fontWeight: picks ? '400' : '500', marginLeft: act.icon ? 10 : 0, flexShrink: 1}} numberOfLines={1}>{act.label}</Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>
          <View style={{paddingHorizontal: 14, paddingBottom: 14}}>
            <Pressable accessibilityRole="button" onPress={onClose} style={({pressed}) => ({minHeight: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.fillStrong : t.sheetCard})}>
              <Text style={{color: t.primary, fontSize: 17, fontWeight: '600'}}>{cancel}</Text>
            </Pressable>
          </View>
        </Panel>
      </Animated.View>
    </Window>
  );
}

/** A question: title, message, optional content, and one or two buttons side by side. */
export function Confirm({
  visible, title, message, children, confirm, onConfirm, cancel = 'Cancel', onCancel, destructive, confirmDisabled,
}: {
  visible: boolean; title: string; message?: string; children?: React.ReactNode; confirm?: string; onConfirm?: () => void;
  cancel?: string; onCancel: () => void; destructive?: boolean; confirmDisabled?: boolean;
}) {
  const t = useTheme();
  const {width} = useWindowDimensions();
  const {mounted, a, after} = useOverlay(visible);
  const shown = useRef({title, message});
  if (visible) shown.current = {title, message};
  if (!mounted) return null;
  ({title, message} = shown.current);
  const btn = (label: string, onPress: () => void, opts: {main?: boolean; red?: boolean; disabled?: boolean}) => (
    <Pressable
      accessibilityRole="button"
      disabled={opts.disabled}
      onPress={onPress}
      style={({pressed}) => ({
        flex: 1, minHeight: 48, borderRadius: 24, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center',
        backgroundColor: opts.main && !opts.red ? t.primary : pressed ? t.fillStrong : t.fill, opacity: opts.disabled ? 0.4 : 1,
      })}>
      <Text numberOfLines={1} adjustsFontSizeToFit style={{color: opts.red ? t.red : opts.main ? t.onPrimary : t.text, fontSize: 17, fontWeight: opts.main ? '600' : '500'}}>{label}</Text>
    </Pressable>
  );
  return (
    <Window visible onClose={onCancel}>
      <Backdrop a={a} onPress={onCancel} />
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, {alignItems: 'center', justifyContent: 'center'}]}>
        <Animated.View
          style={{
            width: Math.min(312, width - 48),
            opacity: a.interpolate({inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp'}),
            transform: [{scale: a.interpolate({inputRange: [0, 1], outputRange: [1.1, 1]})}],
          }}>
          <Panel radius={36}>
            <View style={{paddingHorizontal: 24, paddingTop: 22, paddingBottom: 18}}>
              <Text style={{color: t.text, fontSize: 17.5, fontWeight: '600'}} accessibilityRole="header">{title}</Text>
              {message ? <Text style={{color: t.dark ? t.sub : '#55555B', fontSize: 15.5, marginTop: 6, lineHeight: 21}}>{message}</Text> : null}
              {children ? <View style={{marginTop: 12}}>{children}</View> : null}
            </View>
            <View style={{flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingBottom: 14}}>
              {btn(cancel, onCancel, {main: !confirm})}
              {confirm
                ? btn(confirm, () => {
                    after.current = onConfirm ?? null;
                    onCancel();
                  }, {main: true, red: destructive, disabled: confirmDisabled})
                : null}
            </View>
          </Panel>
        </Animated.View>
      </View>
    </Window>
  );
}

/** Older call sites: the same alert under its previous name. */
export const Dialog = Confirm;

/** The rows of a menu: a sign before each word, a tick before what is chosen. */
function MenuRows({actions, onPick}: {actions: SheetAction[]; onPick: (act: SheetAction) => void}) {
  const t = useTheme();
  const picks = actions.some(act => act.checked !== undefined);
  return (
    <View style={{paddingVertical: 8}}>
      {actions.map((act, i) => (
        <View key={act.label + i}>
          {act.divider && i > 0 ? <View style={{height: StyleSheet.hairlineWidth, backgroundColor: t.line, marginVertical: 7, marginHorizontal: 20}} /> : null}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{disabled: !!act.disabled, checked: act.checked}}
            disabled={act.disabled}
            onPress={() => onPick(act)}
            style={({pressed}) => ({minHeight: 44, marginHorizontal: 8, borderRadius: 22, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', backgroundColor: pressed ? t.fillStrong : 'transparent', opacity: act.disabled ? 0.4 : 1})}>
            {picks ? <View style={{width: 24}}>{act.checked ? <Icon name="check" size={16} color={t.text} strokeWidth={3} /> : null}</View> : null}
            {act.icon ? <View style={{width: 34}}><Icon name={act.icon} size={20} color={act.destructive ? t.red : t.text} /></View> : null}
            <Text style={{flex: 1, color: act.destructive ? t.red : t.text, fontSize: 17}} numberOfLines={1}>{act.label}</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

/** Long-press menu: what was pressed is lifted out over the dimmed page, with its menu under it. */
export function ContextMenu({visible, onClose, preview, actions}: {visible: boolean; onClose: () => void; preview: React.ReactNode; actions: SheetAction[]}) {
  const {width} = useWindowDimensions();
  const {mounted, a, after} = useOverlay(visible);
  const shown = useRef({preview, actions});
  if (visible) shown.current = {preview, actions};
  if (!mounted) return null;
  ({preview, actions} = shown.current);
  const pick = (act: SheetAction) => {
    after.current = act.onPress;
    onClose();
  };
  const fade = a.interpolate({inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp'});
  return (
    <Window visible onClose={onClose}>
      <Backdrop a={a} onPress={onClose} />
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, {justifyContent: 'center', paddingHorizontal: 16}]}>
        <Animated.View style={{opacity: fade, transform: [{scale: a.interpolate({inputRange: [0, 1], outputRange: [0.9, 1]})}]}}>
          <Panel radius={32}>{preview}</Panel>
        </Animated.View>
        <Animated.View style={{marginTop: 10, width: Math.min(280, width - 32), opacity: fade, transformOrigin: 'top left', transform: [{scale: a.interpolate({inputRange: [0, 1], outputRange: [0.4, 1]})}]}}>
          <Panel radius={32}><MenuRows actions={actions} onPick={pick} /></Panel>
        </Animated.View>
      </View>
    </Window>
  );
}

/** The menu of a button: it grows out of it, down from `top` or up from `foot` (so far from the foot of the screen). */
export function DropMenu({visible, onClose, actions, top, foot, side = 'right', wide = 262}: {visible: boolean; onClose: () => void; actions: SheetAction[]; top?: number; foot?: number; side?: 'left' | 'right'; wide?: number}) {
  const {mounted, a, after} = useOverlay(visible);
  const shown = useRef(actions);
  if (visible) shown.current = actions;
  if (!mounted) return null;
  const pick = (act: SheetAction) => {
    after.current = act.onPress;
    onClose();
  };
  return (
    <Window visible onClose={onClose}>
      <Backdrop a={a} clear onPress={onClose} />
      <Animated.View
        style={{
          position: 'absolute', top, bottom: foot, [side]: 12, width: wide, transformOrigin: `${foot === undefined ? 'top' : 'bottom'} ${side}`,
          opacity: a.interpolate({inputRange: [0, 0.4, 1], outputRange: [0, 1, 1], extrapolate: 'clamp'}), transform: [{scale: a.interpolate({inputRange: [0, 1], outputRange: [0.2, 1]})}],
        }}>
        <Panel radius={32}><MenuRows actions={shown.current} onPick={pick} /></Panel>
      </Animated.View>
    </Window>
  );
}
