import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LauncherKit, type CallInfo } from '../../modules/launcher-kit';
import { openDefaultAppsSettings } from '../phoneApp';

const POLL_MS = 400;
/** Android opens the call screen as the call is announced: wait this long for it before closing an empty screen. */
const WAIT_FOR_CALL_MS = 2000;

const STATE: Record<CallInfo['state'], string> = {
  dialing: 'Calling…',
  ringing: 'Incoming call',
  active: 'On call',
  holding: 'On hold',
  ended: 'Call ended',
  selectSim: 'Waiting for a SIM…',
};

/** The call to show: a ringing one first, then the one being talked on, then any other that is not over. */
export function pickCall(calls: CallInfo[]): CallInfo | null {
  const live = calls.filter((c) => c.state !== 'ended' && !c.parentId);
  return live.find((c) => c.state === 'ringing') ?? live.find((c) => c.state === 'active') ?? live[0] ?? null;
}

const readCalls = () => {
  try {
    return LauncherKit?.getCalls() ?? [];
  } catch {
    return [];
  }
};

/**
 * Not a dialer: the theme has none. An installed app from before its removal can still be Android's default phone
 * app, and then Android gives every call to it and to no other app. Until another phone app is chosen, this bare
 * screen keeps calls answerable. With no call it closes at once.
 */
export function FallbackCallScreen({ call: openedForCall }: { call?: boolean }) {
  const [calls, setCalls] = useState(readCalls);
  const [speaker, setSpeaker] = useState(false);
  const had = useRef(false);
  const current = pickCall(calls);

  useEffect(() => {
    const opened = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = () => {
      const now = readCalls();
      setCalls(now);
      if (pickCall(now)) had.current = true;
      else if (had.current || !openedForCall || Date.now() - opened >= WAIT_FOR_CALL_MS) {
        LauncherKit?.finishDialer();
        // The screen may stay alive in the background: be ready for the next call.
        had.current = false;
      }
      timer = setTimeout(look, POLL_MS);
    };
    timer = setTimeout(look, 0);
    return () => clearTimeout(timer);
  }, [openedForCall]);

  if (!current) return <View style={styles.screen} />;
  const ringing = current.state === 'ringing';
  return (
    <View style={styles.screen}>
      <View style={styles.top}>
        <Text style={styles.state}>{STATE[current.state]}</Text>
        <Text style={styles.name} numberOfLines={2}>
          {current.name || current.number || 'Unknown'}
        </Text>
        {!!current.name && <Text style={styles.state}>{current.number}</Text>}
      </View>
      <View style={styles.row}>
        <Round icon="call-end" label={ringing ? 'Decline' : 'End call'} color="#D93025" onPress={() => LauncherKit?.endCall(current.id)} />
        {ringing ? (
          <Round icon="call" label="Answer" color="#1E8E3E" onPress={() => LauncherKit?.answerCall(current.id)} />
        ) : (
          <Round
            icon="volume-up"
            label={speaker ? 'Speaker on' : 'Speaker off'}
            color={speaker ? '#3F5C8F' : '#3C4043'}
            onPress={() => {
              LauncherKit?.setCallSpeaker(!speaker);
              setSpeaker(!speaker);
            }}
          />
        )}
      </View>
      {!ringing && (
        <Pressable accessibilityRole="button" onPress={openDefaultAppsSettings} style={styles.link}>
          <Text style={styles.linkText}>Choose another Phone app</Text>
        </Pressable>
      )}
    </View>
  );
}

type RoundProps = { icon: 'call' | 'call-end' | 'volume-up'; label: string; color: string; onPress: () => void };

function Round({ icon, label, color, onPress }: RoundProps) {
  return (
    <View style={styles.cell}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={({ pressed }) => [styles.round, { backgroundColor: color }, pressed && styles.pressed]}
      >
        <MaterialIcons name={icon} size={34} color="#FFFFFF" />
      </Pressable>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#101418', justifyContent: 'space-between', paddingTop: 96, paddingBottom: 72 },
  top: { alignItems: 'center', gap: 10, paddingHorizontal: 24 },
  state: { color: '#C4C7C5', fontSize: 16 },
  name: { color: '#FFFFFF', fontSize: 32, textAlign: 'center' },
  row: { flexDirection: 'row', justifyContent: 'space-evenly' },
  cell: { alignItems: 'center', gap: 10 },
  round: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  label: { color: '#FFFFFF', fontSize: 14 },
  link: { alignSelf: 'center', minHeight: 48, justifyContent: 'center' },
  linkText: { color: '#A8C7FA', fontSize: 15, fontWeight: '600' },
});
