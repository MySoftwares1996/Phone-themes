import React, {useEffect, useMemo, useRef, useState} from 'react';
import { Animated, Easing, Modal, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { dragging } from '../../design/dragging';
import { SOFT_SCROLL } from '../../design/softScroll';
import { SoftPressable as Pressable } from '../../design/SoftPressable';
import {Text} from '../../design/systemFont';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme} from '../theme';
import {Icon, IconName} from './Icon';
import {Blur, Glass} from './glass';
import {glide} from '../../design/glide';
import {lasting} from '../../design/motionPrefs';
import {motion} from '../../design/tokens';

/**
 * Overlays open in their own window. The blur behind them reads the app's screen, so the panel itself
 * is never blurred into its own background. Each keeps itself mounted until its closing motion ends,
 * then runs `afterClose` (so an action can open the next overlay without two being on screen).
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

function Backdrop({a, onPress, amount = 26}: {a: Animated.Value; onPress?: () => void; amount?: number}) {
  const t = useTheme();
  return (
    <Animated.View style={[StyleSheet.absoluteFill, {opacity: a.interpolate({inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp'})}]}>
      <Blur tint={t.scrim} amount={amount} />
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

/** Bottom sheet over the blurred app. Drag the handle down (or tap outside) to close. */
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
          else Animated.spring(drag, {toValue: 0, useNativeDriver: true, bounciness: 4}).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(drag, {toValue: 0, useNativeDriver: true}).start();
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
          position: 'absolute', left: 8, right: 8, bottom: 8 + bottom, maxHeight: height * 0.9,
          transform: [{translateY: Animated.add(a.interpolate({inputRange: [0, 1], outputRange: [height * 0.7, 0]}), drag)}],
        }}>
        <Glass radius={32} style={{backgroundColor: t.sheet, maxHeight: height * 0.9}}>
            <View {...pan.panHandlers} style={{paddingTop: 8, paddingBottom: title ? 4 : 6}}>
              <View style={{alignSelf: 'center', width: 38, height: 5, borderRadius: 3, backgroundColor: t.fillStrong}} />
              {title ? (
                <View style={{flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 10}}>
                  <Text style={{flex: 1, color: t.text, fontSize: 20, fontWeight: '700'}} accessibilityRole="header">{title}</Text>
                  {right}
                </View>
              ) : null}
            </View>
          {scroll ? (
            <ScrollView {...SOFT_SCROLL} keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingHorizontal: 16, paddingBottom: 18}}>{children}</ScrollView>
          ) : (
            children
          )}
        </Glass>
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
  /** Draw a thicker gap above this action (groups in context menus). */
  divider?: boolean;
  checked?: boolean;
}

/** iOS action sheet: a list of choices and a separate Cancel button. */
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
  const pick = (act: SheetAction) => {
    after.current = act.onPress;
    onClose();
  };
  return (
    <Window visible onClose={onClose}>
      <Backdrop a={a} onPress={onClose} />
      <Animated.View
        style={{position: 'absolute', left: 10, right: 10, bottom: 10 + bottom, transform: [{translateY: a.interpolate({inputRange: [0, 1], outputRange: [420, 0]})}]}}>
        <Glass radius={26} style={{backgroundColor: t.sheet, maxHeight: height * 0.7}}>
          <ScrollView {...SOFT_SCROLL} bounces={false}>
            {title || message ? (
              <View style={{paddingHorizontal: 20, paddingVertical: 14, alignItems: 'center'}}>
                {title ? <Text style={{color: t.sub, fontSize: 13.5, fontWeight: '700', textAlign: 'center'}}>{title}</Text> : null}
                {message ? <Text style={{color: t.sub, fontSize: 13, marginTop: title ? 4 : 0, textAlign: 'center'}}>{message}</Text> : null}
              </View>
            ) : null}
            {actions.map((act, i) => (
              <View key={act.label + i}>
                {i > 0 || title || message ? <View style={{height: StyleSheet.hairlineWidth, backgroundColor: t.line}} /> : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{disabled: !!act.disabled, checked: act.checked}}
                  disabled={act.disabled}
                  onPress={() => pick(act)}
                  style={({pressed}) => ({minHeight: 57, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.fill : 'transparent', opacity: act.disabled ? 0.4 : 1})}>
                  {act.icon ? <Icon name={act.icon} size={20} color={act.destructive ? t.red : t.primary} /> : null}
                  <Text style={{color: act.destructive ? t.red : t.primary, fontSize: 18, marginLeft: act.icon ? 10 : 0}} numberOfLines={1}>{act.label}</Text>
                  {act.checked ? <View style={{position: 'absolute', right: 18}}><Icon name="check" size={20} color={t.primary} strokeWidth={2.6} /></View> : null}
                </Pressable>
              </View>
            ))}
          </ScrollView>
        </Glass>
        <Pressable accessibilityRole="button" onPress={onClose} style={{marginTop: 8}}>
          {({pressed}) => (
            <Glass radius={26} style={{backgroundColor: pressed ? t.fillStrong : t.sheet, minHeight: 57, alignItems: 'center', justifyContent: 'center'}}>
              <Text style={{color: t.primary, fontSize: 18, fontWeight: '700'}}>{cancel}</Text>
            </Glass>
          )}
        </Pressable>
      </Animated.View>
    </Window>
  );
}

/** iOS alert: title, message, optional content, and one or two buttons side by side. */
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
  const btn = (label: string, onPress: () => void, opts: {bold?: boolean; red?: boolean; disabled?: boolean}) => (
    <Pressable
      accessibilityRole="button"
      disabled={opts.disabled}
      onPress={onPress}
      style={({pressed}) => ({flex: 1, height: 50, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.fill : 'transparent', opacity: opts.disabled ? 0.4 : 1})}>
      <Text style={{color: opts.red ? t.red : t.primary, fontSize: 17, fontWeight: opts.bold ? '700' : '400'}}>{label}</Text>
    </Pressable>
  );
  return (
    <Window visible onClose={onCancel}>
      <Backdrop a={a} onPress={onCancel} />
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, {alignItems: 'center', justifyContent: 'center'}]}>
        <Animated.View
          style={{
            width: Math.min(320, width - 56),
            opacity: a.interpolate({inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp'}),
            transform: [{scale: a.interpolate({inputRange: [0, 1], outputRange: [1.12, 1]})}],
          }}>
          <Glass radius={26} style={{backgroundColor: t.sheet}}>
            <View style={{paddingHorizontal: 18, paddingTop: 20, paddingBottom: 16}}>
              <Text style={{color: t.text, fontSize: 17.5, fontWeight: '700', textAlign: 'center'}} accessibilityRole="header">{title}</Text>
              {message ? <Text style={{color: t.text, fontSize: 14, marginTop: 6, textAlign: 'center', lineHeight: 19, opacity: 0.85}}>{message}</Text> : null}
              {children ? <View style={{marginTop: 12}}>{children}</View> : null}
            </View>
            <View style={{height: StyleSheet.hairlineWidth, backgroundColor: t.line}} />
            <View style={{flexDirection: 'row'}}>
              {btn(cancel, onCancel, {bold: !confirm})}
              {confirm ? <View style={{width: StyleSheet.hairlineWidth, backgroundColor: t.line}} /> : null}
              {confirm
                ? btn(confirm, () => {
                    after.current = onConfirm ?? null;
                    onCancel();
                  }, {bold: true, red: destructive, disabled: confirmDisabled})
                : null}
            </View>
          </Glass>
        </Animated.View>
      </View>
    </Window>
  );
}

/** Older call sites: the same alert under its previous name. */
export const Dialog = Confirm;

/** Long-press menu: the item lifts out over the blurred screen with an iOS menu under it. */
export function ContextMenu({visible, onClose, preview, actions}: {visible: boolean; onClose: () => void; preview: React.ReactNode; actions: SheetAction[]}) {
  const t = useTheme();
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
      <Backdrop a={a} onPress={onClose} amount={30} />
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, {justifyContent: 'center', paddingHorizontal: 18}]}>
        <Animated.View style={{opacity: fade, transform: [{scale: a.interpolate({inputRange: [0, 1], outputRange: [0.9, 1]})}]}}>
          <Glass radius={24} style={{backgroundColor: t.sheet}}>{preview}</Glass>
        </Animated.View>
        <Animated.View
          style={{
            marginTop: 12, width: Math.min(270, width - 36), alignSelf: 'flex-start', opacity: fade,
            transform: [{scale: a.interpolate({inputRange: [0, 1], outputRange: [0.6, 1]})}, {translateY: a.interpolate({inputRange: [0, 1], outputRange: [-30, 0]})}],
          }}>
          <Glass radius={22} style={{backgroundColor: t.sheet}}>
            {actions.map((act, i) => (
              <View key={act.label + i}>
                {i > 0 ? <View style={{height: act.divider ? 7 : StyleSheet.hairlineWidth, backgroundColor: act.divider ? t.fill : t.line}} /> : null}
                <Pressable
                  accessibilityRole="button"
                  disabled={act.disabled}
                  onPress={() => pick(act)}
                  style={({pressed}) => ({height: 48, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', backgroundColor: pressed ? t.fill : 'transparent', opacity: act.disabled ? 0.4 : 1})}>
                  <Text style={{flex: 1, color: act.destructive ? t.red : t.text, fontSize: 16.5}} numberOfLines={1}>{act.label}</Text>
                  {act.icon ? <Icon name={act.icon} size={19} color={act.destructive ? t.red : t.text} /> : null}
                </Pressable>
              </View>
            ))}
          </Glass>
        </Animated.View>
      </View>
    </Window>
  );
}
