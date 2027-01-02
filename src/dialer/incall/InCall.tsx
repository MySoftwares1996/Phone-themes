import {useEffect, useRef, useState} from 'react';
import {View} from 'react-native';
import {Text, TextInput} from '../../design/systemFont';
import {LauncherKit} from '../../../modules/launcher-kit';
import {closeCallScreen, pageWasShown, recordingSince, showsPage, useCallState} from '../calls';
import {CALL_STATE, CallUi, EndedCall, Native, ROUTE, quiet, onBack} from '../native';
import {P, ask} from '../permissions';
import {getPref, loadPrefs, setPref} from '../prefs';
import {CALL, DARK, ForcedTheme} from '../theme';
import {toast} from '../toast';
import {isBlankNumber} from '../logic/dial';
import {Icon, IconName} from '../components/Icon';
import {Tap} from '../components/Tap';
import {useFoot, useTopInset} from '../components/insets';
import {ActionSheet, Avatar, Button, Confirm, DropMenu, Group, RoundBtn, Sheet, SheetAction} from '../components/ui';
import {BarWords} from '../../design/BarWords';
import {Appear} from '../../design/Appear';
import {ContactUIProvider} from '../contacts/ContactUI';
import {ON, INK, DIM, Elapsed, Capsule, Face, Words, capText, lineText, useCallSizes, endCall, LINE, useTowardsPill} from './shared';
import {Ringing} from './Ringing';
import {Ended} from './Ended';

/** An empty call screen closes itself after so long; after Call Back only once the new call must have come. */
const EMPTY_MS = 600;
const AGAIN_MS = 4000;

/** What waits, here and in the pill. */
const AMBER = '#FFD54A';

const KEY_LETTERS: Record<string, string> = {'1': '', '2': 'ABC', '3': 'DEF', '4': 'GHI', '5': 'JKL', '6': 'MNO', '7': 'PQRS', '8': 'TUV', '9': 'WXYZ', '*': '', '0': '+', '#': ''};

/** The full-screen call UI hosted by InCallActivity (always dark, works over the lock screen). */
export default function InCallRoot() {
  const {ui} = useCallState();
  return (
    <View style={{flex: 1}}>
      <ForcedTheme.Provider value={DARK}>
        <ContactUIProvider pages={false} covered={ui !== null}>
          <ForcedTheme.Provider value={CALL}>
            <CallScreen />
          </ForcedTheme.Provider>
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
  return r === ROUTE.BLUETOOTH ? 'bluetooth' : r === ROUTE.WIRED ? 'headset' : 'speakerFill';
}

function Active({ui, audioRoute, audioMask, muted, recording}: {ui: CallUi; audioRoute: number; audioMask: number; muted: boolean; recording: boolean}) {
  const sizes = useCallSizes();
  const foot = useFoot();
  const [pad, setPad] = useState(false);
  const [digits, setDigits] = useState('');
  const [routes, setRoutes] = useState(false);
  const [consent, setConsent] = useState(false);
  const [people, setPeople] = useState(false);
  const [more, setMore] = useState(false);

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
  const held = ui.state === CALL_STATE.HOLDING;
  const waits = ui.state === CALL_STATE.DIALING || ui.state === CALL_STATE.CONNECTING;
  const hasExtraRoutes = (audioMask & (ROUTE.BLUETOOTH | ROUTE.WIRED)) !== 0;
  const line = waits ? (
    <Text style={lineText}>Calling…</Text>
  ) : held ? (
    <Text style={[lineText, {color: AMBER}]}>On Hold</Text>
  ) : ui.state === CALL_STATE.DISCONNECTING || ui.state === CALL_STATE.DISCONNECTED ? (
    <Text style={lineText}>Ending…</Text>
  ) : ui.connectTimeMs > 0 ? (
    <View nativeID={LINE} collapsable={false}><Elapsed since={ui.connectTimeMs} style={lineText} /></View>
  ) : (
    <Text style={lineText}>Connected</Text>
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
  const hold = () => void Native.toggleHold().catch(quiet);
  const merge = () => void Native.merge().catch(quiet);
  const swap = () => void Native.swap().catch(quiet);

  const [noteOpen, setNoteOpen] = useState(false);
  const up = useTowardsPill(routes || consent || people || noteOpen || more);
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

  const btn = (icon: IconName, label: string, onPress: () => void, opts: {on?: boolean; disabled?: boolean; read?: string; under?: React.ReactNode; color?: string} = {}) => (
    <View style={{width: sizes.place, alignItems: 'center', marginVertical: sizes.air}}>
      <RoundBtn icon={icon} label={label} read={opts.read} under={opts.under} size={sizes.circle} signSize={0.44} active={opts.on} iconColor={opts.color} disabled={opts.disabled} captionColor={INK} captionSize={14} onPress={onPress} />
    </View>
  );
  // The button in the middle is the one wanted most just now; the others are behind "More".
  const many = ui.callCount > 1 && !ui.isConference;
  const middle = held && !many ? 'resume' : ui.canMerge ? 'merge' : ui.isConference ? 'people' : many ? 'swap' : 'record';
  const canRecord = active || recording;
  const recordBtn = btn('recordRing', 'Record', record, {
    on: recording, disabled: !canRecord, read: recording ? 'Stop recording' : 'Record this call',
    color: recording ? DARK.red : undefined, under: recording ? <Elapsed since={recStart} style={{fontSize: 14, fontWeight: '400'}} /> : undefined,
  });
  const menu: SheetAction[] = [
    {label: 'Add Call', icon: 'addCall', disabled: !active, onPress: () => void Native.openKeypad().catch(quiet)},
    ...(middle === 'resume' ? [] : [{label: held ? 'Resume' : 'Hold', icon: 'pauseFill' as const, disabled: !ui.canHold, onPress: hold}]),
    ...(ui.canMerge && ui.callCount > 1 ? [{label: 'Swap Calls', icon: 'swap' as const, onPress: swap}] : []),
    ...(middle !== 'people' && ui.isConference ? [{label: 'People', icon: 'people' as const, onPress: () => setPeople(true)}] : []),
    ...(middle === 'record' ? [] : [{label: recording ? 'Stop Recording' : 'Record', icon: 'recordRing' as const, disabled: !canRecord, onPress: record}]),
    {label: 'Call Note', icon: 'note', onPress: () => setNoteOpen(true)},
  ];
  const controls = (
    <View style={{flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', width: sizes.place * 3}}>
      {btn(routeIcon(audioRoute), hasExtraRoutes ? 'Audio' : 'Speaker', speaker, {on: speakerOn})}
      {middle === 'resume'
        ? btn('pauseFill', 'Resume', hold, {on: true, disabled: !ui.canHold})
        : middle === 'merge'
          ? btn('merge', 'Merge', merge)
          : middle === 'people'
            ? btn('people', 'People', () => setPeople(true))
            : middle === 'swap'
              ? btn('swap', 'Swap', swap)
              : recordBtn}
      {btn(mutedOn ? 'micOffFill' : 'micFill', 'Mute', toggleMute, {on: mutedOn})}
      {btn('dots', 'More', () => setMore(true))}
      <View style={{width: sizes.place, alignItems: 'center', marginVertical: sizes.air}}>
        <RoundBtn icon="endFill" label="End" tone="red" size={sizes.circle} signSize={0.5} iconColor={ON} captionColor={INK} captionSize={14} onPress={() => endCall()} />
      </View>
      {btn('grid', 'Keypad', () => setPad(true))}
    </View>
  );

  const keySize = sizes.key;
  const keypad = (
    <View style={{alignItems: 'center', marginBottom: 10}}>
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
              <View style={{width: keySize, height: keySize, borderRadius: keySize / 2, backgroundColor: CALL.glassPlain, boxShadow: CALL.lift, alignItems: 'center', justifyContent: 'center'}}>
                <Text style={{color: INK, fontSize: keySize * (d === '*' ? 0.56 : 0.42), lineHeight: keySize * 0.5, marginTop: d === '*' ? keySize * 0.1 : 0}}>{d}</Text>
                {d === '*' || d === '#' ? null : <Text style={{color: INK, fontSize: 11, fontWeight: '600', letterSpacing: 1.8, lineHeight: 15, minHeight: 15, marginLeft: 1.8}}>{KEY_LETTERS[d]}</Text>}
              </View>
            </Tap>
          ))}
        </View>
      ))}
    </View>
  );

  const words = (
    <Words ui={ui} line={line} large={sizes.side || sizes.low ? 28 : 34}>
      {recording || (hasExtraRoutes && audioRoute !== ROUTE.EARPIECE) || ui.heldLabel ? (
        <View style={{flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 8}}>
          {recording ? <Capsule dot={DARK.red}><Text style={capText}>Recording</Text></Capsule> : null}
          {hasExtraRoutes && audioRoute !== ROUTE.EARPIECE ? (
            <Capsule>
              <Icon name={routeIcon(audioRoute)} size={14} color={INK} />
              <Text style={[capText, {marginLeft: 6}]}>{routeName(audioRoute)}</Text>
            </Capsule>
          ) : null}
          {ui.heldLabel ? (
            <Tap accessibilityRole="button" accessibilityLabel={`${ui.heldLabel}, on hold. Swap`} onPress={swap} scaleTo={0.96}>
              <Capsule dot={AMBER}><Text style={capText} numberOfLines={1}>{`${ui.heldLabel} · On Hold`}</Text></Capsule>
            </Tap>
          ) : null}
        </View>
      ) : null}
    </Words>
  );
  return (
    <View {...up} style={{flex: 1, flexDirection: sizes.side ? 'row' : 'column'}}>
      <View style={{flex: 1, alignItems: 'center', justifyContent: sizes.side ? 'center' : 'flex-start', paddingTop: sizes.side ? 0 : sizes.low ? 8 : 24}}>
        {pad && digits ? (
          <View style={{alignItems: 'center', alignSelf: 'stretch', paddingHorizontal: 24}}>
            {line}
            <Text style={{color: INK, fontSize: 36, fontWeight: '400', textAlign: 'center', letterSpacing: 0.5, marginTop: 2}} numberOfLines={1} ellipsizeMode="head" accessibilityLabel={`Typed ${digits}`}>{digits}</Text>
          </View>
        ) : (
          words
        )}
        {pad ? null : (
          <View style={sizes.side ? {flexShrink: 1, marginTop: 12} : {flex: 1, justifyContent: 'center', paddingVertical: 12}}>
            <Face ui={ui} size={sizes.face} waits={waits} />
          </View>
        )}
      </View>
      {pad ? (
        <View key="keypad" style={{alignItems: 'center', justifyContent: 'center', paddingBottom: sizes.keyFoot, flex: sizes.side ? 1 : undefined}}>
          {keypad}
          {/* End call in the middle, Hide on the right to get back to the call buttons. */}
          <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'center', width: 3 * (keySize + 2 * sizes.keyAir)}}>
            <View style={{flex: 1}} />
            <RoundBtn icon="endFill" label="End" tone="red" caption={false} size={sizes.end} signSize={0.5} iconColor={ON} onPress={() => endCall()} />
            <View style={{flex: 1, alignItems: 'center'}}>
              <Tap accessibilityRole="button" accessibilityLabel="Hide keypad" onPress={() => setPad(false)} hitSlop={16} style={{paddingVertical: 14, paddingHorizontal: 12}}>
                <Text style={{color: INK, fontSize: 17, fontWeight: '500'}}>Hide</Text>
              </Tap>
            </View>
          </View>
        </View>
      ) : (
        <View key="buttons" style={{flex: sizes.side ? 1 : undefined, alignItems: 'center', justifyContent: 'center', paddingBottom: sizes.foot}}>{controls}</View>
      )}

      {/* It grows out of its button. */}
      <DropMenu visible={more} onClose={() => setMore(false)} actions={menu} side={sizes.side ? 'right' : 'left'} foot={foot + sizes.foot + sizes.air + sizes.circle + 34} />

      <Sheet visible={noteOpen} onClose={() => { saveNote(); setNoteOpen(false); }} title="Call Note">
        <TextInput
          value={noteText}
          onChangeText={setNoteText}
          placeholder="Write a note about this call…"
          placeholderTextColor={DIM}
          multiline
          maxLength={500}
          autoFocus
          style={{color: INK, fontSize: 17, minHeight: 130, textAlignVertical: 'top', padding: 18, borderRadius: 26, backgroundColor: CALL.sheetCard, marginTop: 6}}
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
      <Sheet visible={people} onClose={() => setPeople(false)} title="Conference Call">
        <Group style={{marginHorizontal: 0, marginTop: 6}}>
          {ui.participants.map(p => (
            <View key={p.key} style={{flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingLeft: 16, paddingRight: 12, gap: 8}}>
              <Avatar name={p.label} size={40} />
              <Text style={{color: INK, flex: 1, fontSize: 17, marginLeft: 4}} numberOfLines={1}>{p.label ?? 'Participant'}</Text>
              {p.canSplit ? <Button size="small" kind="gray" label="Private" onPress={() => void Native.splitParticipant(p.key).catch(quiet)} /> : null}
              {p.canDrop ? <Button size="small" kind="destructive" label="Remove" onPress={() => void Native.dropParticipant(p.key).catch(quiet)} /> : null}
            </View>
          ))}
        </Group>
        <Button kind="destructive" label="End Call for Everyone" onPress={() => { setPeople(false); endCall(); }} style={{marginTop: 10}} />
      </Sheet>
    </View>
  );
}
