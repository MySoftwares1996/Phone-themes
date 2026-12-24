import React, {useEffect, useRef, useState} from 'react';
import {StatusBar, View, useWindowDimensions} from 'react-native';
import {Text, TextInput} from '../../design/systemFont';
import {useCallState} from '../calls';
import {CALL_STATE, CallUi, Native, ROUTE, quiet, onBack} from '../native';
import {P, ask} from '../permissions';
import {getPref, loadPrefs, setPref} from '../prefs';
import {ForcedTheme, LIGHT} from '../theme';
import {toast} from '../toast';
import {formatNumber, isBlankNumber} from '../logic/dial';
import {initialsOf} from '../logic/contactForm';
import {Icon, IconName} from '../components/Icon';
import {Tap} from '../components/Tap';
import {topInset} from '../components/insets';
import {ActionSheet, Confirm, Glass, RoundBtn, Sheet} from '../components/ui';
import {ContactUIProvider} from '../contacts/ContactUI';
import {ON, INK, DIM, Elapsed, Caller, Capsule, capText, useSize, endCall} from './shared';
import {Ringing} from './Ringing';
import {Ended} from './Ended';

const KEY_LETTERS: Record<string, string> = {'1': '', '2': 'ABC', '3': 'DEF', '4': 'GHI', '5': 'JKL', '6': 'MNO', '7': 'PQRS', '8': 'TUV', '9': 'WXYZ', '*': '', '0': '+', '#': ''};

/** The full-screen call UI hosted by InCallActivity (always dark, works over the lock screen). */
export default function InCallRoot() {
  return (
    <View style={{flex: 1}}>
      <ForcedTheme.Provider value={LIGHT}>
        <ContactUIProvider pages={false}>
          <CallScreen />
        </ContactUIProvider>
      </ForcedTheme.Provider>
    </View>
  );
}

function CallScreen() {
  const {ui, audio, ended, recording} = useCallState();
  const recorded = useRef(false);
  if (recording) recorded.current = true;
  useEffect(() => {
    loadPrefs();
  }, []);

  const phase = ui ? (ui.state === CALL_STATE.RINGING ? 'ringing' : 'active') : ended ? 'ended' : 'none';
  useEffect(() => {
    if (phase === 'ringing') recorded.current = false;
  }, [phase]);

  // Nothing left to show: let the activity go.
  useEffect(() => {
    if (!ui && !ended) {
      const id = setTimeout(() => Native.closeInCall(), 600);
      return () => clearTimeout(id);
    }
  }, [ui, ended]);

  return (
    <View style={{flex: 1, backgroundColor: '#FFFFFF'}}>
      <StatusBar barStyle="dark-content" />
      <View style={{flex: 1, paddingTop: topInset()}}>
        {ui ? (
          ui.state === CALL_STATE.RINGING ? (
            <Ringing ui={ui} />
          ) : (
            <Active ui={ui} audioRoute={audio?.route ?? ROUTE.EARPIECE} audioMask={audio?.mask ?? 0} muted={audio?.muted ?? false} recording={recording} />
          )
        ) : ended ? (
          <Ended e={ended} recorded={recorded.current} />
        ) : null}
      </View>
    </View>
  );
}

// ——— Active ———

function routeName(r: number) {
  return r === ROUTE.SPEAKER ? 'Speaker' : r === ROUTE.BLUETOOTH ? 'Bluetooth' : r === ROUTE.WIRED ? 'Headphones' : 'Phone';
}
function routeIcon(r: number): IconName {
  return r === ROUTE.BLUETOOTH ? 'bluetooth' : r === ROUTE.WIRED ? 'headset' : 'speaker';
}

function Active({ui, audioRoute, audioMask, muted, recording}: {ui: CallUi; audioRoute: number; audioMask: number; muted: boolean; recording: boolean}) {
  const size = useSize();
  const {width, height} = useWindowDimensions();
  const landscape = width > height;
  const [pad, setPad] = useState(false);
  const [digits, setDigits] = useState('');
  const [routes, setRoutes] = useState(false);
  const [consent, setConsent] = useState(false);
  const [people, setPeople] = useState(false);

  // Android Back hides the call keypad first, like the Hide button.
  useEffect(() => {
    if (!pad) return;
    const sub = onBack('incall', () => {
      setPad(false);
      return true;
    });
    return () => sub.remove();
  }, [pad]);

  const active = ui.state === CALL_STATE.ACTIVE;
  const hasExtraRoutes = (audioMask & (ROUTE.BLUETOOTH | ROUTE.WIRED)) !== 0;
  const line =
    ui.state === CALL_STATE.DIALING || ui.state === CALL_STATE.CONNECTING ? (
      <Text style={{color: DIM, fontSize: 16}}>Calling…</Text>
    ) : ui.state === CALL_STATE.HOLDING ? (
      <Capsule dot="#FFD54A"><Text style={capText}>On Hold</Text></Capsule>
    ) : ui.state === CALL_STATE.DISCONNECTING || ui.state === CALL_STATE.DISCONNECTED ? (
      <Text style={{color: DIM, fontSize: 16}}>Ending…</Text>
    ) : (
      <View style={{flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6}}>
        <Capsule dot={LIGHT.green}>{ui.connectTimeMs > 0 ? <Elapsed since={ui.connectTimeMs} style={capText} /> : <Text style={capText}>Connected</Text>}</Capsule>
        {recording ? <Capsule dot={LIGHT.red}><Text style={capText}>Recording</Text></Capsule> : null}
        {audioRoute !== ROUTE.EARPIECE ? (
          <Capsule>
            <Icon name={routeIcon(audioRoute)} size={14} color={INK} />
            <Text style={[capText, {marginLeft: 6}]}>{routeName(audioRoute)}</Text>
          </Capsule>
        ) : null}
        {ui.simLabel ? <Capsule><Text style={capText}>{ui.simLabel}</Text></Capsule> : null}
      </View>
    );

  const recStart = useRef(Date.now());
  useEffect(() => {
    if (recording) recStart.current = Date.now();
  }, [recording]);

  // Buttons answer at once; the phone's confirmation (which can take a moment) replaces the guess.
  const [optSpeaker, setOptSpeaker] = useState<boolean | null>(null);
  const [optMuted, setOptMuted] = useState<boolean | null>(null);
  useEffect(() => setOptSpeaker(null), [audioRoute]);
  useEffect(() => setOptMuted(null), [muted]);
  // If the phone refuses a change (nothing arrives), show the real state again after a moment.
  useEffect(() => {
    if (optSpeaker === null) return;
    const id = setTimeout(() => setOptSpeaker(null), 1800);
    return () => clearTimeout(id);
  }, [optSpeaker]);
  useEffect(() => {
    if (optMuted === null) return;
    const id = setTimeout(() => setOptMuted(null), 1800);
    return () => clearTimeout(id);
  }, [optMuted]);
  const speakerOn = optSpeaker ?? audioRoute === ROUTE.SPEAKER;
  const mutedOn = optMuted ?? muted;
  const speaker = () => {
    if (hasExtraRoutes) return setRoutes(true);
    setOptSpeaker(!speakerOn);
    Native.setRoute(speakerOn ? ROUTE.EARPIECE : ROUTE.SPEAKER).catch(() => setOptSpeaker(null));
  };
  const toggleMute = () => {
    setOptMuted(!mutedOn);
    Native.setMuted(!mutedOn).catch(() => setOptMuted(null));
  };
  const startRec = async () => {
    if (!(await Native.hasPermission(P.RECORD_AUDIO)) && !(await ask(P.RECORD_AUDIO))) {
      toast('Microphone permission is needed to record.');
      return;
    }
    // Files are named after the number so they can be found from the contact later (names change).
    const ok = await Native.startRecording(isBlankNumber(ui.number) ? 'Private' : ui.number).catch(() => false);
    if (!ok) toast("This phone doesn't allow call recording.");
  };
  const record = () => {
    if (recording) return Native.stopRecording().catch(quiet);
    if (getPref('ask_record') || !getPref('consent')) setConsent(true);
    else startRec();
  };

  const btn = (icon: IconName, label: string, onPress: () => void, opts: {on?: boolean; disabled?: boolean} = {}) => (
    <View style={{width: size + 30, alignItems: 'center', marginVertical: 10}}>
      <RoundBtn icon={icon} label={label} size={size} tone="soft" active={opts.on} activeTone="blue" disabled={opts.disabled} captionColor={INK} onPress={onPress} />
    </View>
  );
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const noteKey = useRef(`note:${isBlankNumber(ui.number) ? 'private' : ui.number}:${Date.now()}`).current;
  const noteRef = useRef('');
  noteRef.current = noteText;
  const saveNote = () => {
    if (noteRef.current.trim()) Native.setString(noteKey, noteRef.current.trim().slice(0, 500)).catch(quiet);
  };
  useEffect(() => saveNote, []); // eslint-disable-line react-hooks/exhaustive-deps -- saves what was typed if the call ends first
  const controls = (
    <View style={{flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', maxWidth: (size + 30) * 3}}>
      {btn(routeIcon(audioRoute), hasExtraRoutes ? 'Audio' : 'Speaker', speaker, {on: speakerOn})}
      {btn(mutedOn ? 'micOff' : 'mic', 'Mute', toggleMute, {on: mutedOn})}
      {btn('keypad', 'Keypad', () => setPad(true))}
      {btn('plus', 'Add call', () => Native.openKeypad().catch(quiet), {disabled: !active})}
      {ui.canMerge
        ? btn('merge', 'Merge', () => Native.merge().catch(quiet))
        : ui.callCount > 1
          ? btn('swap', 'Swap', () => Native.swap().catch(quiet))
          : btn('pause', ui.state === CALL_STATE.HOLDING ? 'Resume' : 'Hold', () => Native.toggleHold().catch(quiet), {on: ui.state === CALL_STATE.HOLDING, disabled: !ui.canHold})}
      {ui.isConference ? btn('people', 'People', () => setPeople(true)) : btn('note', 'Notes', () => setNoteOpen(true))}
    </View>
  );
  const recordPill = (
    <Tap onPress={record} disabled={!active} accessibilityRole="button" accessibilityLabel={recording ? 'Stop recording' : 'Record this call'} style={{opacity: active ? 1 : 0.4}}>
      <View style={{flexDirection: 'row', alignItems: 'center', backgroundColor: recording ? 'rgba(255,59,48,0.14)' : 'rgba(0,0,0,0.06)', borderRadius: 16, height: 32, paddingHorizontal: 14}}>
        <View style={{width: 8, height: 8, borderRadius: 4, backgroundColor: LIGHT.red, marginRight: 8}} />
        {recording ? (
          <Text style={{color: INK, fontSize: 13.5, fontWeight: '600'}}>Recording · <Elapsed since={recStart.current} style={{fontSize: 13.5}} /></Text>
        ) : (
          <Text style={{color: INK, fontSize: 13.5, fontWeight: '600'}}>Record</Text>
        )}
      </View>
    </Tap>
  );

  const keySize = size + 2;
  const keypad = (
    <View style={{alignItems: 'center', marginBottom: 8}}>
      {[['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['*', '0', '#']].map(r => (
        <View key={r[0]} style={{flexDirection: 'row'}}>
          {r.map(d => (
            <Tap
              key={d}
              accessibilityRole="button"
              accessibilityLabel={d}
              scaleTo={0.88}
              onPress={() => {
                setDigits(x => x + d);
                Native.sendDtmf(d).catch(quiet);
              }}
              style={{margin: 8}}>
              <View style={{width: keySize, height: keySize, borderRadius: keySize / 2, backgroundColor: 'rgba(0,0,0,0.07)', alignItems: 'center', justifyContent: 'center'}}>
                <Text style={{color: INK, fontSize: keySize * 0.42, lineHeight: keySize * 0.5}}>{d}</Text>
                <Text style={{color: DIM, fontSize: 11, fontWeight: '700', letterSpacing: 1.8, height: 12}}>{KEY_LETTERS[d]}</Text>
              </View>
            </Tap>
          ))}
        </View>
      ))}
    </View>
  );
  const end = <RoundBtn icon="endFill" label="End" tone="red" glow caption={false} size={size + 4} iconColor={ON} onPress={() => endCall()} />;

  const compact = !pad && !landscape;
  const title = ui.isConference ? 'Conference Call' : ui.name ?? (isBlankNumber(ui.number) ? 'Private Number' : formatNumber(ui.number));
  return (
    <View style={{flex: 1, flexDirection: landscape ? 'row' : 'column', justifyContent: 'space-between'}}>
      <View style={{flex: landscape ? 1 : undefined}}>
        {compact ? (
          <View style={{paddingHorizontal: 22, paddingTop: 14}}>
            <View style={{flexDirection: 'row', alignItems: 'center'}}>
              <Glass radius={30} style={{width: 60, height: 60, alignItems: 'center', justifyContent: 'center'}}>
                {ui.isConference || !ui.name ? <Icon name={ui.isConference ? 'people' : 'person'} size={28} color={INK} /> : <Text style={{color: INK, fontSize: 24, fontWeight: '700'}}>{initialsOf(ui.name)}</Text>}
              </Glass>
              <View style={{flex: 1, marginLeft: 14}}>
                <Text style={{color: INK, fontSize: 32, fontWeight: '800', letterSpacing: -1}} numberOfLines={1} adjustsFontSizeToFit>{title}</Text>
                {ui.name && !isBlankNumber(ui.number) && !ui.isConference ? <Text style={{color: DIM, fontSize: 14.5}}>{formatNumber(ui.number)}</Text> : null}
              </View>
            </View>
            <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12}}>{line}</View>
            {ui.heldLabel ? <Text style={{color: '#FFD54A', fontSize: 14, fontWeight: '600', marginTop: 8}}>{`On hold · ${ui.heldLabel}`}</Text> : null}
          </View>
        ) : (
          <Caller ui={ui} line={line} digits={pad ? digits : undefined} />
        )}
      </View>
      <View style={{alignItems: 'center', paddingBottom: 30, flex: landscape ? 1 : undefined, justifyContent: 'center'}}>
        {pad ? keypad : (
          <>
            <Glass radius={34} style={{paddingVertical: 12, paddingHorizontal: 8, marginTop: 10, marginBottom: 18, alignItems: 'center'}}>
              <View style={{width: 38, height: 4, borderRadius: 2, backgroundColor: 'rgba(0,0,0,0.18)', marginBottom: 10}} />
              {recordPill}
              {controls}
            </Glass>
          </>
        )}
        {pad ? (
          // iOS-style bottom row: End call in the middle, Hide on the right to get back to the call buttons.
          <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch'}}>
            <View style={{flex: 1}} />
            {end}
            <View style={{flex: 1, alignItems: 'center'}}>
              <Tap accessibilityRole="button" accessibilityLabel="Hide keypad" onPress={() => setPad(false)} hitSlop={16} style={{paddingVertical: 14, paddingHorizontal: 18}}>
                <Text style={{color: INK, fontSize: 17, fontWeight: '600'}}>Hide</Text>
              </Tap>
            </View>
          </View>
        ) : (
          end
        )}
      </View>

      <Sheet visible={noteOpen} onClose={() => { saveNote(); setNoteOpen(false); }} title="Call note" scroll={false}>
        <TextInput
          value={noteText}
          onChangeText={setNoteText}
          placeholder="Write a note about this call…"
          placeholderTextColor={DIM}
          multiline
          maxLength={500}
          autoFocus
          style={{color: INK, fontSize: 16, minHeight: 110, textAlignVertical: 'top', padding: 16}}
        />
      </Sheet>

      <ActionSheet
        visible={routes}
        onClose={() => setRoutes(false)}
        title="Audio"
        actions={[ROUTE.EARPIECE, ROUTE.SPEAKER, ROUTE.BLUETOOTH, ROUTE.WIRED]
          .filter(r => r === ROUTE.SPEAKER || r === ROUTE.EARPIECE || (audioMask & r) !== 0)
          .map(r => ({label: routeName(r), icon: r === ROUTE.EARPIECE ? 'phoneFill' : routeIcon(r), checked: r === audioRoute, onPress: () => Native.setRoute(r).catch(quiet)}))}
      />
      <Confirm
        visible={consent}
        title="Record this call?"
        message="Recording laws differ by country. Tell the other person you are recording. Some phones record only your side."
        confirm="Record"
        onCancel={() => setConsent(false)}
        onConfirm={() => {
          setPref('consent', true);
          startRec();
        }}
      />
      <Sheet visible={people} onClose={() => setPeople(false)} title="Conference">
        {ui.participants.map(p => (
          <View key={p.key} style={{flexDirection: 'row', alignItems: 'center', paddingVertical: 10}}>
            <Text style={{color: LIGHT.text, flex: 1, fontSize: 16}} numberOfLines={1}>{p.label ?? 'Participant'}</Text>
            {p.canSplit ? <Tap onPress={() => Native.splitParticipant(p.key).catch(quiet)} style={{padding: 8}}><Text style={{color: LIGHT.primary, fontSize: 15, fontWeight: '600'}}>Private</Text></Tap> : null}
            {p.canDrop ? <Tap onPress={() => Native.dropParticipant(p.key).catch(quiet)} style={{padding: 8}}><Text style={{color: LIGHT.red, fontSize: 15, fontWeight: '600'}}>Remove</Text></Tap> : null}
          </View>
        ))}
        <Tap onPress={() => { setPeople(false); endCall(); }} style={{paddingVertical: 14}}>
          <Text style={{color: LIGHT.red, fontSize: 16, fontWeight: '600'}}>End Call for Everyone</Text>
        </Tap>
      </Sheet>
    </View>
  );
}
