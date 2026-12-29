import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState, type ComponentProps } from 'react';
import { Pressable as Plain, StyleSheet, View } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { useCallState } from '../dialer/calls';
import { CALL_STATE, Native, quiet, ROUTE } from '../dialer/native';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';

/** The call that is going on: who, how long, and the few buttons one needs without going back to it. */
export function useOngoingCall() {
  const { ui, audio } = useCallState();
  const live = !!ui && ui.state !== CALL_STATE.RINGING && ui.state !== CALL_STATE.DISCONNECTED;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!live) return;
    const tick = () => setNow(Date.now());
    // At once too: the clock read when this screen was drawn can be hours old.
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [live]);
  if (!ui || !live) return null;
  const seconds = ui.connectTimeMs > 0 ? Math.max(0, Math.floor((now - ui.connectTimeMs) / 1000)) : 0;
  return {
    who: ui.name || ui.number || 'Unknown number',
    time:
      ui.state === CALL_STATE.HOLDING
        ? 'On hold'
        : ui.connectTimeMs > 0
          ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
          : 'Calling…',
    muted: !!audio?.muted,
    speaker: audio?.route === ROUTE.SPEAKER,
  };
}

type Call = NonNullable<ReturnType<typeof useOngoingCall>>;

const open = () => void Native.openInCall().catch(quiet);

function Wave() {
  return (
    <View style={styles.wave}>
      {[6, 12, 16, 9, 13, 7].map((height, i) => (
        <View key={i} style={[styles.bar, { height }]} />
      ))}
    </View>
  );
}

function Round({ label, icon, on, red, onPress }: { label: string; icon: ComponentProps<typeof Ionicons>['name']; on?: boolean; red?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!on }} onPress={onPress} style={[styles.round, on && styles.roundOn, red && styles.red]}>
      <Ionicons name={icon} size={21} color={on ? '#000' : '#fff'} style={red ? styles.down : undefined} />
    </Pressable>
  );
}

/** Mute, speaker, keypad and end. */
export function CallButtons({ call }: { call: Call }) {
  return (
    <View style={styles.buttons}>
      <Round label="Mute call" icon={call.muted ? 'mic-off' : 'mic'} on={call.muted} onPress={() => void Native.setMuted(!call.muted).catch(quiet)} />
      <Round label="Speaker" icon="volume-high" on={call.speaker} onPress={() => void Native.setRoute(call.speaker ? ROUTE.EARPIECE : ROUTE.SPEAKER).catch(quiet)} />
      <Round label="Keypad" icon="keypad" onPress={() => void Native.openKeypad().catch(quiet)} />
      <Round label="End call" icon="call" red onPress={() => void Native.hangUp().catch(quiet)} />
    </View>
  );
}

/**
 * The black pill at the top of the home screen while a call is going on: tap to go back to it, touch and hold for
 * its buttons. An app with the native pill (over every screen, this one too) says so, and then this one is only its room.
 */
export function CallIsland() {
  const call = useOngoingCall();
  const [wide, setWide] = useState(false);
  // It stands in the status bar itself: neither a second pill nor room for one is needed.
  if (!call || LauncherKit?.callInBar?.()) return null;
  // The native pill lies over this screen: leave its room, so that it covers no widget.
  if (LauncherKit?.callIslandShowing?.()) return <View testID="pill-room" style={styles.room} />;
  if (!wide) {
    return (
      <View style={styles.holder}>
        <Plain accessibilityRole="button" accessibilityLabel={`Ongoing call with ${call.who}, ${call.time}. Return to the call`} accessibilityHint="Touch and hold for the call's buttons" onPress={open} onLongPress={() => setWide(true)} style={styles.pill}>
          <Ionicons name="call" size={14} color={GREEN} />
          <Text style={styles.time}>{call.time}</Text>
          <Wave />
        </Plain>
      </View>
    );
  }
  return (
    <View style={styles.holder}>
      <View style={styles.island}>
        <View style={styles.head}>
          <Plain accessibilityRole="button" accessibilityLabel="Return to the call" onPress={open} style={styles.words}>
            <Text style={styles.who} numberOfLines={1}>{call.who}</Text>
            <Text style={styles.time}>{call.time}</Text>
          </Plain>
          <Wave />
          <Pressable accessibilityRole="button" accessibilityLabel="Close call buttons" onPress={() => setWide(false)} hitSlop={10}>
            <Ionicons name="chevron-up" size={20} color="#fff" />
          </Pressable>
        </View>
        <CallButtons call={call} />
      </View>
    </View>
  );
}

const GREEN = '#30D158';

const styles = StyleSheet.create({
  holder: { paddingHorizontal: 8, marginTop: 4, marginBottom: 6, alignItems: 'center' },
  room: { height: 40 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 34, paddingHorizontal: 16, borderRadius: 17, backgroundColor: '#000' },
  time: { color: GREEN, fontSize: 13, fontWeight: '700' },
  wave: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  bar: { width: 2.5, borderRadius: 2, backgroundColor: GREEN },
  island: { alignSelf: 'stretch', padding: 16, gap: 14, borderRadius: 40, backgroundColor: '#000' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 6 },
  words: { flex: 1 },
  who: { color: '#fff', fontSize: 16, fontWeight: '700' },
  buttons: { flexDirection: 'row', justifyContent: 'space-evenly' },
  round: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' },
  roundOn: { backgroundColor: '#fff' },
  red: { backgroundColor: '#FF453A' },
  down: { transform: [{ rotate: '135deg' }] },
});
