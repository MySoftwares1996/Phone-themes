import { StyleSheet, View } from 'react-native';

import { CallButtons, useOngoingCall } from '../components/CallIsland';
import { EDGE } from '../components/editParts';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';
import { Native, quiet } from '../dialer/native';

/** The call that rings or goes on as a card of liquid glass at the top of the Notification Center. */
export function CallCard() {
  const call = useOngoingCall();
  if (!call) return null;
  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" accessibilityLabel={call.ringing ? `Incoming call from ${call.who}. Open the call` : `Return to the call with ${call.who}`} onPress={() => void Native.openInCall().catch(quiet)}>
        <Text style={styles.state}>{call.ringing ? '● Incoming call' : `● Ongoing call · ${call.time}`}</Text>
        <Text style={styles.who} numberOfLines={1}>{call.who}</Text>
      </Pressable>
      <CallButtons call={call} />
    </View>
  );
}

const styles = StyleSheet.create({
  // Dark glass: the page behind is light, and the buttons' words and pictures are white.
  card: { padding: 16, gap: 12, borderRadius: 30, backgroundColor: 'rgba(22,26,44,0.82)', boxShadow: EDGE },
  state: { color: '#7DFFA0', fontSize: 13, fontWeight: '700' },
  who: { color: '#fff', fontSize: 17, fontWeight: '700', marginTop: 2 },
});
