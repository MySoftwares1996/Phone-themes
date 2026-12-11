import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit, type CallAudio, type CallInfo } from '../../modules/launcher-kit';
import { Glass } from '../components/Glass';
import { Keypad } from './Keypad';
import { avatarColor, formatDuration, initials, useTicker } from './useCalls';
import { useTheme, useThemedStyles } from '../theme/ThemeContext';
import type { LauncherTheme } from '../theme/themes';

type IconName = ComponentProps<typeof Ionicons>['name'];

const STATE_TEXT: Record<CallInfo['state'], string> = {
  dialing: 'calling…',
  ringing: 'incoming call',
  active: '',
  holding: 'on hold',
  ended: 'call ended',
  selectSim: 'choose a SIM…',
};

/** The iOS 26-style call screen: caller, status, the round glass controls and the end button. */
export function CallScreen({ calls, audio, onHide }: { calls: CallInfo[]; audio: CallAudio; onHide: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const styles = useThemedStyles(makeStyles);
  const { colors: pal, style: look } = useTheme();
  const [keypad, setKeypad] = useState(false);
  const [typed, setTyped] = useState('');

  // The ringing call comes first, then the live one.
  const call = calls.find((c) => c.state === 'ringing') ?? calls.find((c) => c.state !== 'holding') ?? calls[0];
  const other = calls.find((c) => c !== call && c.state !== 'ended');
  const now = useTicker(call?.state === 'active');
  if (!call) return null;

  const title = call.name || call.number || 'Unknown';
  const status =
    call.state === 'active' && call.connectedAt
      ? formatDuration((now - call.connectedAt) / 1000)
      : STATE_TEXT[call.state];
  const ringing = call.state === 'ringing';
  const button = Math.min(84, (width - 80) / 3.6);

  const controls: { icon: IconName; label: string; active: boolean; onPress: () => void; disabled?: boolean }[] = [
    {
      icon: audio.muted ? 'mic-off' : 'mic-off-outline',
      label: 'mute',
      active: audio.muted,
      onPress: () => LauncherKit?.setCallMuted(!audio.muted),
    },
    { icon: 'keypad', label: 'keypad', active: keypad, onPress: () => setKeypad((k) => !k) },
    {
      icon: 'volume-high',
      label: 'speaker',
      active: audio.speaker,
      onPress: () => LauncherKit?.setCallSpeaker(!audio.speaker),
    },
    {
      icon: 'pause',
      label: call.state === 'holding' ? 'resume' : 'hold',
      active: call.state === 'holding',
      onPress: () => LauncherKit?.holdCall(call.id, call.state !== 'holding'),
      disabled: !call.canHold,
    },
    { icon: 'people', label: 'contacts', active: false, onPress: onHide },
  ];

  return (
    <View style={[styles.fill, { paddingTop: insets.top + 36, paddingBottom: insets.bottom + 28 }]}>
      {other && (
        <Glass radius={18} style={styles.otherCall}>
          <Text style={styles.otherText} numberOfLines={1}>
            {other.name || other.number} · {STATE_TEXT[other.state] || 'active'}
          </Text>
        </Glass>
      )}

      <View style={styles.header}>
        {!keypad && (
          <View style={[styles.avatar, { backgroundColor: avatarColor(title) }]}>
            <Text style={styles.avatarText}>{call.name ? initials(call.name) : '#'}</Text>
          </View>
        )}
        <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit>
          {keypad && typed ? typed : title}
        </Text>
        <Text style={styles.status}>{keypad && typed ? title : status || (call.name ? call.number : '')}</Text>
      </View>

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
                {c.active ? (
                  <View style={[styles.round, styles.roundActive, { width: button, height: button }]}>
                    <Ionicons name={c.icon} size={button * 0.4} color={look === 'soft' ? pal.onAccent : '#1C1C1E'} />
                  </View>
                ) : (
                  <Glass radius={button / 2} style={[styles.round, { width: button, height: button }]}>
                    <Ionicons name={c.icon} size={button * 0.4} color={pal.text} />
                  </Glass>
                )}
                <Text style={styles.controlLabel}>{c.label}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>

      {ringing ? (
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
            label="Accept"
            size={button}
            onPress={() => LauncherKit?.answerCall(call.id)}
          />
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
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.control, pressed && styles.dim]}
    >
      <View style={[styles.round, { width: size, height: size, borderRadius: size / 2, backgroundColor: color }]}>
        <Ionicons
          name={icon}
          size={size * 0.42}
          color="#FFFFFF"
          style={rotate ? { transform: [{ rotate: '135deg' }] } : undefined}
        />
      </View>
      <Text style={styles.controlLabel}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = ({ colors: pal, style }: LauncherTheme) =>
  StyleSheet.create({
  fill: { flex: 1, alignItems: 'center' },
  header: { alignItems: 'center', paddingHorizontal: 28, gap: 6 },
  avatar: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  avatarText: { color: '#FFFFFF', fontSize: 38, fontWeight: '600' },
  name: { color: pal.text, fontSize: 34, fontWeight: '500', textAlign: 'center' },
  status: { color: pal.textMuted, fontSize: 18, fontVariant: ['tabular-nums'] },
  middle: { flex: 1, justifyContent: 'center' },
  controls: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 40, rowGap: 22, justifyContent: 'center' },
  control: { alignItems: 'center', gap: 8 },
  round: { alignItems: 'center', justifyContent: 'center' },
  roundActive: { backgroundColor: style === 'soft' ? pal.accent : '#FFFFFF', borderRadius: 999 },
  controlLabel: { color: pal.text, fontSize: 13, fontWeight: '500' },
  dim: { opacity: 0.45 },
  answerRow: { flexDirection: 'row', justifyContent: 'space-between', alignSelf: 'stretch', paddingHorizontal: 48 },
  endRow: { alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch' },
  hideKeypad: { position: 'absolute', right: 48, top: 22 },
  hideKeypadText: { color: pal.text, fontSize: 17 },
  otherCall: { position: 'absolute', top: 44, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 8 },
  otherText: { color: pal.text, fontSize: 14 },
});
