import React, {memo, useEffect, useRef, useState} from 'react';
import {CRYSTAL} from '../../design/crystal';
import {reduceMotion} from '../../design/motionPrefs';
import { ActivityIndicator, Animated, Easing, Image, StyleProp, StyleSheet, TextInputInstance, TextStyle, View, ViewStyle } from 'react-native';
import { SoftPressable as Pressable } from '../../design/SoftPressable';
import {Text, TextInput} from '../../design/systemFont';
import {meshFor, useTheme} from '../theme';
import {initialsOf} from '../logic/contactForm';
import {Icon, IconName} from './Icon';
import {Tap} from './Tap';
import {Glass, Glow, Grad, Mesh} from './glass';

export {Glass, Blur, Aurora, Grad, Poster, Glow, Mesh} from './glass';
export {Sheet, ActionSheet, Confirm, Dialog, ContextMenu} from './overlay';
export type {SheetAction} from './overlay';

export const hairline = StyleSheet.hairlineWidth;

/** Round photo, or the person's initials on their own mesh colours. Missed callers get a red ring. */
export const Avatar = memo(function Avatar({name, uri, size = 44, ring}: {name: string | null; uri?: string | null; size?: number; ring?: string}) {
  const initials = initialsOf(name ?? '');
  const inner = (
    <View style={{width: size, height: size, borderRadius: size / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center'}}>
      {uri ? (
        <Image source={{uri}} fadeDuration={0} style={{width: size, height: size}} resizeMode="cover" />
      ) : (
        <>
          <Mesh colors={meshFor(initials ? name : null)} w={size} h={size} lite />
          {initials ? (
            <Text style={{color: '#fff', fontSize: size * (initials.length > 1 ? 0.36 : 0.42), fontWeight: '700', letterSpacing: 0.3}}>{initials}</Text>
          ) : (
            <Icon name="person" size={size * 0.56} color="rgba(255,255,255,0.92)" />
          )}
        </>
      )}
    </View>
  );
  if (!ring) return inner;
  // Around the picture, without room of its own: names in a list stand in one line.
  return <View style={{borderRadius: size, borderWidth: 2, borderColor: ring, padding: 2, margin: -4}}>{inner}</View>;
});

type ButtonKind = 'filled' | 'tinted' | 'gray' | 'plain' | 'green' | 'red' | 'glass' | 'destructive';

/** iOS-style capsule button. */
export function Button({
  label, onPress, kind = 'filled', size = 'medium', icon, disabled, loading, style, accessibilityLabel,
}: {
  label: string; onPress: () => void; kind?: ButtonKind; size?: 'small' | 'medium' | 'large'; icon?: IconName;
  disabled?: boolean; loading?: boolean; style?: StyleProp<ViewStyle>; accessibilityLabel?: string;
}) {
  const t = useTheme();
  const h = size === 'small' ? 42 : size === 'large' ? 56 : 48;
  const fs = size === 'small' ? 14.5 : size === 'large' ? 17 : 16;
  const fg =
    kind === 'filled' || kind === 'green' || kind === 'red' ? '#fff'
      : kind === 'destructive' ? t.red
        : kind === 'glass' ? t.text
          : t.primary;
  const bg =
    kind === 'filled' ? t.primary
      : kind === 'tinted' ? t.tint
        : kind === 'gray' ? t.fill
          : kind === 'destructive' ? 'rgba(255,59,48,0.12)'
            : 'transparent';
  const body = (
    <>
      {kind === 'green' ? <Grad from="#4BE07A" to={t.greenDeep} /> : null}
      {kind === 'red' ? <Grad from="#FF5A50" to={t.redDeep} /> : null}
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} size={fs + 3} color={fg} /> : null}
      {loading ? null : <Text style={{color: fg, fontSize: fs, fontWeight: '600', marginLeft: icon ? 7 : 0}} numberOfLines={1}>{label}</Text>}
    </>
  );
  const shape: ViewStyle = {
    height: h, borderRadius: h / 2, paddingHorizontal: kind === 'plain' ? 8 : h * 0.45, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: bg,
  };
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{disabled: !!disabled}}
      disabled={disabled || loading}
      onPress={onPress}
      scaleTo={0.96}
      style={[{opacity: disabled ? 0.4 : 1}, style]}>
      {kind === 'glass' ? <Glass radius={h / 2} style={shape}>{body}</Glass> : <View style={shape}>{body}</View>}
    </Tap>
  );
}

/** Filter chip: glass when off, solid when on (iOS 26 style). */
export function Chip({label, selected, onPress, icon, count}: {label: string; selected?: boolean; onPress: () => void; icon?: IconName; count?: number}) {
  const t = useTheme();
  const on = !!selected;
  const fg = on ? t.primary : t.text;
  const inner = (
    <>
      {icon ? <Icon name={icon} size={15} color={fg} /> : null}
      <Text style={{color: fg, fontSize: 15, fontWeight: '600', marginLeft: icon ? 7 : 0}}>{label}</Text>
      {count ? (
        <View style={{marginLeft: 6, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, backgroundColor: t.red, alignItems: 'center', justifyContent: 'center'}}>
          <Text style={{color: '#fff', fontSize: 12, fontWeight: '700'}}>{count > 99 ? '99+' : count}</Text>
        </View>
      ) : null}
    </>
  );
  const box: ViewStyle = {height: 46, borderRadius: 23, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center'};
  return (
    <Tap accessibilityRole="button" accessibilityState={{selected: on}} accessibilityLabel={label} onPress={onPress} scaleTo={0.94} style={{marginRight: 8}}>
      {on ? <View style={[box, {backgroundColor: t.tint}]}>{inner}</View> : <Glass radius={23} style={box}>{inner}</Glass>}
    </Tap>
  );
}

/** iOS segmented control with a sliding thumb. */
export function Segmented({options, selected, onSelect, style}: {options: string[]; selected: number; onSelect: (i: number) => void; style?: StyleProp<ViewStyle>}) {
  const t = useTheme();
  const [w, setW] = useState(0);
  const x = useRef(new Animated.Value(selected)).current;
  useEffect(() => {
    Animated.spring(x, {toValue: selected, useNativeDriver: true, speed: 22, bounciness: 4}).start();
  }, [selected, x]);
  const cell = w > 0 ? (w - 4) / options.length : 0;
  return (
    <View
      onLayout={e => setW(e.nativeEvent.layout.width)}
      style={[{height: 46, borderRadius: 23, backgroundColor: t.fill, flexDirection: 'row', padding: 2}, style]}>
      {w > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute', top: 2, left: 2, width: cell, height: 42, borderRadius: 21,
            backgroundColor: t.dark ? '#5A5A64' : '#fff', elevation: 2, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 4,
            transform: [{translateX: x.interpolate({inputRange: [0, Math.max(1, options.length - 1)], outputRange: [0, cell * Math.max(1, options.length - 1)]})}],
          }}
        />
      ) : null}
      {options.map((o, i) => (
        <Pressable key={o} accessibilityRole="tab" accessibilityState={{selected: i === selected}} onPress={() => onSelect(i)} style={{flex: 1, alignItems: 'center', justifyContent: 'center'}}>
          <Text style={{color: t.text, fontSize: 13.5, fontWeight: i === selected ? '700' : '500'}} numberOfLines={1}>{o}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** iOS switch (green when on). */
export function Switch({value, onValueChange, disabled, label}: {value: boolean; onValueChange: (v: boolean) => void; disabled?: boolean; label?: string}) {
  const t = useTheme();
  const a = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion()) return a.setValue(value ? 1 : 0);
    Animated.spring(a, {toValue: value ? 1 : 0, useNativeDriver: true, speed: 20, bounciness: 5}).start();
  }, [value, a]);
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{checked: value, disabled: !!disabled}}
      disabled={disabled}
      hitSlop={8}
      onPress={() => onValueChange(!value)}
      style={{opacity: disabled ? 0.4 : 1}}>
      <View style={{width: 52, height: 32, borderRadius: 16, padding: 2, backgroundColor: t.fillStrong}}>
        {/* The green comes in over the grey: a colour cannot move by itself on the phone's side, how much is seen of it can. */}
        <Animated.View style={{position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: 16, backgroundColor: t.green, opacity: a.interpolate({inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp'})}} />
        <Animated.View
          style={{
            width: 28, height: 28, borderRadius: 14, backgroundColor: '#fff', elevation: 3, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 4,
            transform: [{translateX: a.interpolate({inputRange: [0, 1], outputRange: [0, 20]})}],
          }}
        />
      </View>
    </Pressable>
  );
}

/** A list row on the aurora. Pressed rows get a soft grey highlight instead of a ripple. */
export function Row({
  left, title, subtitle, right, onPress, onLongPress, titleColor, titleStyle, style, label,
}: {
  left?: React.ReactNode; title: React.ReactNode; subtitle?: React.ReactNode; right?: React.ReactNode;
  onPress?: () => void; onLongPress?: () => void; titleColor?: string; titleStyle?: StyleProp<TextStyle>; style?: StyleProp<ViewStyle>;
  /** Read aloud in place of its words, where a sign or a colour says something too. */
  label?: string;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityLabel={label}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={380}
      disabled={!onPress && !onLongPress}
      style={({pressed}) => [{flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, minHeight: 62, backgroundColor: pressed ? t.fill : 'transparent'}, style]}>
      {left ? <View style={{marginRight: 13}}>{left}</View> : null}
      <View style={{flex: 1}}>
        {typeof title === 'string' ? (
          // One size for every row: asked to fit, Android wrote a long name far smaller than the others.
          <Text numberOfLines={1} style={[{color: titleColor ?? t.text, fontSize: 16.5, fontWeight: '600', letterSpacing: -0.2}, titleStyle]}>{title}</Text>
        ) : (
          title
        )}
        {typeof subtitle === 'string' ? <Text numberOfLines={1} style={{color: t.sub, fontSize: 13.5, marginTop: 2}}>{subtitle}</Text> : subtitle}
      </View>
      {right}
    </Pressable>
  );
}

export function Empty({icon = 'sparkle', title, text, action}: {icon?: IconName; title: string; text?: string; action?: React.ReactNode}) {
  const t = useTheme();
  return (
    <View style={{paddingVertical: 48, paddingHorizontal: 32, alignItems: 'center'}}>
      <Glass radius={36} style={{width: 72, height: 72, alignItems: 'center', justifyContent: 'center'}}>
        <Icon name={icon} size={32} color={t.primary} />
      </Glass>
      <Text style={{color: t.text, fontSize: 19, fontWeight: '700', marginTop: 16, textAlign: 'center'}}>{title}</Text>
      {text ? <Text style={{color: t.sub, fontSize: 14.5, marginTop: 6, textAlign: 'center', lineHeight: 20}}>{text}</Text> : null}
      {action ? <View style={{marginTop: 18}}>{action}</View> : null}
    </View>
  );
}

/** Inset grouped list: a glass card with hairlines between its rows. */
export function Group({children, header, footer, style, inset = 16}: {children: React.ReactNode; header?: string; footer?: string; style?: StyleProp<ViewStyle>; inset?: number}) {
  const t = useTheme();
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={[{marginHorizontal: 16, marginBottom: 8, marginTop: header ? 0 : 14}, style]}>
      {header ? <Text style={{color: t.sub, fontSize: 13, fontWeight: '700', letterSpacing: 0.6, marginLeft: 6, marginTop: 14, marginBottom: 7}}>{header.toUpperCase()}</Text> : null}
      <Glass radius={30}>
        {rows.map((r, i) => (
          <View key={i}>
            {i > 0 ? <View style={{height: hairline, backgroundColor: t.line, marginLeft: inset}} /> : null}
            {r}
          </View>
        ))}
      </Glass>
      {footer ? <Text style={{color: t.sub, fontSize: 13, marginHorizontal: 8, marginTop: 7, lineHeight: 18}}>{footer}</Text> : null}
    </View>
  );
}

/** Coloured rounded icon tile used in settings rows. */
function IconTile({icon, color, size = 30}: {icon: IconName; color: string; size?: number}) {
  return (
    <View style={{width: size, height: size, borderRadius: size * 0.28, overflow: 'hidden', alignItems: 'center', justifyContent: 'center'}}>
      <View style={[StyleSheet.absoluteFill, {backgroundColor: color}]} />
      <Grad from="rgba(255,255,255,0.3)" to="rgba(255,255,255,0)" />
      <Icon name={icon} size={size * 0.6} color="#fff" />
    </View>
  );
}

/** A row inside a Group. */
export function Cell({
  icon, color, title, subtitle, value, onPress, onLongPress, right, chevron, destructive, center, titleColor, left, numberOfLines = 1,
}: {
  icon?: IconName; color?: string; title: string; subtitle?: string; value?: string; onPress?: () => void; onLongPress?: () => void;
  right?: React.ReactNode; chevron?: boolean; destructive?: boolean; center?: boolean; titleColor?: string; left?: React.ReactNode; numberOfLines?: number;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={!onPress && !onLongPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={title}
      style={({pressed}) => ({flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingHorizontal: 18, paddingVertical: 11, backgroundColor: pressed ? t.fill : 'transparent'})}>
      {left ?? (icon ? <View style={{marginRight: 13}}><IconTile icon={icon} color={color ?? t.primary} /></View> : null)}
      <View style={{flex: 1, alignItems: center ? 'center' : 'flex-start'}}>
        <Text numberOfLines={numberOfLines} style={{color: destructive ? t.red : titleColor ?? t.text, fontSize: 16.5, fontWeight: center ? '600' : '400'}}>{title}</Text>
        {subtitle ? <Text numberOfLines={2} style={{color: t.sub, fontSize: 14, marginTop: 2}}>{subtitle}</Text> : null}
      </View>
      {value ? <Text numberOfLines={1} style={{color: t.sub, fontSize: 15.5, marginLeft: 8, maxWidth: '45%'}}>{value}</Text> : null}
      {right}
      {chevron ? <Icon name="chevron" size={17} color={t.faint} strokeWidth={2.4} /> : null}
    </Pressable>
  );
}

/** Icon button; `glass` gives it the round glass background used in headers. */
export function IconBtn({
  icon, label, onPress, color, size = 23, glass, box = 48, disabled,
}: {
  icon: IconName; label: string; onPress: () => void; color?: string; size?: number; glass?: boolean; box?: number; disabled?: boolean;
}) {
  const t = useTheme();
  const inner = <Icon name={icon} size={size} color={color ?? t.text} />;
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled} hitSlop={6} scaleTo={0.9} style={{opacity: disabled ? 0.35 : 1}}>
      {glass ? (
        <Glass radius={box / 2} style={{width: box, height: box, alignItems: 'center', justifyContent: 'center'}}>{inner}</Glass>
      ) : (
        <View style={{width: box, height: box, alignItems: 'center', justifyContent: 'center'}}>{inner}</View>
      )}
    </Tap>
  );
}

type Tone = 'glass' | 'green' | 'red' | 'white' | 'dark' | 'blue' | 'soft' | 'crystal';

/** Round button with a caption underneath (contact actions, call controls). */
export function RoundBtn({
  icon, label, onPress, size = 56, tone = 'glass', active, activeTone = 'white', disabled, caption = true, captionColor, iconColor, glow, onLongPress,
}: {
  icon: IconName; label: string; onPress: () => void; size?: number; tone?: Tone; active?: boolean; activeTone?: Tone; disabled?: boolean;
  caption?: boolean; captionColor?: string; iconColor?: string; glow?: boolean; onLongPress?: () => void;
}) {
  const t = useTheme();
  const solid = active ? activeTone : tone;
  const fg = iconColor ?? (solid === 'white' ? '#0B0B12' : solid === 'glass' || solid === 'soft' ? t.text : '#fff');
  const shape: ViewStyle = {width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden'};
  const glowColor = solid === 'green' ? t.green : solid === 'red' ? t.red : null;
  return (
    <View style={{alignItems: 'center', opacity: disabled ? 0.38 : 1}}>
      <Tap accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected: !!active, disabled: !!disabled}} disabled={disabled} onPress={onPress} onLongPress={onLongPress} scaleTo={0.9}>
        {glow && glowColor ? <Glow color={glowColor} size={size} /> : null}
        {solid === 'glass' ? (
          <Glass radius={size / 2} style={shape}><Icon name={icon} size={size * 0.42} color={fg} /></Glass>
        ) : solid === 'crystal' ? (
          <View style={[shape, CRYSTAL]}><Icon name={icon} size={size * 0.42} color={iconColor ?? '#fff'} /></View>
        ) : (
          <View style={[shape, {backgroundColor: solid === 'white' ? '#fff' : solid === 'dark' ? 'rgba(0,0,0,0.35)' : solid === 'blue' ? t.primary : solid === 'soft' ? (t.dark ? 'rgba(255,255,255,0.14)' : 'rgba(20,20,26,0.07)') : 'transparent'}]}>
            {solid === 'green' ? <Grad from="#4BE07A" to={t.greenDeep} /> : null}
            {solid === 'red' ? <Grad from="#FF5A50" to={t.redDeep} /> : null}
            <Icon name={icon} size={size * 0.42} color={fg} />
          </View>
        )}
      </Tap>
      {caption ? <Text numberOfLines={1} style={{color: captionColor ?? t.text, fontSize: 13, fontWeight: '500', marginTop: 6, maxWidth: size + 28, textAlign: 'center'}}>{label}</Text> : null}
    </View>
  );
}

/** Glass search field with a clear button. */
export function SearchField({value, onChange, placeholder, inputRef, style}: {value: string; onChange: (v: string) => void; placeholder: string; inputRef?: React.Ref<TextInputInstance>; style?: StyleProp<ViewStyle>}) {
  const t = useTheme();
  return (
    <Glass radius={26} style={[{flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginVertical: 6, paddingLeft: 17, height: 52}, style]}>
      <Icon name="search" size={19} color={t.sub} />
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={t.sub}
        accessibilityLabel={placeholder}
        returnKeyType="search"
        style={{flex: 1, color: t.text, fontSize: 16.5, paddingHorizontal: 9, paddingVertical: 0}}
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} onPress={() => onChange('')} style={{paddingHorizontal: 12}}>
          <View style={{width: 18, height: 18, borderRadius: 9, backgroundColor: t.faint, alignItems: 'center', justifyContent: 'center'}}>
            <Icon name="close" size={11} color={t.dark ? '#000' : '#fff'} strokeWidth={3} />
          </View>
        </Pressable>
      ) : null}
    </Glass>
  );
}

/** iOS large title with optional buttons on the right. */
export function LargeTitle({title, right, sub}: {title: string; right?: React.ReactNode; sub?: string}) {
  const t = useTheme();
  return (
    <View style={{flexDirection: 'row', alignItems: 'flex-end', paddingLeft: 20, paddingRight: 12, paddingTop: 8, paddingBottom: 4}}>
      <View style={{flex: 1}}>
        <Text style={{color: t.text, fontSize: 34, fontWeight: '800', letterSpacing: -1}} numberOfLines={1} accessibilityRole="header">{title}</Text>
        {sub ? <Text style={{color: t.sub, fontSize: 13.5, marginTop: -2}}>{sub}</Text> : null}
      </View>
      <View style={{flexDirection: 'row', alignItems: 'center', marginBottom: 2}}>{right}</View>
    </View>
  );
}

/** Animated "pulse": a value that loops 0 → 1, for ripples and shimmer. With "Remove animations" it stands still at `rest`. */
export function useLoop(duration: number, running = true, rest = 0) {
  const v = useRef(new Animated.Value(rest)).current;
  useEffect(() => {
    if (!running) return;
    if (reduceMotion()) return v.setValue(rest);
    v.setValue(0);
    const loop = Animated.loop(Animated.timing(v, {toValue: 1, duration, easing: Easing.out(Easing.quad), useNativeDriver: true}));
    loop.start();
    return () => {
      loop.stop();
      v.setValue(rest);
    };
  }, [duration, running, rest, v]);
  return v;
}
