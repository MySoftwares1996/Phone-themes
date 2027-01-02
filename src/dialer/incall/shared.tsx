import React, {memo, useEffect, useRef, useState} from 'react';
import {Animated, View, useWindowDimensions} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {LauncherKit} from '../../../modules/launcher-kit';
import {dragging} from '../../design/dragging';
import {Text} from '../../design/systemFont';
import {CallUi, Native} from '../native';
import {getPref} from '../prefs';
import {callSizes} from '../logic/callSizes';
import {elapsedSec, formatElapsed} from '../logic/format';
import {formatNumber, isBlankNumber} from '../logic/dial';
import {nameAndPlace} from '../logic/contactForm';
import {Icon} from '../components/Icon';
import {Avatar, useLoop} from '../components/ui';
import {usePerson} from '../data';

// The call screen is a sky with soft glows: INK for text on it, ON for icons that sit on coloured buttons.
export const ON = '#FFFFFF';
export const INK = '#FFFFFF';
export const DIM = 'rgba(255,255,255,0.7)';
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
        transform: [{scale: v.interpolate({inputRange: [0, 1], outputRange: [1, 1.55]})}],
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
 * drawn for the size it really has.
 */
function PictureRoom({size, children}: {size: number; children: (size: number) => React.ReactNode}) {
  const [has, setHas] = useState(size);
  return (
    <View
      collapsable={false}
      onLayout={e => setHas(Math.round(e.nativeEvent.layout.height))}
      style={{height: size, aspectRatio: 1, flexShrink: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center'}}>
      {children(has)}
    </View>
  );
}

/** Whom the call is with: their picture, or their initials on their own colours. `waits`: rings go out from it until it is answered. */
export function Face({ui, size, waits}: {ui: CallUi; size: number; waits?: boolean}) {
  const who = usePerson(isBlankNumber(ui.number) || ui.isConference ? null : ui.number);
  return (
    <PictureRoom size={size}>
      {is => (
        <>
          {waits ? <Pulse size={is} /> : null}
          <View nativeID={FACE} collapsable={false} style={{width: is, height: is, borderRadius: is / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)'}}>
            {ui.isConference ? <Icon name="people" size={is * 0.46} color={INK} /> : <Avatar name={ui.name} uri={who?.photoUri} contactId={who?.contactId} size={is} />}
          </View>
        </>
      )}
    </PictureRoom>
  );
}

/** Whom the call is with, in words. */
export function titleOf(ui: {number: string; name: string | null; isConference?: boolean}) {
  return ui.isConference ? 'Conference Call' : ui.name ?? (isBlankNumber(ui.number) ? 'Private Number' : formatNumber(ui.number));
}

/** At the top of the page: how long the call has lasted (or what it is doing), the name large under it, and then the number. */
export function Words({ui, line, large = 34, children}: {ui: CallUi; line: React.ReactNode; large?: number; children?: React.ReactNode}) {
  const [name, place] = nameAndPlace(titleOf(ui));
  const more = [place, ui.name && !isBlankNumber(ui.number) && !ui.isConference ? formatNumber(ui.number) : '', ui.simLabel ? simName(ui.simLabel) : ''].filter(Boolean).join(' · ');
  return (
    <View style={{alignItems: 'center', alignSelf: 'stretch', paddingHorizontal: 24}}>
      {line}
      <Text style={{color: INK, fontSize: large, fontWeight: '700', letterSpacing: -0.6, textAlign: 'center', marginTop: 1}} numberOfLines={2} adjustsFontSizeToFit accessibilityRole="header">{name}</Text>
      {more ? <Text style={{color: DIM, fontSize: 16, marginTop: 2, textAlign: 'center'}} numberOfLines={1}>{more}</Text> : null}
      {children}
    </View>
  );
}

/** A word on a small glass of its own (recording, where the sound goes). */
export function Capsule({children, dot}: {children: React.ReactNode; dot?: string}) {
  return (
    <View style={{flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 15, minHeight: 30, paddingHorizontal: 12}}>
      {dot ? <View style={{width: 8, height: 8, borderRadius: 4, backgroundColor: dot, marginRight: 7}} /> : null}
      {children}
    </View>
  );
}
export const capText = {color: INK, fontSize: 14, fontWeight: '500' as const};
/** The line over the name. */
export const lineText = {color: 'rgba(255,255,255,0.78)', fontSize: 18, fontWeight: '500' as const};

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
