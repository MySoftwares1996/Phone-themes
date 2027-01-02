import React, {memo, useCallback, useEffect, useRef, useState} from 'react';
import {ActivityIndicator, Animated, Easing, Image, StyleProp, StyleSheet, TextInputInstance, TextStyle, View, ViewStyle} from 'react-native';
import {Fading} from '../../design/Fading';
import {reduceMotion} from '../../design/motionPrefs';
import {RESTS_PART, soft} from '../../design/soft';
import {SoftPressable as Pressable} from '../../design/SoftPressable';
import {Text, TextInput} from '../../design/systemFont';
import {meshFor, useTheme} from '../theme';
import {initialsOf} from '../logic/contactForm';
import {Icon, IconName} from './Icon';
import {Tap} from './Tap';
import {Glass, Grad, Mesh} from './glass';

export {Glass, Floating, Page, Blur, Aurora, Grad, Poster, Mesh} from './glass';
export {Sheet, ActionSheet, Confirm, Dialog, ContextMenu, DropMenu} from './overlay';
export type {SheetAction} from './overlay';

export const hairline = StyleSheet.hairlineWidth;

/** A contact's picture in full. Lists know only a small one (96 px): soft on a whole page. */
const fullPicture = (contactId: number) => `content://com.android.contacts/contacts/${contactId}/display_photo`;

/** The small picture at once, and the large one over it as soon as it is read. A contact without a large one keeps the small one. */
export const Picture = memo(function Picture({uri, contactId, style, blurRadius}: {uri: string; contactId?: number | null; style?: StyleProp<ViewStyle>; blurRadius?: number}) {
  const small = !contactId || contactId < 0 || !!blurRadius;
  return (
    <View style={[{overflow: 'hidden'}, style]}>
      <Image source={{uri}} fadeDuration={0} blurRadius={blurRadius} style={StyleSheet.absoluteFill} resizeMode="cover" />
      {small ? null : <Image source={{uri: fullPicture(contactId)}} fadeDuration={0} style={StyleSheet.absoluteFill} resizeMode="cover" />}
    </View>
  );
});

/** Round photo, or the person's initials on their own colours. `contactId`: for a large one, whose picture is read in full. */
export const Avatar = memo(function Avatar({name, uri, size = 44, contactId}: {name: string | null; uri?: string | null; size?: number; contactId?: number | null}) {
  const initials = initialsOf(name ?? '');
  return (
    <View style={{width: size, height: size, borderRadius: size / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center'}}>
      {uri ? (
        <Picture uri={uri} contactId={contactId} style={StyleSheet.absoluteFill} />
      ) : (
        <>
          <Mesh colors={meshFor(initials ? name : null)} w={size} h={size} lite />
          {initials ? (
            <Text style={{color: '#fff', fontSize: size * (initials.length > 1 ? 0.39 : 0.45), fontWeight: '600'}}>{initials}</Text>
          ) : (
            <Icon name="person" size={size * 0.6} color="rgba(255,255,255,0.95)" />
          )}
        </>
      )}
    </View>
  );
});

type ButtonKind = 'filled' | 'tinted' | 'gray' | 'plain' | 'green' | 'red' | 'glass' | 'destructive';

/** A button as a capsule. */
export function Button({
  label, onPress, kind = 'filled', size = 'medium', icon, disabled, loading, style, accessibilityLabel,
}: {
  label: string; onPress: () => void; kind?: ButtonKind; size?: 'small' | 'medium' | 'large'; icon?: IconName;
  disabled?: boolean; loading?: boolean; style?: StyleProp<ViewStyle>; accessibilityLabel?: string;
}) {
  const t = useTheme();
  const h = size === 'small' ? 38 : size === 'large' ? 54 : 48;
  const fs = size === 'small' ? 15 : 17;
  const full = kind === 'filled' || kind === 'green' || kind === 'red';
  const fg = kind === 'filled' ? t.onPrimary : full ? '#fff' : kind === 'destructive' ? t.red : kind === 'glass' || kind === 'gray' ? t.text : t.primary;
  const bg = kind === 'filled' ? t.primary : kind === 'green' ? t.green : kind === 'red' ? t.red : kind === 'tinted' ? t.tint : kind === 'gray' || kind === 'destructive' ? t.fill : 'transparent';
  const body = (
    <>
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} size={fs + 2} color={fg} strokeWidth={2.2} /> : null}
      {loading ? null : <Text style={{color: fg, fontSize: fs, fontWeight: '600', marginLeft: icon ? 7 : 0}} numberOfLines={1}>{label}</Text>}
    </>
  );
  const shape: ViewStyle = {
    height: h, borderRadius: h / 2, paddingHorizontal: kind === 'plain' ? 8 : h * 0.42, flexDirection: 'row',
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
      {kind === 'glass' ? <Glass blur radius={h / 2} style={shape}>{body}</Glass> : <View style={shape}>{body}</View>}
    </Tap>
  );
}

/** A choice among several, as a capsule: grey, and blue once chosen. */
export function Chip({label, selected, onPress, icon, count}: {label: string; selected?: boolean; onPress: () => void; icon?: IconName; count?: number}) {
  const t = useTheme();
  const on = !!selected;
  const fg = on ? t.onPrimary : t.text;
  return (
    <Tap accessibilityRole="button" accessibilityState={{selected: on}} accessibilityLabel={label} onPress={onPress} scaleTo={0.94} style={{marginRight: 8}}>
      <View style={{height: 38, borderRadius: 19, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', backgroundColor: on ? t.primary : t.fill}}>
        {icon ? <Icon name={icon} size={15} color={fg} /> : null}
        <Text style={{color: fg, fontSize: 15, fontWeight: '500', marginLeft: icon ? 7 : 0}}>{label}</Text>
        {count ? <View style={{marginLeft: 7}}><Badge count={count} /></View> : null}
      </View>
    </Tap>
  );
}

/** A small number in a red (or blue) drop. */
export function Badge({count, color}: {count: number; color?: string}) {
  const t = useTheme();
  return (
    <View style={{minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, backgroundColor: color ?? t.red, alignItems: 'center', justifyContent: 'center'}}>
      <Text style={{color: '#fff', fontSize: 12, lineHeight: 16, fontWeight: '600'}}>{count > 99 ? '99+' : count}</Text>
    </View>
  );
}

/** Two or more choices side by side, with a thumb that slides to the chosen one. */
export function Segmented({options, selected, onSelect, style}: {options: string[]; selected: number; onSelect: (i: number) => void; style?: StyleProp<ViewStyle>}) {
  const t = useTheme();
  const [w, setW] = useState(0);
  const [x] = useState(() => new Animated.Value(selected));
  useEffect(() => {
    if (reduceMotion()) return x.setValue(selected);
    Animated.spring(x, {...soft(16), ...RESTS_PART, toValue: selected}).start();
  }, [selected, x]);
  const cell = w > 0 ? (w - 6) / options.length : 0;
  const last = Math.max(1, options.length - 1);
  return (
    <View onLayout={e => setW(e.nativeEvent.layout.width)} style={[{height: 40, borderRadius: 20, backgroundColor: t.fill, flexDirection: 'row', padding: 3}, style]}>
      {w > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute', top: 3, left: 3, width: cell, height: 34, borderRadius: 17, backgroundColor: t.dark ? '#636368' : '#fff', boxShadow: '0px 2px 8px rgba(0,0,0,0.12)',
            transform: [{translateX: x.interpolate({inputRange: [0, last], outputRange: [0, cell * last]})}],
          }}
        />
      ) : null}
      {options.map((o, i) => (
        <Pressable key={o} accessibilityRole="tab" accessibilityState={{selected: i === selected}} onPress={() => onSelect(i)} style={{flex: 1, alignItems: 'center', justifyContent: 'center'}}>
          <Text style={{color: t.text, fontSize: 14, fontWeight: i === selected ? '600' : '500'}} numberOfLines={1}>{o}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const TRACK = 62;
const KNOB = 38;

/** On or off: a wide drop that slides in its track, green when on. */
export function Switch({value, onValueChange, disabled, label}: {value: boolean; onValueChange: (v: boolean) => void; disabled?: boolean; label?: string}) {
  const t = useTheme();
  const [a] = useState(() => new Animated.Value(value ? 1 : 0));
  useEffect(() => {
    if (reduceMotion()) return a.setValue(value ? 1 : 0);
    Animated.spring(a, {...soft(17), ...RESTS_PART, toValue: value ? 1 : 0}).start();
  }, [value, a]);
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{checked: value, disabled: !!disabled}}
      disabled={disabled}
      hitSlop={10}
      onPress={() => onValueChange(!value)}
      style={{opacity: disabled ? 0.4 : 1}}>
      <View style={{width: TRACK, height: 28, borderRadius: 14, padding: 2, backgroundColor: t.fillStrong, overflow: 'hidden'}}>
        {/* The green comes in over the grey: a colour cannot move by itself on the phone's side, how much is seen of it can. */}
        <Animated.View style={{position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: 14, backgroundColor: t.green, opacity: a.interpolate({inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp'})}} />
        <Animated.View
          style={{
            width: KNOB, height: 24, borderRadius: 12, backgroundColor: '#fff', boxShadow: '0px 1px 4px rgba(0,0,0,0.16)',
            transform: [{translateX: a.interpolate({inputRange: [0, 1], outputRange: [0, TRACK - KNOB - 4]})}],
          }}
        />
      </View>
    </Pressable>
  );
}

/** A list row on the page itself. */
export function Row({
  left, title, subtitle, right, onPress, onLongPress, titleColor, titleStyle, style, label, role,
}: {
  left?: React.ReactNode; title: React.ReactNode; subtitle?: React.ReactNode; right?: React.ReactNode;
  onPress?: () => void; onLongPress?: () => void; titleColor?: string; titleStyle?: StyleProp<TextStyle>; style?: StyleProp<ViewStyle>;
  /** Read aloud in place of its words, where a sign or a colour says something too. */
  label?: string;
  role?: 'button' | 'checkbox';
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole={role}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={380}
      disabled={!onPress && !onLongPress}
      style={({pressed}) => [{flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 9, minHeight: 62}, style, pressed && {backgroundColor: t.fill}]}>
      {left ? <View style={{marginRight: 12}}>{left}</View> : null}
      <View style={{flex: 1}}>
        {typeof title === 'string' ? (
          // One size for every row: asked to fit, Android wrote a long name far smaller than the others.
          <Text numberOfLines={1} style={[{color: titleColor ?? t.text, fontSize: 17, fontWeight: '600', letterSpacing: -0.2}, titleStyle]}>{title}</Text>
        ) : (
          title
        )}
        {typeof subtitle === 'string' ? <Text numberOfLines={1} style={{color: t.sub, fontSize: 15, marginTop: 1}}>{subtitle}</Text> : subtitle}
      </View>
      {right}
    </Pressable>
  );
}

export function Empty({icon = 'sparkle', title, text, action}: {icon?: IconName; title: string; text?: string; action?: React.ReactNode}) {
  const t = useTheme();
  return (
    <View style={{paddingVertical: 56, paddingHorizontal: 36, alignItems: 'center'}}>
      <Icon name={icon} size={54} color={t.faint} strokeWidth={1.6} />
      <Text style={{color: t.text, fontSize: 22, fontWeight: '700', marginTop: 14, textAlign: 'center'}}>{title}</Text>
      {text ? <Text style={{color: t.sub, fontSize: 15.5, marginTop: 5, textAlign: 'center', lineHeight: 21}}>{text}</Text> : null}
      {action ? <View style={{marginTop: 20}}>{action}</View> : null}
    </View>
  );
}

/** A heading over part of a page. */
export function Heading({title, right, style}: {title: string; right?: React.ReactNode; style?: StyleProp<ViewStyle>}) {
  const t = useTheme();
  return (
    <View style={[{flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 4}, style]}>
      <Text style={{flex: 1, color: t.text, fontSize: 21, fontWeight: '700', letterSpacing: -0.3}} numberOfLines={1} accessibilityRole="header">{title}</Text>
      {right}
    </View>
  );
}

/** Rows that belong together on one card, with hairlines between them. */
export function Group({children, header, footer, style, inset = 20, white}: {children: React.ReactNode; header?: string; footer?: string; style?: StyleProp<ViewStyle>; inset?: number; /** On a white page the card is grey. */ white?: boolean}) {
  const t = useTheme();
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={[{marginHorizontal: 16, marginBottom: 8, marginTop: header ? 0 : 14}, style]}>
      {header ? <Text style={{color: t.sub, fontSize: 15.5, fontWeight: '600', marginLeft: 20, marginTop: 16, marginBottom: 7}}>{header}</Text> : null}
      <View style={{borderRadius: 26, overflow: 'hidden', backgroundColor: white && !t.dark ? t.round : t.card}}>
        {rows.map((r, i) => (
          <View key={i}>
            {i > 0 ? <View style={{height: hairline, backgroundColor: t.line, marginLeft: inset, marginRight: 20}} /> : null}
            {r}
          </View>
        ))}
      </View>
      {footer ? <Text style={{color: t.sub, fontSize: 13.5, marginHorizontal: 20, marginTop: 8, lineHeight: 18}}>{footer}</Text> : null}
    </View>
  );
}

/** Coloured tile with a sign, before a row of the settings. */
function IconTile({icon, color, size = 30}: {icon: IconName; color: string; size?: number}) {
  return (
    <View style={{width: size, height: size, borderRadius: size * 0.27, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: color}}>
      <Grad from="rgba(255,255,255,0.26)" to="rgba(255,255,255,0)" />
      <Icon name={icon} size={size * 0.62} color="#fff" />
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
      style={({pressed}) => ({flexDirection: 'row', alignItems: 'center', minHeight: 54, paddingLeft: 20, paddingRight: 18, paddingVertical: 10, backgroundColor: pressed ? t.fill : 'transparent'})}>
      {left ?? (icon ? <View style={{marginRight: 14}}><IconTile icon={icon} color={color ?? t.primary} /></View> : null)}
      <View style={{flex: 1, alignItems: center ? 'center' : 'flex-start'}}>
        <Text numberOfLines={numberOfLines} style={{color: destructive ? t.red : titleColor ?? t.text, fontSize: 17, fontWeight: center ? '500' : '400'}}>{title}</Text>
        {subtitle ? <Text numberOfLines={4} style={{color: t.sub, fontSize: 14, marginTop: 1, lineHeight: 18}}>{subtitle}</Text> : null}
      </View>
      {value ? <Text numberOfLines={1} style={{color: t.sub, fontSize: 16.5, marginLeft: 8, maxWidth: '45%'}}>{value}</Text> : null}
      {right ? <View style={{marginLeft: 12}}>{right}</View> : null}
      {chevron ? <View style={{marginLeft: 6, marginRight: -3}}><Icon name="chevron" size={16} color={t.faint} strokeWidth={2.8} /></View> : null}
    </Pressable>
  );
}

/** A sign to press; `glass` sets it on a round glass of its own, as at the top of a page, `filled` on a blue one. */
export function IconBtn({
  icon, label, onPress, color, size = 22, glass, filled, box = glass || filled ? 44 : 48, disabled,
}: {
  icon: IconName; label: string; onPress: () => void; color?: string; size?: number; glass?: boolean; filled?: boolean; box?: number; disabled?: boolean;
}) {
  const t = useTheme();
  const inner = <Icon name={icon} size={size} color={color ?? (filled ? t.onPrimary : t.text)} strokeWidth={glass || filled ? 2.2 : 2} />;
  const shape: ViewStyle = {width: box, height: box, borderRadius: box / 2, alignItems: 'center', justifyContent: 'center'};
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled} hitSlop={6} scaleTo={0.9} style={{opacity: disabled ? 0.35 : 1}}>
      {glass ? <Glass blur radius={box / 2} style={shape}>{inner}</Glass> : <View style={[shape, filled && {backgroundColor: t.primary}]}>{inner}</View>}
    </Tap>
  );
}

/** Several signs on one glass, or a word: what stands left and right at the top of a page. */
export function GlassTools({children, style}: {children: React.ReactNode; style?: StyleProp<ViewStyle>}) {
  return <Glass blur radius={22} style={[{height: 44, flexDirection: 'row', alignItems: 'center', overflow: 'visible', paddingHorizontal: 3}, style]}>{children}</Glass>;
}

/** A word on a glass of its own: "Edit". */
export function GlassWord({label, read, onPress, color, strong}: {label: string; /** Read aloud in its place. */ read?: string; onPress: () => void; color?: string; strong?: boolean}) {
  const t = useTheme();
  return (
    <Tap accessibilityRole="button" accessibilityLabel={read ?? label} onPress={onPress} scaleTo={0.94}>
      <Glass blur radius={22} style={{height: 44, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center'}}>
        <Text style={{color: color ?? t.text, fontSize: 17, fontWeight: strong ? '600' : '500'}}>{label}</Text>
      </Glass>
    </Tap>
  );
}

/** How tall the row of buttons at the top of a page is. */
export const TOP_BAR = 56;

/** What a page's own title may have scrolled under: then the small one in the middle comes. Give it the page's scroll way. */
export function useUnder(at: number) {
  const [under, setUnder] = useState(false);
  const was = useRef(false);
  const see = useCallback(
    (y: number) => {
      const now = y > at;
      if (now === was.current) return;
      was.current = now;
      setUnder(now);
    },
    [at],
  );
  return [under, see] as const;
}

/**
 * The buttons at the top of a page, over what scrolls below them: that fades out under them. `room`: what the status bar and a
 * running call take above. `shown`: whether the small title in the middle is there.
 */
export function TopBar({left, right, title, sub, shown = true, room, color}: {left?: React.ReactNode; right?: React.ReactNode; title?: string; sub?: string; shown?: boolean; room: number; color?: string}) {
  const t = useTheme();
  return (
    <View pointerEvents="box-none" style={{position: 'absolute', left: 0, right: 0, top: 0}}>
      {color ? (
        <View pointerEvents="none" style={{position: 'absolute', left: 0, right: 0, top: 0, height: room + TOP_BAR + 14}}>
          <Grad from={color} mid={`${color}E6`} to={`${color}00`} />
        </View>
      ) : null}
      <View pointerEvents="box-none" style={{height: room + TOP_BAR, paddingTop: room, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
        {title ? (
          <Fading shown={shown} style={{position: 'absolute', left: 88, right: 88, top: room, height: TOP_BAR, alignItems: 'center', justifyContent: 'center'}}>
            <Text numberOfLines={1} style={{color: t.text, fontSize: 17, fontWeight: '600'}} accessibilityRole="header">{title}</Text>
            {sub ? <Text numberOfLines={1} style={{color: t.sub, fontSize: 12.5, marginTop: -1}}>{sub}</Text> : null}
          </Fading>
        ) : null}
        <View pointerEvents="box-none">{left}</View>
        <View pointerEvents="box-none" style={{flexDirection: 'row', gap: 10}}>{right}</View>
      </View>
    </View>
  );
}

type Tone = 'glass' | 'green' | 'red' | 'white' | 'dark' | 'blue' | 'soft';

/** Round button with a caption underneath (contact actions, call controls). */
export function RoundBtn({
  icon, label, onPress, size = 56, tone = 'glass', active, activeTone = 'white', disabled, caption = true, captionColor, iconColor, captionSize = 13, onLongPress, signSize = 0.42, read, under,
}: {
  icon: IconName; label: string; onPress: () => void; size?: number; tone?: Tone; active?: boolean; activeTone?: Tone; disabled?: boolean;
  caption?: boolean; captionColor?: string; captionSize?: number; iconColor?: string; onLongPress?: () => void; signSize?: number;
  /** Read aloud in place of its caption; and what stands under it in place of it. */
  read?: string; under?: React.ReactNode;
}) {
  const t = useTheme();
  const solid = active ? activeTone : tone;
  const fg = iconColor ?? (solid === 'white' ? '#0B0B12' : solid === 'glass' || solid === 'soft' ? t.text : '#fff');
  const shape: ViewStyle = {width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden'};
  const bg = {glass: '', white: '#fff', dark: 'rgba(0,0,0,0.35)', blue: t.primary, green: t.green, red: t.red, soft: t.round}[solid];
  return (
    <View style={{alignItems: 'center', opacity: disabled ? 0.38 : 1}}>
      <Tap accessibilityRole="button" accessibilityLabel={read ?? label} accessibilityState={{selected: !!active, disabled: !!disabled}} disabled={disabled} onPress={onPress} onLongPress={onLongPress} scaleTo={0.9}>
        {solid === 'glass' ? (
          <Glass blur radius={size / 2} style={shape}><Icon name={icon} size={size * signSize} color={fg} /></Glass>
        ) : (
          <View style={[shape, {backgroundColor: bg}]}><Icon name={icon} size={size * signSize} color={fg} /></View>
        )}
      </Tap>
      {caption ? <Text numberOfLines={1} style={{color: captionColor ?? t.text, fontSize: captionSize, fontWeight: '400', marginTop: 7, maxWidth: size + 30, textAlign: 'center'}}>{under ?? label}</Text> : null}
    </View>
  );
}

/** The field to search in, with a button that empties it. */
export function SearchField({value, onChange, placeholder, inputRef, style, autoFocus}: {value: string; onChange: (v: string) => void; placeholder: string; inputRef?: React.Ref<TextInputInstance>; style?: StyleProp<ViewStyle>; autoFocus?: boolean}) {
  const t = useTheme();
  return (
    <View style={[{flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginVertical: 6, paddingLeft: 14, height: 44, borderRadius: 22, backgroundColor: t.fill}, style]}>
      <Icon name="search" size={19} color={t.sub} strokeWidth={2.2} />
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={t.sub}
        accessibilityLabel={placeholder}
        returnKeyType="search"
        autoFocus={autoFocus}
        style={{flex: 1, color: t.text, fontSize: 17, paddingHorizontal: 8, paddingVertical: 0}}
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} onPress={() => onChange('')} style={{paddingHorizontal: 13}}>
          <View style={{width: 18, height: 18, borderRadius: 9, backgroundColor: t.sub, alignItems: 'center', justifyContent: 'center'}}>
            <Icon name="close" size={11} color={t.dark ? '#000' : '#fff'} strokeWidth={3.2} />
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}

/** The name of a page, large, at its top. */
export function LargeTitle({title, right, sub}: {title: string; right?: React.ReactNode; sub?: string}) {
  const t = useTheme();
  return (
    <View style={{flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 20, paddingTop: 2, paddingBottom: 6}}>
      <View style={{flex: 1}}>
        <Text style={{color: t.text, fontSize: 34, fontWeight: '700', letterSpacing: -0.6}} numberOfLines={1} accessibilityRole="header">{title}</Text>
        {sub ? <Text style={{color: t.sub, fontSize: 15, marginTop: -2}}>{sub}</Text> : null}
      </View>
      {right}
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
