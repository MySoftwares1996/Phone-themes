import {useEffect, useRef, useState} from 'react';
import {Animated, View, useWindowDimensions} from 'react-native';
import { dragging } from '../../design/dragging';
import {Text, TextInput} from '../../design/systemFont';
import {answerCall} from '../calls';
import {CallUi, Native, quiet} from '../native';
import {P, ask} from '../permissions';
import {usePrefs} from '../prefs';
import {CALL} from '../theme';
import {toast} from '../toast';
import {isBlankNumber} from '../logic/dial';
import {describeNumber} from '../logic/number';
import {useSpamFlags} from '../spamFlags';
import {Icon, IconName} from '../components/Icon';
import {Tap} from '../components/Tap';
import {ActionSheet, Cell, Grad, Group, RoundBtn, Sheet, useLoop} from '../components/ui';
import {ON, INK, DIM, Capsule, Face, Words, capText, lineText, useCallSizes, endCall, useTowardsPill} from './shared';

const QUICK_REPLIES = ["Can't talk now. I'll call you back.", "I'm on my way.", "I'm in a meeting.", 'Call me later?'];

/** `taken`: answered, and not connected yet. */
export function Ringing({ui, taken}: {ui: CallUi; taken: boolean}) {
  const {side, low, face, answer: size} = useCallSizes();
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

  // Settings > Calls > Larger buttons: the two that answer and decline, and these above them.
  const less = Math.round(size * 0.7);
  const small = (icon: IconName, label: string, onPress: () => void, red?: boolean) => (
    <View style={{width: 104, alignItems: 'center'}}>
      <RoundBtn icon={icon} label={label} tone={red ? 'red' : 'glass'} size={less} iconColor={ON} captionColor={INK} captionSize={14} onPress={onPress} />
    </View>
  );
  const line = <Text style={lineText}>{taken ? 'Connecting…' : 'Incoming call'}</Text>;

  return (
    // On its side the phone has no room for the buttons under the name: "slide to answer" lay below the screen.
    <View {...up} style={{flex: 1, flexDirection: side ? 'row' : 'column'}}>
      <View style={{flex: 1, alignItems: 'center', justifyContent: side ? 'center' : 'flex-start', paddingTop: side ? 0 : low ? 10 : 26}}>
        <Words ui={ui} line={line} large={side || low ? 34 : 44}>
          {promo || (region && region.kind !== 'unknown') ? (
            <View style={{flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 8}}>
              {promo ? <Capsule dot={CALL.orange}><Text style={capText}>Suspected spam</Text></Capsule> : null}
              {region && region.kind !== 'unknown' ? <Capsule><Text style={capText}>{`${region.flag ? region.flag + '  ' : ''}${region.label}`}</Text></Capsule> : null}
            </View>
          ) : null}
        </Words>
        <View style={side ? {flexShrink: 1, marginTop: 14} : {flex: 1, justifyContent: 'center', paddingVertical: 14}}>
          <Face ui={ui} size={face} waits />
        </View>
      </View>
      <View style={[{justifyContent: 'center', paddingBottom: side ? 8 : low ? 22 : 40}, side && {flex: 1}]}>
        {slide ? (
          <>
            <View style={{flexDirection: 'row', justifyContent: 'center', marginBottom: low ? 20 : 32}}>
              {small('clockFill', 'Remind Me', () => setRemind(true))}
              {small('endFill', 'Decline', () => endCall(), true)}
              {has ? small('messageFill', 'Message', () => setReply(true)) : null}
            </View>
            <SlideToAnswer onDone={accept} taken={taken} />
          </>
        ) : (
          <View style={{flexDirection: 'row', justifyContent: 'space-evenly'}}>
            <View style={{alignItems: 'center', gap: low ? 18 : 30}}>
              {small('clockFill', 'Remind Me', () => setRemind(true))}
              <RoundBtn icon="endFill" label="Decline" tone="red" size={size} signSize={0.5} iconColor={ON} captionColor={INK} captionSize={15} onPress={() => endCall()} />
            </View>
            <View style={{alignItems: 'center', justifyContent: 'flex-end', gap: low ? 18 : 30}}>
              {has ? small('messageFill', 'Message', () => setReply(true)) : null}
              <RoundBtn icon="phoneFill" label="Accept" tone="green" size={size} signSize={0.5} iconColor={ON} captionColor={INK} captionSize={15} disabled={taken} onPress={accept} />
            </View>
          </View>
        )}
      </View>

      <ActionSheet
        visible={remind}
        onClose={() => setRemind(false)}
        title="Remind me to call back"
        message="The call is declined and you get a notification later."
        actions={[
          {label: 'In 15 Minutes', onPress: () => later(15)},
          {label: 'In 1 Hour', onPress: () => later(60)},
        ]}
      />
      <Sheet visible={reply} onClose={() => setReply(false)} title="Respond With">
        <Group style={{marginHorizontal: 0, marginTop: 6}}>
          {QUICK_REPLIES.map(q => <Cell key={q} title={q} onPress={() => { setReply(false); send(q); }} />)}
        </Group>
        <View style={{flexDirection: 'row', alignItems: 'center', marginTop: 6, paddingLeft: 20, minHeight: 52, borderRadius: 26, backgroundColor: CALL.card}}>
          <TextInput value={custom} onChangeText={setCustom} placeholder="Write your own…" placeholderTextColor={DIM} style={{flex: 1, color: INK, fontSize: 17, paddingVertical: 12}} />
          <Tap
            disabled={!custom.trim()}
            onPress={() => { const m = custom.trim(); setReply(false); send(m); }}
            accessibilityRole="button"
            accessibilityLabel="Send"
            style={{width: 38, height: 38, borderRadius: 19, margin: 7, backgroundColor: CALL.primary, alignItems: 'center', justifyContent: 'center', opacity: custom.trim() ? 1 : 0.4}}>
            <Icon name="chevronUp" size={20} color={ON} strokeWidth={2.6} />
          </Tap>
        </View>
      </Sheet>
    </View>
  );
}

/** Lock-screen answer: drag the green knob across the glass track (an accidental touch in a pocket won't answer). */
export function SlideToAnswer({onDone, taken}: {onDone: () => void; taken: boolean}) {
  const {width, height} = useWindowDimensions();
  // On its side it stands in the right half.
  const track = Math.min(340, (width > height ? width / 2 : width) - 56);
  const knob = 68;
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
    <View style={{alignSelf: 'center', width: track, height: knob + 8, borderRadius: (knob + 8) / 2, backgroundColor: CALL.glassPlain, boxShadow: CALL.lift, justifyContent: 'center'}}>
      <Animated.Text
        style={{
          position: 'absolute', left: knob + 16, right: 16, textAlign: 'center', color: INK, fontSize: 20, fontWeight: '400',
          opacity: Animated.multiply(x.interpolate({inputRange: [0, max * 0.6], outputRange: [1, 0], extrapolate: 'clamp'}), shimmer),
        }}>
        slide to answer
      </Animated.Text>
      {taken ? <Animated.Text style={{position: 'absolute', left: 16, right: knob + 16, textAlign: 'center', color: INK, fontSize: 20, fontWeight: '400', opacity: shimmer}}>Connecting…</Animated.Text> : null}
        <Animated.View
          {...pan.panHandlers}
          accessible
          accessibilityRole="button"
          accessibilityLabel="Answer"
          accessibilityHint="Slide right to answer, or double-tap"
          onAccessibilityTap={onDone}
          style={{width: knob, height: knob, borderRadius: knob / 2, marginLeft: 4, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', transform: [{translateX: x}]}}>
          <Grad from="#4BE07A" to={CALL.greenDeep} />
          <Icon name="phoneFill" size={31} color={ON} />
        </Animated.View>
    </View>
  );
}

