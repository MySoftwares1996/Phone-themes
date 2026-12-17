import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Animated, AppState, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { LauncherKit, type CallInfo } from '../../modules/launcher-kit';
import { avatarColors, initials } from '../dialer/useCalls';

export type Ringing =
  | { kind: 'own'; call: CallInfo }
  /** Another phone app has the call: we can only point to it. */
  | { kind: 'other' };

/**
 * A call ringing right now, checked every 0.7 s while the lock screen is up. This app's own calls (it is the
 * default phone app) come with Answer and Decline; a call in another phone app is only reported.
 */
export function useRingingCall(enabled: boolean): Ringing | null {
  const [ringing, setRinging] = useState<Ringing | null>(null);
  useEffect(() => {
    if (!enabled || !LauncherKit) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let version = -1;
    let own: CallInfo | null = null;
    let alive = true;
    const check = () => {
      if (!alive) return;
      try {
        if (AppState.currentState === 'active') {
          const v = LauncherKit!.getCallsVersion();
          if (v !== version) {
            version = v;
            own = LauncherKit!.getCalls().find((c) => c.state === 'ringing') ?? null;
          }
          const other = !own && LauncherKit!.getPhoneCallStatus?.()?.state === 'ringing';
          setRinging((prev) => {
            const next: Ringing | null = own ? { kind: 'own', call: own } : other ? { kind: 'other' } : null;
            if (prev?.kind === next?.kind && (prev?.kind !== 'own' || (next?.kind === 'own' && prev.call.id === next.call.id && prev.call.name === next.call.name)))
              return prev;
            return next;
          });
        }
      } catch {
        // The call service is between states: try again next tick.
      }
      timer = setTimeout(check, 700);
    };
    check();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [enabled]);
  return ringing;
}

function Pulse({ color, size }: { color: string; size: number }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [t]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          borderRadius: size,
          backgroundColor: color,
          opacity: t.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
          transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) }],
        },
      ]}
    />
  );
}

/**
 * The incoming call over the theme's lock screen, so a call is never hidden behind it: who is calling, and
 * Decline and Answer. Answering opens the call screen on top of the lock.
 */
export function IncomingCallCard({ ringing }: { ringing: Ringing }) {
  const own = ringing.kind === 'own' ? ringing.call : null;
  const name = own ? own.name || own.number || 'Unknown' : 'Incoming call';
  const [from, to] = avatarColors(name);
  const answer = () => {
    if (!own) return;
    LauncherKit?.haptic?.('medium');
    LauncherKit?.answerCall(own.id);
    setTimeout(() => LauncherKit?.openDialer(), 250);
  };
  const decline = () => {
    if (!own) return;
    LauncherKit?.haptic?.('medium');
    LauncherKit?.endCall(own.id);
  };
  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <View style={styles.card} accessibilityLiveRegion="assertive" accessibilityLabel={`Incoming call from ${name}`}>
        <LinearGradient colors={['rgba(40,48,66,0.96)', 'rgba(20,24,34,0.97)']} style={StyleSheet.absoluteFill} />
        <View style={styles.rim} pointerEvents="none" />
        <View style={styles.head}>
          <LinearGradient colors={[from, to]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.avatar}>
            {own ? <Text style={styles.avatarText}>{initials(name)}</Text> : <Ionicons name="call" size={24} color="#fff" />}
          </LinearGradient>
          <View style={styles.flex}>
            <Text style={styles.label}>{own?.name && own.number ? `Incoming call · ${own.number}` : 'Incoming call'}</Text>
            <Text numberOfLines={1} style={styles.name}>
              {name}
            </Text>
          </View>
        </View>
        {own ? (
          <View style={styles.buttons}>
            <View style={styles.buttonCell}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Decline"
                onPress={decline}
                style={({ pressed }) => [styles.round, styles.decline, pressed && styles.pressed]}
              >
                <Ionicons name="call" size={28} color="#fff" style={styles.hangup} />
              </Pressable>
              <Text style={styles.buttonText}>Decline</Text>
            </View>
            <View style={styles.buttonCell}>
              <View>
                <Pulse color="#30D158" size={66} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Answer"
                  onPress={answer}
                  style={({ pressed }) => [styles.round, styles.answer, pressed && styles.pressed]}
                >
                  <Ionicons name="call" size={28} color="#fff" />
                </Pressable>
              </View>
              <Text style={styles.buttonText}>Answer</Text>
            </View>
          </View>
        ) : (
          <Text style={styles.otherText}>Swipe up to answer in your phone app</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'center', paddingHorizontal: 16, zIndex: 50, elevation: 50 },
  card: { borderRadius: 30, overflow: 'hidden', padding: 20, gap: 22, boxShadow: '0px 14px 40px rgba(0,0,0,0.5)' },
  rim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 30, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontSize: 21, fontWeight: '700' },
  flex: { flex: 1, minWidth: 0 },
  label: { color: 'rgba(255,255,255,0.7)', fontSize: 13, fontWeight: '600' },
  name: { color: '#fff', fontSize: 26, fontWeight: '600', marginTop: 2 },
  buttons: { flexDirection: 'row', justifyContent: 'space-around' },
  buttonCell: { alignItems: 'center', gap: 8 },
  round: { width: 66, height: 66, borderRadius: 33, alignItems: 'center', justifyContent: 'center' },
  decline: { backgroundColor: '#FF3B30' },
  answer: { backgroundColor: '#30D158' },
  hangup: { transform: [{ rotate: '135deg' }] },
  buttonText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  otherText: { color: 'rgba(255,255,255,0.8)', fontSize: 14, textAlign: 'center' },
  pressed: { opacity: 0.8, transform: [{ scale: 0.94 }] },
});
