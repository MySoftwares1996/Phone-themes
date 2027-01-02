import {useEffect, useRef, useState} from 'react';
import {Animated, View, useWindowDimensions} from 'react-native';
import { dragging } from '../../design/dragging';
import {Text, TextInput} from '../../design/systemFont';
import {answerCall} from '../calls';
import {CallUi, Native, quiet} from '../native';
import {P, ask} from '../permissions';
import {usePrefs} from '../prefs';
import {DARK} from '../theme';
import {toast} from '../toast';
import {isBlankNumber} from '../logic/dial';
import {describeNumber} from '../logic/number';
import {useSpamFlags} from '../spamFlags';
import {Icon, IconName} from '../components/Icon';
import {Tap} from '../components/Tap';
import {ActionSheet, Glass, Grad, RoundBtn, Sheet, useLoop} from '../components/ui';
import {ON, INK, DIM, Caller, Capsule, capText, useCallSizes, endCall, simName, useTowardsPill} from './shared';

const QUICK_REPLIES = ["Can't talk now. I'll call you back.", "I'm on my way.", "I'm in a meeting.", 'Call me later?'];

/** `taken`: answered, and not connected yet. */
export function Ringing({ui, taken}: {ui: CallUi; taken: boolean}) {
  const {side, low, answer: size} = useCallSizes();
  // Settings > Calls > Incoming call screen: slide to answer (default) or two big buttons.
  const slide = usePrefs().get('call_style') === 0;
  const [reply, setReply] = useState(false);
  const [remind, setRemind] = useState(false);
  const [custom, setCustom] = useState('');
  const up = useTowardsPill(reply || remind);
  const has = !isBlankNumber(ui.number);
  const region = has && !ui.name ? describeNumber(ui.number) : null;
  const isSpam = useSpamFlags(has && !ui.name ? [ui.number] : []);
  const promo = has && !ui.name && isSpam(ui.number);
  const accept = () => void answerCall().catch(quiet);

  const send = async (text: string) => {
    if (!(await Native.hasPermission(P.SEND_SMS)) && !(await ask(P.SEND_SMS))) {
      toast('SMS permission denied — the call was declined without a message.');
      endCall();
      return;
    }
    Native.rejectWithMessage(text).catch(quiet);
  };
  const later = (minutes: number) => {
    Native.remindLater(ui.number, ui.name, minutes)
      .then(() => toast(minutes >= 60 ? 'Reminder set for 1 hour' : `Reminder set for ${minutes} minutes`))
      .catch(() => toast("Couldn't set a reminder."));
    endCall();
  };

  const small = (icon: IconName, label: string, onPress: () => void, red?: boolean) => (
    <Tap onPress={onPress} accessibilityRole="button" accessibilityLabel={label} scaleTo={0.92} style={{alignItems: 'center', width: 96}}>
      <View style={{width: 50, height: 50, borderRadius: 25, backgroundColor: red ? 'rgba(255,59,48,0.9)' : 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center'}}>
        <Icon name={icon} size={22} color={red ? ON : INK} />
      </View>
      <Text style={{color: INK, fontSize: 13, fontWeight: '500', marginTop: 6}}>{label}</Text>
    </Tap>
  );

  return (
    // On its side the phone has no room for the buttons under the name: "slide to answer" lay below the screen.
    <View {...up} style={{flex: 1, flexDirection: side ? 'row' : 'column', justifyContent: 'space-between'}}>
      <View style={side ? {flex: 1, justifyContent: 'center'} : {flexShrink: 1}}>
        <Caller
          ui={ui}
          ringing
          line={
            <>
              <Text style={{color: DIM, fontSize: 16}}>{taken ? 'Connecting…' : ui.simLabel ? `Incoming call · ${simName(ui.simLabel)}` : 'Incoming call'}</Text>
              {promo ? (
                <Capsule dot={DARK.orange}>
                  <Text style={capText}>Suspected spam</Text>
                </Capsule>
              ) : null}
              {region && region.kind !== 'unknown' ? (
                <Capsule>
                  <Text style={capText}>{`${region.flag ? region.flag + '  ' : ''}${region.label}`}</Text>
                </Capsule>
              ) : null}
            </>
          }
        />
      </View>
      <View style={side ? {flex: 1, justifyContent: 'center'} : {paddingTop: 12, paddingBottom: low ? 28 : 44}}>
        <View style={{flexDirection: 'row', justifyContent: 'center', marginBottom: low ? 24 : 34}}>
          {small('clock', 'Remind Me', () => setRemind(true))}
          {has ? small('messageFill', 'Message', () => setReply(true)) : null}
          {slide ? small('endFill', 'Decline', () => endCall(), true) : null}
        </View>
        {slide ? (
          <SlideToAnswer onDone={accept} taken={taken} />
        ) : (
          <View style={{flexDirection: 'row', justifyContent: 'space-evenly'}}>
            <RoundBtn icon="endFill" label="Decline" tone="red" glow size={size} iconColor={ON} captionColor={INK} onPress={() => endCall()} />
            <RoundBtn icon="phoneFill" label="Accept" tone="green" glow size={size} iconColor={ON} captionColor={INK} disabled={taken} onPress={accept} />
          </View>
        )}
      </View>

      <ActionSheet
        visible={remind}
        onClose={() => setRemind(false)}
        title="Remind me to call back"
        message="The call is declined and you get a notification later."
        actions={[
          {label: 'In 15 minutes', icon: 'clock', onPress: () => later(15)},
          {label: 'In 1 hour', icon: 'clock', onPress: () => later(60)},
        ]}
      />
      <Sheet visible={reply} onClose={() => setReply(false)} title="Reply with message">
        {QUICK_REPLIES.map(q => (
          <Tap key={q} onPress={() => { setReply(false); send(q); }} accessibilityRole="button" scaleTo={0.98} style={{marginBottom: 8}}>
            <Glass radius={18} style={{paddingHorizontal: 16, paddingVertical: 14}}>
              <Text style={{color: DARK.text, fontSize: 16}}>{q}</Text>
            </Glass>
          </Tap>
        ))}
        <Glass radius={18} style={{flexDirection: 'row', alignItems: 'center', paddingLeft: 14}}>
          <TextInput value={custom} onChangeText={setCustom} placeholder="Write your own…" placeholderTextColor={DARK.sub} style={{flex: 1, color: DARK.text, fontSize: 16, paddingVertical: 12}} />
          <Tap
            disabled={!custom.trim()}
            onPress={() => { const m = custom.trim(); setReply(false); send(m); }}
            accessibilityRole="button"
            accessibilityLabel="Send"
            style={{width: 38, height: 38, borderRadius: 19, margin: 6, backgroundColor: DARK.primary, alignItems: 'center', justifyContent: 'center', opacity: custom.trim() ? 1 : 0.4}}>
            <Icon name="chevronUp" size={20} color={ON} strokeWidth={2.6} />
          </Tap>
        </Glass>
      </Sheet>
    </View>
  );
}

/** Lock-screen answer: drag the green knob across the glass track (an accidental touch in a pocket won't answer). */
export function SlideToAnswer({onDone, taken}: {onDone: () => void; taken: boolean}) {
  const {width, height} = useWindowDimensions();
  // On its side it stands in the right half.
  const track = Math.min(340, (width > height ? width / 2 : width) - 48);
  const knob = 64;
  const max = track - knob - 8;
  const x = useRef(new Animated.Value(0)).current;
  const done = useRef(false);
  const shimmer = useLoop(2400, true, 0.5).interpolate({inputRange: [0, 0.5, 1], outputRange: [0.55, 1, 0.55]});
  useEffect(() => {
    if (taken) {
      // Also where it was answered with a double tap.
      done.current = true;
      Animated.timing(x, {toValue: max, duration: 120, useNativeDriver: true}).start();
    } else if (done.current) {
      // It did not connect: the knob goes back to be slid again.
      done.current = false;
      Animated.spring(x, {toValue: 0, useNativeDriver: true}).start();
    }
  }, [taken, x, max]);
  const live = useRef({max, onDone});
  live.current = {max, onDone};
  const pan = useRef(
    dragging({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderMove: (_e, g) => {
        if (!done.current) x.setValue(Math.max(0, Math.min(live.current.max, g.dx)));
      },
      onPanResponderRelease: (_e, g) => {
        if (g.dx > live.current.max * 0.82 && !done.current) {
          done.current = true;
          // At once: the knob goes the rest of the way while the phone connects.
          live.current.onDone();
        } else if (!done.current) {
          Animated.spring(x, {toValue: 0, useNativeDriver: true, bounciness: 8}).start();
        }
      },
      onPanResponderTerminate: () => {
        if (!done.current) Animated.spring(x, {toValue: 0, useNativeDriver: true}).start();
      },
      onPanResponderTerminationRequest: () => false,
    }),
  ).current;
  return (
    <View style={{alignSelf: 'center', width: track, height: knob + 8, borderRadius: (knob + 8) / 2, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', justifyContent: 'center'}}>
      <Animated.Text
        style={{
          position: 'absolute', left: knob + 16, right: 16, textAlign: 'center', color: INK, fontSize: 18, fontWeight: '500',
          opacity: Animated.multiply(x.interpolate({inputRange: [0, max * 0.6], outputRange: [1, 0], extrapolate: 'clamp'}), shimmer),
        }}>
        slide to answer
      </Animated.Text>
      {taken ? <Animated.Text style={{position: 'absolute', left: 16, right: knob + 16, textAlign: 'center', color: INK, fontSize: 18, fontWeight: '500', opacity: shimmer}}>Connecting…</Animated.Text> : null}
        <Animated.View
          {...pan.panHandlers}
          accessible
          accessibilityRole="button"
          accessibilityLabel="Answer"
          accessibilityHint="Slide right to answer, or double-tap"
          onAccessibilityTap={onDone}
          style={{width: knob, height: knob, borderRadius: knob / 2, marginLeft: 4, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', transform: [{translateX: x}]}}>
          <Grad from="#4BE07A" to={DARK.greenDeep} />
          <Icon name="phoneFill" size={28} color={ON} />
        </Animated.View>
    </View>
  );
}

