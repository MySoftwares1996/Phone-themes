import React, {memo, useEffect, useRef, useState} from 'react';
import {Animated, View, ViewStyle, useWindowDimensions} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {LauncherKit} from '../../../modules/launcher-kit';
import {dragging} from '../../design/dragging';
import {Text} from '../../design/systemFont';
import {CallUi, Native} from '../native';
import {getPref} from '../prefs';
import {callSizes} from '../logic/callSizes';
import {elapsedSec, formatElapsed} from '../logic/format';
import {formatNumber, isBlankNumber} from '../logic/dial';
import {initialsOf} from '../logic/contactForm';
import {Icon} from '../components/Icon';
import {Glass, useLoop} from '../components/ui';

// The call screen is a night sky with soft glows: INK for text on it, ON for icons that sit on coloured buttons.
export const ON = '#FFFFFF';
export const INK = '#FFFFFF';
export const DIM = 'rgba(255,255,255,0.68)';
/**
 * The call timer redraws only itself, not the whole call screen. `since` is the connect time in wall-clock ms;
 * each tick is scheduled for the next whole second of the call so the digits change evenly.
 */
export const Elapsed = memo(function Elapsed({since, style}: {since: number; style?: object}) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    let id: ReturnType<typeof setTimeout>;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      id = setTimeout(tick, 1000 - ((((t - since) % 1000) + 1000) % 1000) + 5);
    };
    tick();
    return () => clearTimeout(id);
  }, [since]);
  return <Text style={[{color: INK, fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums']}, style]}>{formatElapsed(elapsedSec(since, now))}</Text>;
});

/** Soft rings that ripple out from the caller's picture while the phone rings. */
export function Pulse({size}: {size: number}) {
  const a = useLoop(2200);
  const b = useLoop(2200);
  const [late, setLate] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setLate(true), 1100);
    return () => clearTimeout(id);
  }, []);
  const ring = (v: Animated.Value) => (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: 'rgba(255,255,255,0.35)',
        opacity: v.interpolate({inputRange: [0, 1], outputRange: [0.7, 0]}),
        transform: [{scale: v.interpolate({inputRange: [0, 1], outputRange: [1, 1.9]})}],
      }}
    />
  );
  return (
    <>
      {ring(a)}
      {late ? ring(b) : null}
    </>
  );
}

/**
 * The place of the caller's picture. It gives way where the page is low, so that the words stay clear of the buttons; what stands in it is
 * drawn for the size it really has. `edge`: free round it, for its rings.
 */
export function PictureRoom({size, edge = 0, name, style, children}: {size: number; edge?: number; name?: string; style?: ViewStyle; children: (size: number) => React.ReactNode}) {
  const [has, setHas] = useState(size);
  return (
    <View
      nativeID={name}
      collapsable={false}
      onLayout={e => setHas(Math.round(e.nativeEvent.layout.height) - 2 * edge)}
      style={[{height: size + 2 * edge, aspectRatio: 1, flexShrink: 1, minHeight: 36 + 2 * edge, alignItems: 'center', justifyContent: 'center'}, style]}>
      {children(has)}
    </View>
  );
}

/** Caller picture, name, and a line under it. With the call keypad open it shows the typed digits instead. */
export function Caller({ui, line, digits, ringing}: {ui: CallUi; line: React.ReactNode; digits?: string; ringing?: boolean}) {
  const priv = isBlankNumber(ui.number);
  const title = ui.isConference ? 'Conference Call' : ui.name ?? (priv ? 'Private Number' : formatNumber(ui.number));
  const compact = digits !== undefined;
  const pic = 112;
  if (ringing && !compact) {
    return (
      <View style={{paddingTop: 30, paddingHorizontal: 26, flexShrink: 1}}>
        <View style={{flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: -6}}>{line}</View>
        <Text style={{color: INK, fontSize: 50, fontWeight: '800', letterSpacing: -1.6, marginTop: 14}} numberOfLines={2} adjustsFontSizeToFit>{title}</Text>
        {ui.name && !priv && !ui.isConference ? <Text style={{color: DIM, fontSize: 16, marginTop: 4}}>{formatNumber(ui.number)}</Text> : null}
        {/* On a low page this room goes first, then some of the picture. */}
        <View style={{height: 64, flexShrink: 100, minHeight: 12}} />
        <PictureRoom size={pic} name={FACE} style={{alignSelf: 'center'}}>
          {size => (
            <>
              <Pulse size={size} />
              <Glass radius={size / 2} style={{width: size, height: size, alignItems: 'center', justifyContent: 'center'}}>
                {ui.isConference || !ui.name ? (
                  <Icon name={ui.isConference ? 'people' : 'person'} size={size * 0.46} color={INK} />
                ) : (
                  <Text style={{color: INK, fontSize: size * 0.39, fontWeight: '700'}}>{initialsOf(ui.name)}</Text>
                )}
              </Glass>
            </>
          )}
        </PictureRoom>
      </View>
    );
  }
  return (
    <View style={{alignItems: 'center', paddingTop: compact ? 20 : 42, paddingHorizontal: 24}}>
      {compact ? null : (
        <View style={{width: pic, height: pic, alignItems: 'center', justifyContent: 'center', marginBottom: 18}}>
          {ringing ? <Pulse size={pic} /> : null}
          <Glass radius={pic / 2} style={{width: pic, height: pic, alignItems: 'center', justifyContent: 'center'}}>
            {ui.isConference || !ui.name ? (
              <Icon name={ui.isConference ? 'people' : 'person'} size={52} color={INK} />
            ) : (
              <Text style={{color: INK, fontSize: 44, fontWeight: '700'}}>{initialsOf(ui.name)}</Text>
            )}
          </Glass>
        </View>
      )}
      {digits ? (
        <Text style={{color: INK, fontSize: 36, fontWeight: '500', textAlign: 'center', letterSpacing: 1}} numberOfLines={1} ellipsizeMode="head" accessibilityLabel={`Typed ${digits}`}>{digits}</Text>
      ) : (
        <Text style={{color: INK, fontSize: 34, fontWeight: '800', letterSpacing: -0.8, textAlign: 'center'}} numberOfLines={2} adjustsFontSizeToFit>{title}</Text>
      )}
      {ui.name && !priv && !digits && !ui.isConference ? <Text style={{color: DIM, fontSize: 16, marginTop: 4}}>{formatNumber(ui.number)}</Text> : null}
      <View style={{marginTop: 10, alignItems: 'center'}}>{line}</View>
      {ui.heldLabel ? <Text style={{color: '#FFD54A', fontSize: 14, fontWeight: '600', marginTop: 8}}>{`On hold · ${ui.heldLabel}`}</Text> : null}
    </View>
  );
}

/** Translucent capsule (status, timer, route). */
export function Capsule({children, dot}: {children: React.ReactNode; dot?: string}) {
  return (
    <View style={{flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.10)', borderRadius: 15, height: 30, paddingHorizontal: 12, marginTop: 6}}>
      {dot ? <View style={{width: 8, height: 8, borderRadius: 4, backgroundColor: dot, marginRight: 7}} /> : null}
      {children}
    </View>
  );
}
export const capText = {color: INK, fontSize: 14, fontWeight: '600' as const};

/** How large the buttons are on this page, however it is held. */
export function useCallSizes() {
  const {width, height, fontScale} = useWindowDimensions();
  const {top, bottom} = useSafeAreaInsets();
  return callSizes({width, height: height - top - bottom, big: getPref('big_buttons'), letters: fontScale});
}

/** The caller's picture by this name: the phone's side takes it along into the pill (CallFlight.kt). */
export const FACE = 'call-face';
/** How long the call has lasted, by this name. A picture from before is shown without it; all else on it stays (the whole row was missing at first, in the owner's film of 1 Jan, 12:29 pm). */
export const LINE = 'call-line';

/** So far up (dp) a finger goes before the page is its. */
const PULL = 12;
/**
 * A finger that goes up on the call screen takes all of it to the pill at the top. Only its beginning is seen here; the phone's
 * side follows it from then on. What is on the page and wants the finger itself (the knob, a list, the keypad) has it first.
 * `covered`: a sheet lies over the page, and its fingers are its own.
 */
export function useTowardsPill(covered: boolean) {
  const off = useRef(covered);
  off.current = covered;
  return useRef(
    dragging({
      onMoveShouldSetPanResponder: (_e, g) => !off.current && g.dy < -PULL && -g.dy > 1.6 * Math.abs(g.dx) && g.numberActiveTouches === 1,
      onPanResponderGrant: () => LauncherKit?.callPulled?.(),
    }),
  ).current.panHandlers;
}

// ——— Ringing ———

/** Ends (or declines) the call; the press is logged so a failure can be traced from the activity log. */
export function endCall() {
  Native.log('ui', 'End/Decline tapped');
  Native.hangUp().catch(e => Native.log('ui', `hangUp failed: ${e instanceof Error ? e.message : e}`));
}


/** "SIM 1 · SIM1" says the same thing twice: a carrier name that is only the slot's number is left out. */
export function simName(label: string) {
  const [slot, ...rest] = label.split(' · ');
  const plain = (t: string) => t.replace(/\s+/g, '').toLowerCase();
  return rest.length && plain(rest.join(' · ')) === plain(slot) ? slot : label;
}
