import {useEffect, useRef, useState} from 'react';
import {View, useWindowDimensions} from 'react-native';
import {Text, TextInput} from '../../design/systemFont';
import {LauncherKit} from '../../../modules/launcher-kit';
import {closeCallScreen, pageWasShown, recordingSince, showsPage, useCallState} from '../calls';
import {CALL_STATE, CallUi, EndedCall, Native, ROUTE, quiet, onBack} from '../native';
import {P, ask} from '../permissions';
import {getPref, loadPrefs, setPref} from '../prefs';
import {DARK, ForcedTheme} from '../theme';
import {toast} from '../toast';
import {formatNumber, isBlankNumber} from '../logic/dial';
import {initialsOf, nameAndPlace} from '../logic/contactForm';
import {Icon, IconName} from '../components/Icon';
import {Tap} from '../components/Tap';
import {useTopInset} from '../components/insets';
import {ActionSheet, Confirm, Grad, RoundBtn, Sheet} from '../components/ui';
import {BarWords} from '../../design/BarWords';
import {CRYSTAL} from '../../design/crystal';
import {Appear} from '../../design/Appear';
import {ContactUIProvider} from '../contacts/ContactUI';
import {ON, INK, DIM, Elapsed, Caller, Capsule, PictureRoom, Pulse, capText, useCallSizes, endCall, simName, FACE, LINE, useTowardsPill} from './shared';
import {Ringing} from './Ringing';
import {Ended} from './Ended';

/** An empty call screen closes itself after so long; after Call Back only once the new call must have come. */
const EMPTY_MS = 600;
const AGAIN_MS = 4000;

const KEY_LETTERS: Record<string, string> = {'1': '', '2': 'ABC', '3': 'DEF', '4': 'GHI', '5': 'JKL', '6': 'MNO', '7': 'PQRS', '8': 'TUV', '9': 'WXYZ', '*': '', '0': '+', '#': ''};

/** The full-screen call UI hosted by InCallActivity (always dark, works over the lock screen). */
export default function InCallRoot() {
  const {ui} = useCallState();
  return (
    <View style={{flex: 1}}>
      <ForcedTheme.Provider value={DARK}>
        <ContactUIProvider pages={false} covered={ui !== null}>
          <CallScreen />
        </ContactUIProvider>
      </ForcedTheme.Provider>
    </View>
  );
}

function CallScreen() {
  const top = useTopInset();
  const {ui, audio, ended, recording, taken, sure} = useCallState();
  const recorded = useRef(false);
  if (recording) recorded.current = true;
  useEffect(() => {
    loadPrefs();
  }, []);

  const phase = ui ? (ui.state === CALL_STATE.RINGING ? 'ringing' : 'active') : ended ? 'ended' : 'none';
  useEffect(() => {
    if (phase === 'ringing') recorded.current = false;
  }, [phase]);

  // Back takes the call screen into the pill, as long as there is a call to come back to. The keypad's own Back is asked first.
  useEffect(() => {
    if (!ui) return;
    const sub = onBack('incall', () => LauncherKit?.callLeaves?.() === true);
    return () => sub.remove();
  }, [!ui]); // eslint-disable-line react-hooks/exhaustive-deps -- only whether there is one

  // Nothing left to show: let the activity go. Only once the phone has said that there is no call; until then it is merely slow
  // to answer (the owner's film of 30 Dec: a live call lost its screen that way). After Call Back the new call gets time to come.
  const again = useRef(false);
  // "Close" was pressed: the card stays until the phone has taken the screen away. Without it an empty one was seen for half a second.
  const [bye, setBye] = useState<EndedCall | null>(null);
  const card = ended ?? (ui ? null : bye);
  const [still] = useState(pageWasShown);
  useEffect(() => {
    if (ui) showsPage();
  }, [!ui]); // eslint-disable-line react-hooks/exhaustive-deps -- only whether there is one
  useEffect(() => {
    if (ui) again.current = false;
    if (ui) setBye(null);
    if (!sure || ui || ended) return;
    let id: ReturnType<typeof setTimeout>;
    let empty = true;
    const go = () => closeCallScreen().then(() => {
      if (empty) id = setTimeout(go, 1000);
    });
    id = setTimeout(go, again.current ? AGAIN_MS : EMPTY_MS);
    return () => {
      empty = false;
      clearTimeout(id);
    };
  }, [sure, ui, ended]);

  return (
    <View style={{flex: 1}}>
      <BarWords of="incall" />
      <Appear still={still} style={{flex: 1, paddingTop: top}}>
        {ui ? (
          ui.state === CALL_STATE.RINGING ? (
            <Ringing ui={ui} taken={taken} />
          ) : (
            <Active ui={ui} audioRoute={audio?.route ?? ROUTE.EARPIECE} audioMask={audio?.mask ?? 0} muted={audio?.muted ?? false} recording={recording} />
          )
        ) : card ? (
          <Ended e={card} recorded={recorded.current} onCallBack={() => void (again.current = true)} onClose={() => setBye(card)} />
        ) : null}
      </Appear>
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
  const sizes = useCallSizes();
  const landscape = sizes.side;
  const {height} = useWindowDimensions();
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
      <Capsule dot={DARK.green}><Text style={capText}>{ui.simLabel ? `Calling… · ${simName(ui.simLabel)}` : 'Calling…'}</Text></Capsule>
    ) : ui.state === CALL_STATE.HOLDING ? (
      <Capsule dot="#FFD54A"><Text style={capText}>On Hold</Text></Capsule>
    ) : ui.state === CALL_STATE.DISCONNECTING || ui.state === CALL_STATE.DISCONNECTED ? (
      <Text style={{color: DIM, fontSize: 16}}>Ending…</Text>
    ) : (
      <View style={{flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6}}>
        <Capsule dot={DARK.green}>{ui.connectTimeMs > 0 ? <View nativeID={LINE} collapsable={false}><Elapsed since={ui.connectTimeMs} style={capText} /></View> : <Text style={capText}>Connected</Text>}</Capsule>
        {recording ? <Capsule dot={DARK.red}><Text style={capText}>Recording</Text></Capsule> : null}
        {audioRoute !== ROUTE.EARPIECE ? (
          <Capsule>
            <Icon name={routeIcon(audioRoute)} size={14} color={INK} />
            <Text style={[capText, {marginLeft: 6}]}>{routeName(audioRoute)}</Text>
          </Capsule>
        ) : null}
        {ui.simLabel ? <Capsule><Text style={capText}>{simName(ui.simLabel)}</Text></Capsule> : null}
      </View>
    );

  const [recStart, setRecStart] = useState(() => Date.now());
  useEffect(() => {
    if (recording) setRecStart(recordingSince());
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
    <View style={{width: sizes.place, alignItems: 'center', marginVertical: sizes.air}}>
      <RoundBtn icon={icon} label={label} size={sizes.circle} tone="crystal" active={opts.on} activeTone="white" disabled={opts.disabled} captionColor={INK} onPress={onPress} />
    </View>
  );
  const [noteOpen, setNoteOpen] = useState(false);
  const up = useTowardsPill(routes || consent || people || noteOpen);
  const [noteText, setNoteText] = useState('');
  const noteKey = useRef(`note:${isBlankNumber(ui.number) ? 'private' : ui.number}:${Date.now()}`).current;
  const noteRef = useRef('');
  noteRef.current = noteText;
  const noted = useRef(false);
  const saveNote = () => {
    const words = noteRef.current.trim();
    // Emptied after it was saved: the old words go too.
    if (words || noted.current) Native.setString(noteKey, words.slice(0, 500)).catch(quiet);
    noted.current = !!words;
  };
  useEffect(() => saveNote, []); // eslint-disable-line react-hooks/exhaustive-deps -- saves what was typed if the call ends first
  const controls = (
    <View style={{flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', width: sizes.place * 3}}>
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
    <Tap onPress={record} accessibilityRole="button" accessibilityLabel={recording ? 'Stop recording' : 'Record this call'} style={{marginBottom: 2}}>
      <View style={{flexDirection: 'row', alignItems: 'center', backgroundColor: recording ? 'rgba(255,59,48,0.14)' : 'rgba(255,255,255,0.10)', borderRadius: 16, height: 32, paddingHorizontal: 14}}>
        <View style={{width: 8, height: 8, borderRadius: 4, backgroundColor: DARK.red, marginRight: 8}} />
        {recording ? (
          <Text style={{color: INK, fontSize: 13.5, fontWeight: '600'}}>Recording · <Elapsed since={recStart} style={{fontSize: 13.5}} /></Text>
        ) : (
          <Text style={{color: INK, fontSize: 13.5, fontWeight: '600'}}>Record</Text>
        )}
      </View>
    </Tap>
  );

  const keySize = sizes.key;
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
              style={{margin: sizes.keyAir}}>
              <View style={{width: keySize, height: keySize, borderRadius: keySize / 2, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center'}}>
                <Text style={{color: INK, fontSize: keySize * 0.42, lineHeight: keySize * 0.5}}>{d}</Text>
                <Text style={{color: DIM, fontSize: 12, fontWeight: '700', letterSpacing: 1.8, lineHeight: 16, minHeight: 16}}>{KEY_LETTERS[d]}</Text>
              </View>
            </Tap>
          ))}
        </View>
      ))}
    </View>
  );
  const end = <RoundBtn icon="endFill" label="End" tone="red" glow caption={false} size={sizes.end} iconColor={ON} onPress={() => endCall()} />;

  const title = ui.isConference ? 'Conference Call' : ui.name ?? (isBlankNumber(ui.number) ? 'Private Number' : formatNumber(ui.number));
  const [name, place] = nameAndPlace(title);
  const short = height < 700;
  const pic = short ? 84 : 110;
  const ringing = !active && ui.state !== CALL_STATE.HOLDING;
  const who = (
    <View style={{alignItems: 'center', paddingHorizontal: 24, flexShrink: 1}}>
      <PictureRoom size={pic} edge={20} style={{marginBottom: 8}}>
        {is => (
          <>
            {ringing ? <Pulse size={is + 24} /> : null}
            <View style={{position: 'absolute', width: is + 40, height: is + 40, borderRadius: (is + 40) / 2, backgroundColor: 'rgba(255,255,255,0.06)'}} />
            <View style={{position: 'absolute', width: is + 20, height: is + 20, borderRadius: (is + 20) / 2, backgroundColor: 'rgba(255,255,255,0.12)'}} />
            <View nativeID={FACE} collapsable={false} style={{width: is, height: is, borderRadius: is / 2, backgroundColor: '#F4F1FF', alignItems: 'center', justifyContent: 'center'}}>
              {ui.isConference || !ui.name ? (
                <Icon name={ui.isConference ? 'people' : 'person'} size={is * 0.46} color="#3A2F63" />
              ) : (
                <Text style={{color: '#3A2F63', fontSize: is * 0.36, fontWeight: '700'}}>{initialsOf(ui.name)}</Text>
              )}
            </View>
          </>
        )}
      </PictureRoom>
      <Text style={{color: INK, fontSize: short ? 28 : 34, fontWeight: '800', letterSpacing: -0.8, textAlign: 'center'}} numberOfLines={2} adjustsFontSizeToFit>{name}</Text>
      {place ? <Text style={{color: INK, fontSize: 16, marginTop: 2, textAlign: 'center'}} numberOfLines={1}>{place}</Text> : null}
      {ui.name && !isBlankNumber(ui.number) && !ui.isConference ? <Text style={{color: DIM, fontSize: 14, marginTop: 3}}>{formatNumber(ui.number)}</Text> : null}
      <View style={{flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 8}}>{line}</View>
      {ui.heldLabel ? <Text style={{color: '#FFD54A', fontSize: 14, fontWeight: '600', marginTop: 8}}>{`On hold · ${ui.heldLabel}`}</Text> : null}
    </View>
  );
  // The long red bar at the foot of the panel.
  const endBar = (
    <View style={{alignSelf: 'stretch', marginTop: sizes.air, paddingHorizontal: 10}}>
      <Tap accessibilityRole="button" accessibilityLabel="End" onPress={() => endCall()} scaleTo={0.96}>
        <View style={{height: sizes.bar, borderRadius: sizes.bar / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center'}}>
          <Grad from="#FF7468" to="#E93A4E" />
          <Text style={{color: ON, fontSize: 18, fontWeight: '700'}}>End call</Text>
        </View>
      </Tap>
    </View>
  );
  return (
    <View {...up} style={{flex: 1, flexDirection: landscape ? 'row' : 'column'}}>
      {/* The words never come closer to the buttons than this. */}
      <View style={{flex: 1, justifyContent: 'center', paddingBottom: landscape || pad ? 0 : 12}}>
        {pad ? <Caller ui={ui} line={line} digits={digits} /> : who}
      </View>
      {pad ? (
        <View key="keypad" style={{alignItems: 'center', justifyContent: 'center', paddingBottom: sizes.keyFoot, flex: landscape ? 1 : undefined}}>
          {keypad}
          {/* End call in the middle, Hide on the right to get back to the call buttons. */}
          <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch'}}>
            <View style={{flex: 1}} />
            {end}
            <View style={{flex: 1, alignItems: 'center'}}>
              <Tap accessibilityRole="button" accessibilityLabel="Hide keypad" onPress={() => setPad(false)} hitSlop={16} style={{paddingVertical: 14, paddingHorizontal: 18}}>
                <Text style={{color: INK, fontSize: 17, fontWeight: '600'}}>Hide</Text>
              </Tap>
            </View>
          </View>
        </View>
      ) : (
        <View key="buttons" style={{flex: landscape ? 1 : undefined, justifyContent: 'center', paddingHorizontal: 12, paddingBottom: sizes.foot}}>
          <View style={[CRYSTAL, {borderRadius: 44, paddingVertical: sizes.edge, paddingHorizontal: 6, alignItems: 'center'}]}>
            {active || recording ? recordPill : null}
            {controls}
            {endBar}
          </View>
        </View>
      )}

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
            <Text style={{color: DARK.text, flex: 1, fontSize: 16}} numberOfLines={1}>{p.label ?? 'Participant'}</Text>
            {p.canSplit ? <Tap onPress={() => Native.splitParticipant(p.key).catch(quiet)} style={{padding: 8}}><Text style={{color: DARK.primary, fontSize: 15, fontWeight: '600'}}>Private</Text></Tap> : null}
            {p.canDrop ? <Tap onPress={() => Native.dropParticipant(p.key).catch(quiet)} style={{padding: 8}}><Text style={{color: DARK.red, fontSize: 15, fontWeight: '600'}}>Remove</Text></Tap> : null}
          </View>
        ))}
        <Tap onPress={() => { setPeople(false); endCall(); }} style={{paddingVertical: 14}}>
          <Text style={{color: DARK.red, fontSize: 16, fontWeight: '600'}}>End Call for Everyone</Text>
        </Tap>
      </Sheet>
    </View>
  );
}
