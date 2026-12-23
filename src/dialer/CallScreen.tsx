import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit, type AudioRoute, type CallAudio, type CallInfo, type SimCard } from '../../modules/launcher-kit';
import { Avatar, CallButton, GlassCircle, GlassPane, useBackdropTint } from './glass';
import { Keypad } from './Keypad';
import { keyOf, useTopInset, type Person } from './people';
import { avatarColor, formatDuration, useTicker } from './useCalls';
import { ink, themed } from '../pixel/md';

type IconName = ComponentProps<typeof Ionicons>['name'];

const STATE_TEXT: Record<CallInfo['state'], string> = {
  dialing: 'calling…',
  ringing: 'incoming call',
  active: '',
  holding: 'on hold',
  ended: 'call ended',
  selectSim: 'choose a SIM…',
};

const ROUTE_ICON: Record<AudioRoute, IconName> = {
  earpiece: 'phone-portrait',
  speaker: 'volume-high',
  bluetooth: 'bluetooth',
  wired: 'headset',
};

const REMIND = [
  { minutes: 15, label: 'In 15 minutes' },
  { minutes: 60, label: 'In 1 hour' },
  { minutes: 180, label: 'In 3 hours' },
];

function routeName(route: AudioRoute, audio: CallAudio) {
  if (route === 'earpiece') return 'Phone';
  if (route === 'speaker') return 'Speaker';
  if (route === 'wired') return 'Wired headset';
  return audio.bluetoothName || 'Bluetooth earbuds';
}

/**
 * The call screen: the caller's picture on their own colour, who and how long, where the sound goes, six round
 * glass controls and the end button. An incoming call offers Remind me, Decline and Accept.
 */
/**
 * Ends one call, then answers the other as soon as the first is really gone (up to 3 s), instead of after a fixed
 * wait that was sometimes too short (the answer then failed) and sometimes longer than needed.
 */
function endThenAnswer(endId: string, answerId: string) {
  LauncherKit?.endCall(endId);
  const started = Date.now();
  const tryAnswer = () => {
    let gone = true;
    try {
      gone = !LauncherKit?.getCalls().some((c) => c.id === endId && c.state !== 'ended');
    } catch {
      // the call service is between states: answer anyway after the wait below
    }
    if (gone || Date.now() - started > 3000) {
      LauncherKit?.answerCall(answerId);
      return;
    }
    setTimeout(tryAnswer, 100);
  };
  setTimeout(tryAnswer, 100);
}

export function CallScreen({
  calls,
  audio,
  index,
  sims,
  onHide,
}: {
  calls: CallInfo[];
  audio: CallAudio;
  index: Map<string, Person>;
  sims: SimCard[];
  /** Back to the Phone app, optionally on its keypad (add a call) or contacts tab. */
  onHide: (to?: 'keypad' | 'contacts') => void;
}) {
  const topInset = useTopInset();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [keypad, setKeypad] = useState(false);
  const [typed, setTyped] = useState('');
  const [picker, setPicker] = useState(false);
  const [remind, setRemind] = useState(false);

  // People inside a conference are listed under it; the calls themselves are the top-level ones.
  const top = calls.filter((c) => !c.parentId);
  // The ringing call comes first, then the live one.
  const call = top.find((c) => c.state === 'ringing') ?? top.find((c) => c.state !== 'holding') ?? top[0];
  const other = top.find((c) => c !== call && c.state !== 'ended');
  const people = call ? calls.filter((c) => c.parentId === call.id && c.state !== 'ended') : [];
  const now = useTicker(call?.state === 'active');
  const tintName = call ? (call.conference ? 'Conference call' : call.name || call.number || 'Unknown') : null;
  useBackdropTint(tintName ? avatarColor(tintName) : null);
  if (!call) return null;

  const title = call.conference ? 'Conference call' : call.name || call.number || 'Unknown';
  const timer =
    call.state === 'active' && call.connectedAt ? formatDuration((now - call.connectedAt) / 1000) : STATE_TEXT[call.state];
  const status = call.conference && people.length ? `${people.length + 1} people · ${timer}` : timer;
  const ringing = call.state === 'ringing';
  const button = Math.min(78, (width - 100) / 3.6);

  // With earbuds or a wired headset connected the speaker button becomes an audio button that offers every
  // place the sound can go; without them it stays a simple speaker switch.
  const routes = audio.routes ?? [];
  const canChoose = !!LauncherKit?.setCallAudioRoute && routes.some((r) => r === 'bluetooth' || r === 'wired');
  const route: AudioRoute = audio.route ?? (audio.speaker ? 'speaker' : audio.bluetooth ? 'bluetooth' : 'earpiece');
  const audioControl = canChoose
    ? {
        icon: ROUTE_ICON[route],
        label: 'audio',
        active: route === 'speaker',
        onPress: () => setPicker(true),
      }
    : {
        icon: 'volume-high' as IconName,
        label: 'speaker',
        active: audio.speaker,
        onPress: () => LauncherKit?.setCallSpeaker(!audio.speaker),
      };

  // Two calls (one on hold) can be joined; a conference that can take another person offers merge too.
  const canMerge = !!LauncherKit?.mergeCalls && (call.canMerge === true || (!!other && !call.conference && other.state === 'holding'));

  const controls: { icon: IconName; label: string; active: boolean; onPress: () => void; disabled?: boolean }[] = [
    audioControl,
    {
      icon: audio.muted ? 'mic-off' : 'mic-off-outline',
      label: 'mute',
      active: audio.muted,
      onPress: () => LauncherKit?.setCallMuted(!audio.muted),
    },
    { icon: 'keypad', label: 'keypad', active: keypad, onPress: () => setKeypad((k) => !k) },
    canMerge
      ? { icon: 'git-merge', label: 'merge calls', active: false, onPress: () => LauncherKit?.mergeCalls?.(call.id) }
      : { icon: 'person-add', label: 'add call', active: false, onPress: () => onHide('keypad') },
    {
      icon: 'pause',
      label: call.state === 'holding' ? 'resume' : 'hold',
      active: call.state === 'holding',
      onPress: () => LauncherKit?.holdCall(call.id, call.state !== 'holding'),
      disabled: !call.canHold,
    },
    { icon: 'person', label: 'contacts', active: false, onPress: () => onHide('contacts') },
  ];

  const person = index.get(keyOf(call.number));
  const kind = person?.label || (call.name ? 'mobile' : '');
  const sim = sims.length > 1 && call.sim ? sims.find((s) => s.slot === call.sim) : undefined;
  const simText = sim ? `SIM ${sim.slot} · ${sim.name}` : '';
  const line = ringing
    ? [kind || call.number, simText].filter(Boolean).join(' · ')
    : [call.conference ? '' : kind, status || (call.name ? call.number : '')].filter(Boolean).join(' · ');
  const showRoute = !ringing && route !== 'earpiece';

  return (
    <View style={[styles.fill, { paddingTop: topInset + 24, paddingBottom: insets.bottom + 28 }]}>
      {other && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Swap calls"
          disabled={other.state !== 'holding'}
          onPress={() => LauncherKit?.holdCall(other.id, false)}
          style={[styles.otherCall, { top: topInset + 4 }]}
        >
          <Text style={styles.otherText} numberOfLines={1}>
            {other.name || other.number} · {STATE_TEXT[other.state] || 'active'}
            {other.state === 'holding' ? '  ·  tap to swap' : ''}
          </Text>
        </Pressable>
      )}

      <View style={[styles.header, other && { marginTop: 40 }, ringing && { marginTop: 40 }]}>
        {!keypad && <Avatar name={title} size={ringing ? 130 : 112} unknown={!call.name && !call.conference} />}
        <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit>
          {keypad && typed ? typed : title}
        </Text>
        <Text style={styles.status} numberOfLines={1}>
          {keypad && typed ? title : line}
        </Text>
        {showRoute && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Sound: ${routeName(route, audio)}`}
            onPress={audioControl.onPress}
            style={styles.routePill}
          >
            <Ionicons name={ROUTE_ICON[route]} size={14} color={ink.text} />
            <Text style={styles.routeText} numberOfLines={1}>
              {routeName(route, audio)}
            </Text>
          </Pressable>
        )}
      </View>

      {audio.muted && !ringing && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="You are muted. Tap to unmute"
          onPress={() => LauncherKit?.setCallMuted(false)}
          style={styles.mutedBanner}
        >
          <Ionicons name="mic-off" size={16} color={ink.text} />
          <Text style={styles.mutedText}>You’re muted · they can’t hear you · tap to unmute</Text>
        </Pressable>
      )}

      {call.state === 'holding' && !ringing && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Call on hold. Tap to resume"
          onPress={() => LauncherKit?.holdCall(call.id, false)}
          style={[styles.mutedBanner, styles.holdBanner]}
        >
          <Ionicons name="pause" size={16} color={ink.inverse} />
          <Text style={[styles.mutedText, { color: ink.inverse }]}>On hold · tap to resume</Text>
        </Pressable>
      )}
      {call.remoteHeld && call.state === 'active' && (
        <View style={[styles.mutedBanner, styles.holdBanner]}>
          <Ionicons name="pause-circle" size={16} color={ink.inverse} />
          <Text style={[styles.mutedText, { color: ink.inverse }]}>They put you on hold</Text>
        </View>
      )}

      {people.length > 0 && !keypad && (
        <GlassPane radius={20} style={styles.people}>
          {people.map((p) => (
            <View key={p.id} style={styles.person}>
              <Text style={styles.personName} numberOfLines={1}>
                {p.name || p.number}
              </Text>
              {!!LauncherKit?.splitCall && call.canHold && (
                <Pressable accessibilityRole="button" accessibilityLabel={`Talk privately with ${p.name || p.number}`} onPress={() => LauncherKit?.splitCall?.(p.id)} hitSlop={8}>
                  <Text style={styles.personAction}>Private</Text>
                </Pressable>
              )}
              <Pressable accessibilityRole="button" accessibilityLabel={`Drop ${p.name || p.number}`} onPress={() => LauncherKit?.endCall(p.id)} hitSlop={8}>
                <Text style={[styles.personAction, { color: '#FF453A' }]}>Drop</Text>
              </Pressable>
            </View>
          ))}
        </GlassPane>
      )}

      <View style={styles.middle}>
        {keypad ? (
          <Keypad
            size={button * 0.95}
            onKey={(k) => {
              setTyped((t) => t + k);
              LauncherKit?.sendDtmf(call.id, k);
            }}
          />
        ) : ringing ? null : (
          <View style={[styles.controls, { width: (button + 6) * 3 + 24 * 2 }]}>
            {controls.map((c) => (
              <Pressable
                key={c.label}
                accessibilityRole="button"
                accessibilityLabel={c.label}
                accessibilityState={{ selected: c.active, disabled: c.disabled }}
                disabled={c.disabled}
                onPress={c.onPress}
                style={({ pressed }) => [styles.control, { width: button + 6 }, (pressed || c.disabled) && styles.dim]}
              >
                <GlassCircle size={button} tint={c.active ? ink.text : undefined}>
                  <Ionicons name={c.icon} size={button * 0.38} color={c.active ? ink.inverse : ink.text} />
                </GlassCircle>
                <Text style={styles.controlLabel} numberOfLines={1}>
                  {c.label}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>

      {picker && (
        <View style={styles.pickerLayer}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setPicker(false)} accessibilityLabel="Close" />
          <GlassPane radius={26} style={[styles.picker, { marginBottom: insets.bottom + 120 }]}>
            <Text style={styles.pickerTitle}>Audio</Text>
            {routes.map((r) => (
              <Pressable
                key={r}
                accessibilityRole="button"
                accessibilityState={{ selected: r === route }}
                onPress={() => {
                  LauncherKit?.setCallAudioRoute?.(r);
                  setPicker(false);
                }}
                style={({ pressed }) => [styles.pickerRow, pressed && styles.dim]}
              >
                <Ionicons name={ROUTE_ICON[r]} size={22} color={ink.text} />
                <Text style={styles.pickerText}>{routeName(r, audio)}</Text>
                {r === route && <Ionicons name="checkmark" size={22} color="#3E8BFF" />}
              </Pressable>
            ))}
          </GlassPane>
        </View>
      )}

      {remind && (
        <View style={styles.pickerLayer}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setRemind(false)} accessibilityLabel="Close" />
          <GlassPane radius={26} style={[styles.picker, { marginBottom: insets.bottom + 120 }]}>
            <Text style={styles.pickerTitle}>Decline and remind me to call back</Text>
            {REMIND.map((r) => (
              <Pressable
                key={r.minutes}
                accessibilityRole="button"
                onPress={() => {
                  LauncherKit?.remindCallBack?.(call.name, call.number, r.minutes);
                  LauncherKit?.endCall(call.id);
                  setRemind(false);
                }}
                style={({ pressed }) => [styles.pickerRow, pressed && styles.dim]}
              >
                <Ionicons name="alarm-outline" size={22} color={ink.text} />
                <Text style={styles.pickerText}>{r.label}</Text>
              </Pressable>
            ))}
          </GlassPane>
        </View>
      )}

      {ringing ? (
        <View style={styles.ringingBottom}>
          <View style={styles.smallRow}>
            {!!LauncherKit?.remindCallBack && !!call.number && (
              <SmallAction icon="alarm-outline" label="Remind me" onPress={() => setRemind(true)} />
            )}
            {/* Declining with a text message waits for the owner's go-ahead (it sends an SMS). */}
            <SmallAction icon="chatbubble" label="Message" disabled />
          </View>
          {other && (
            <Pressable
              accessibilityRole="button"
              onPress={() => endThenAnswer(other.id, call.id)}
              style={styles.endAccept}
            >
              <Text style={styles.endAcceptText}>End current call & accept</Text>
            </Pressable>
          )}
          <View style={styles.answerRow}>
            <RoundAction kind="end" label="Decline" size={84} onPress={() => LauncherKit?.endCall(call.id)} />
            <RoundAction
              kind="call"
              label={other ? 'Hold & accept' : 'Accept'}
              size={84}
              onPress={() => LauncherKit?.answerCall(call.id)}
            />
          </View>
        </View>
      ) : (
        <View style={styles.endRow}>
          {keypad && (
            <Pressable onPress={() => setKeypad(false)} style={styles.hideKeypad} accessibilityRole="button" accessibilityLabel="Hide the keypad">
              <Text style={styles.hideKeypadText}>Hide</Text>
            </Pressable>
          )}
          <RoundAction kind="end" label="" size={80} onPress={() => LauncherKit?.endCall(call.id)} />
        </View>
      )}
    </View>
  );
}

function SmallAction({ icon, label, onPress, disabled }: { icon: IconName; label: string; onPress?: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.control, (pressed || disabled) && styles.dim]}
    >
      <GlassCircle size={62}>
        <Ionicons name={icon} size={24} color={ink.text} />
      </GlassCircle>
      <Text style={styles.controlLabel}>{label}</Text>
    </Pressable>
  );
}

function RoundAction({
  kind,
  label,
  size,
  onPress,
}: {
  kind: 'call' | 'end';
  label: string;
  size: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label || (kind === 'end' ? 'End call' : 'Call')}
      onPress={onPress}
      style={({ pressed }) => [styles.control, pressed && styles.dim]}
    >
      <CallButton size={size} kind={kind}>
        <Ionicons
          name="call"
          size={size * 0.44}
          color={ink.text}
          style={kind === 'end' ? { transform: [{ rotate: '135deg' }] } : undefined}
        />
      </CallButton>
      {label ? <Text style={styles.controlLabel}>{label}</Text> : null}
    </Pressable>
  );
}

const styles = themed(() => ({
  fill: { flex: 1, alignItems: 'center' },
  header: { alignItems: 'center', paddingHorizontal: 28, gap: 10, marginTop: 10 },
  name: { color: ink.text, fontSize: 32, fontWeight: '600', textAlign: 'center' },
  status: { color: ink.a(0.7), fontSize: 17, fontVariant: ['tabular-nums'], marginTop: -4 },
  routePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: ink.a(0.12),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: ink.a(0.25),
    maxWidth: 220,
  },
  routeText: { color: ink.text, fontSize: 12.5, fontWeight: '600' },
  middle: { flex: 1, justifyContent: 'center' },
  controls: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 24, rowGap: 22, justifyContent: 'center' },
  control: { alignItems: 'center', gap: 8 },
  controlLabel: { color: ink.a(0.85), fontSize: 13, fontWeight: '500' },
  dim: { opacity: 0.45 },
  answerRow: { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch', paddingHorizontal: 30 },
  ringingBottom: { alignSelf: 'stretch', gap: 30 },
  smallRow: { flexDirection: 'row', justifyContent: 'center', gap: 90 },
  endAccept: { alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 16 },
  endAcceptText: { color: ink.a(0.75), fontSize: 15, fontWeight: '500' },
  mutedBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'center', marginTop: 14, paddingVertical: 9, paddingHorizontal: 14, borderRadius: 18, backgroundColor: '#FF453A' },
  holdBanner: { backgroundColor: '#FF9F0A' },
  mutedText: { color: ink.text, fontSize: 13, fontWeight: '600' },
  people: { alignSelf: 'stretch', marginTop: 14, marginHorizontal: 28, paddingVertical: 4 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 16, paddingVertical: 10 },
  personName: { flex: 1, color: ink.text, fontSize: 16 },
  personAction: { color: '#3E8BFF', fontSize: 14, fontWeight: '600' },
  endRow: { alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch' },
  hideKeypad: { position: 'absolute', right: 48, top: 22 },
  hideKeypadText: { color: ink.text, fontSize: 17 },
  otherCall: { position: 'absolute', alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 18, backgroundColor: ink.a(0.16), borderWidth: StyleSheet.hairlineWidth, borderColor: ink.a(0.4) },
  otherText: { color: ink.text, fontSize: 14 },
  pickerLayer: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.45)' },
  picker: { width: '86%', paddingVertical: 8 },
  pickerTitle: { color: ink.a(0.6), fontSize: 13, fontWeight: '600', paddingHorizontal: 20, paddingTop: 10, paddingBottom: 6 },
  pickerRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 14 },
  pickerText: { flex: 1, color: ink.text, fontSize: 17 },
}));
