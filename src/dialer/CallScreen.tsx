import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit, type AudioRoute, type CallAudio, type CallInfo } from '../../modules/launcher-kit';
import { GlassCircle, GlassPane } from './glass';
import { Keypad } from './Keypad';
import { formatDuration, useTicker } from './useCalls';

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

function routeName(route: AudioRoute, audio: CallAudio) {
  if (route === 'earpiece') return 'Phone';
  if (route === 'speaker') return 'Speaker';
  if (route === 'wired') return 'Wired headset';
  return audio.bluetoothName || 'Bluetooth earbuds';
}

/** The iPhone-style call screen: caller, status, the round glass controls and the end button. */
export function CallScreen({
  calls,
  audio,
  onHide,
}: {
  calls: CallInfo[];
  audio: CallAudio;
  /** Back to the Phone app, optionally on its keypad (add a call) or contacts tab. */
  onHide: (to?: 'keypad' | 'contacts') => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [keypad, setKeypad] = useState(false);
  const [typed, setTyped] = useState('');
  const [picker, setPicker] = useState(false);

  // People inside a conference are listed under it; the calls themselves are the top-level ones.
  const top = calls.filter((c) => !c.parentId);
  // The ringing call comes first, then the live one.
  const call = top.find((c) => c.state === 'ringing') ?? top.find((c) => c.state !== 'holding') ?? top[0];
  const other = top.find((c) => c !== call && c.state !== 'ended');
  const people = call ? calls.filter((c) => c.parentId === call.id && c.state !== 'ended') : [];
  const now = useTicker(call?.state === 'active');
  if (!call) return null;

  const title = call.conference ? 'Conference call' : call.name || call.number || 'Unknown';
  const timer =
    call.state === 'active' && call.connectedAt ? formatDuration((now - call.connectedAt) / 1000) : STATE_TEXT[call.state];
  const status = call.conference && people.length ? `${people.length + 1} people · ${timer}` : timer;
  const ringing = call.state === 'ringing';
  const button = Math.min(84, (width - 80) / 3.6);

  // With earbuds or a wired headset connected the speaker button becomes an audio button that offers every
  // place the sound can go; without them it stays a simple speaker switch.
  const routes = audio.routes ?? [];
  const canChoose = !!LauncherKit?.setCallAudioRoute && routes.some((r) => r === 'bluetooth' || r === 'wired');
  const route: AudioRoute = audio.route ?? (audio.speaker ? 'speaker' : audio.bluetooth ? 'bluetooth' : 'earpiece');
  const audioControl = canChoose
    ? {
        icon: ROUTE_ICON[route],
        label: route === 'speaker' || route === 'earpiece' ? 'audio' : routeName(route, audio),
        active: route !== 'earpiece',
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
    {
      icon: audio.muted ? 'mic-off' : 'mic-off-outline',
      label: 'mute',
      active: audio.muted,
      onPress: () => LauncherKit?.setCallMuted(!audio.muted),
    },
    { icon: 'keypad', label: 'keypad', active: keypad, onPress: () => setKeypad((k) => !k) },
    audioControl,
    {
      icon: 'pause',
      label: call.state === 'holding' ? 'resume' : 'hold',
      active: call.state === 'holding',
      onPress: () => LauncherKit?.holdCall(call.id, call.state !== 'holding'),
      disabled: !call.canHold,
    },
    canMerge
      ? { icon: 'git-merge', label: 'merge calls', active: false, onPress: () => LauncherKit?.mergeCalls?.(call.id) }
      : { icon: 'person-add', label: 'add call', active: false, onPress: () => onHide('keypad') },
    { icon: 'people', label: 'contacts', active: false, onPress: () => onHide('contacts') },
  ];

  return (
    <View style={[styles.fill, { paddingTop: insets.top + 36, paddingBottom: insets.bottom + 28 }]}>
      {other && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Swap calls"
          disabled={other.state !== 'holding'}
          onPress={() => LauncherKit?.holdCall(other.id, false)}
          style={styles.otherCall}
        >
          <Text style={styles.otherText} numberOfLines={1}>
            {other.name || other.number} · {STATE_TEXT[other.state] || 'active'}
            {other.state === 'holding' ? '  ·  tap to swap' : ''}
          </Text>
        </Pressable>
      )}

      <View style={[styles.header, other && { marginTop: 52 }]}>
        <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit>
          {keypad && typed ? typed : title}
        </Text>
        <Text style={styles.status}>{keypad && typed ? title : status || (call.name ? call.number : '')}</Text>
      </View>

      {audio.muted && !ringing && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="You are muted. Tap to unmute"
          onPress={() => LauncherKit?.setCallMuted(false)}
          style={styles.mutedBanner}
        >
          <Ionicons name="mic-off" size={16} color="#FFFFFF" />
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
          <Ionicons name="pause" size={16} color="#1C1C1E" />
          <Text style={[styles.mutedText, { color: '#1C1C1E' }]}>On hold · tap to resume</Text>
        </Pressable>
      )}
      {call.remoteHeld && call.state === 'active' && (
        <View style={[styles.mutedBanner, styles.holdBanner]}>
          <Ionicons name="pause-circle" size={16} color="#1C1C1E" />
          <Text style={[styles.mutedText, { color: '#1C1C1E' }]}>They put you on hold</Text>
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
          <View style={[styles.controls, { width: button * 3 + 40 * 2 }]}>
            {controls.map((c) => (
              <Pressable
                key={c.label}
                accessibilityRole="button"
                accessibilityLabel={c.label}
                accessibilityState={{ selected: c.active, disabled: c.disabled }}
                disabled={c.disabled}
                onPress={c.onPress}
                style={({ pressed }) => [styles.control, { width: button }, (pressed || c.disabled) && styles.dim]}
              >
                <GlassCircle size={button} tint={c.active ? '#FFFFFF' : undefined}>
                  <Ionicons name={c.icon} size={button * 0.4} color={c.active ? '#1C1C1E' : '#FFFFFF'} />
                </GlassCircle>
                <Text style={styles.controlLabel}>{c.label}</Text>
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
                <Ionicons name={ROUTE_ICON[r]} size={22} color="#FFFFFF" />
                <Text style={styles.pickerText}>{routeName(r, audio)}</Text>
                {r === route && <Ionicons name="checkmark" size={22} color="#0A84FF" />}
              </Pressable>
            ))}
          </GlassPane>
        </View>
      )}

      {ringing ? (
        <View style={styles.ringingBottom}>
        {other && (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              LauncherKit?.endCall(other.id);
              setTimeout(() => LauncherKit?.answerCall(call.id), 450);
            }}
            style={styles.endAccept}
          >
            <Text style={styles.endAcceptText}>End current call & accept</Text>
          </Pressable>
        )}
        <View style={styles.answerRow}>
          <RoundAction
            color="#FF3B30"
            icon="call"
            rotate
            label="Decline"
            size={button}
            onPress={() => LauncherKit?.endCall(call.id)}
          />
          <RoundAction
            color="#34C759"
            icon="call"
            label={other ? 'Hold & accept' : 'Accept'}
            size={button}
            onPress={() => LauncherKit?.answerCall(call.id)}
          />
        </View>
        </View>
      ) : (
        <View style={styles.endRow}>
          {keypad && (
            <Pressable onPress={() => setKeypad(false)} style={styles.hideKeypad} accessibilityRole="button">
              <Text style={styles.hideKeypadText}>Hide</Text>
            </Pressable>
          )}
          <RoundAction
            color="#FF3B30"
            icon="call"
            rotate
            label="End call"
            size={button}
            onPress={() => LauncherKit?.endCall(call.id)}
          />
        </View>
      )}
    </View>
  );
}

function RoundAction({
  color,
  icon,
  label,
  size,
  rotate,
  onPress,
}: {
  color: string;
  icon: IconName;
  label: string;
  size: number;
  rotate?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.control, pressed && styles.dim]}
    >
      <GlassCircle size={size} tint={color}>
        <Ionicons
          name={icon}
          size={size * 0.42}
          color="#FFFFFF"
          style={rotate ? { transform: [{ rotate: '135deg' }] } : undefined}
        />
      </GlassCircle>
      <Text style={styles.controlLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignItems: 'center' },
  header: { alignItems: 'center', paddingHorizontal: 28, gap: 6 },
  avatar: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  avatarText: { color: '#FFFFFF', fontSize: 38, fontWeight: '600' },
  name: { color: '#FFFFFF', fontSize: 34, fontWeight: '300', textAlign: 'center' },
  status: { color: 'rgba(255,255,255,0.7)', fontSize: 18, fontVariant: ['tabular-nums'] },
  middle: { flex: 1, justifyContent: 'center' },
  controls: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 40, rowGap: 22, justifyContent: 'center' },
  control: { alignItems: 'center', gap: 8 },
  round: { alignItems: 'center', justifyContent: 'center' },
  roundActive: { backgroundColor: '#FFFFFF', borderRadius: 999 },
  roundDark: { backgroundColor: '#333333' },
  controlLabel: { color: '#FFFFFF', fontSize: 13, fontWeight: '500' },
  dim: { opacity: 0.45 },
  answerRow: { flexDirection: 'row', justifyContent: 'space-between', alignSelf: 'stretch', paddingHorizontal: 48 },
  ringingBottom: { alignSelf: 'stretch', gap: 6 },
  endAccept: { alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 16 },
  endAcceptText: { color: 'rgba(255,255,255,0.75)', fontSize: 15, fontWeight: '500' },
  mutedBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'center', marginTop: 14, paddingVertical: 9, paddingHorizontal: 14, borderRadius: 18, backgroundColor: '#FF453A' },
  holdBanner: { backgroundColor: '#FF9F0A' },
  mutedText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  people: { alignSelf: 'stretch', marginTop: 14, marginHorizontal: 28, paddingVertical: 4 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 16, paddingVertical: 10 },
  personName: { flex: 1, color: '#FFFFFF', fontSize: 16 },
  personAction: { color: '#0A84FF', fontSize: 14, fontWeight: '600' },
  endRow: { alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch' },
  hideKeypad: { position: 'absolute', right: 48, top: 22 },
  hideKeypadText: { color: '#FFFFFF', fontSize: 17 },
  otherCall: { position: 'absolute', top: 44, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.4)' },
  otherText: { color: '#FFFFFF', fontSize: 14 },
  pickerLayer: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.45)' },
  picker: { width: '86%', paddingVertical: 8 },
  pickerTitle: { color: 'rgba(255,255,255,0.6)', fontSize: 13, fontWeight: '600', paddingHorizontal: 20, paddingTop: 10, paddingBottom: 6 },
  pickerRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 14 },
  pickerText: { flex: 1, color: '#FFFFFF', fontSize: 17 },
});
