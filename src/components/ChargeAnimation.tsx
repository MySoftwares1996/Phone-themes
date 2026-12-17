import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Animated, AppState, StyleSheet, Text, View } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { every, onStatusChanged } from '../hooks/changeEvents';
import { haptic } from '../haptics';

const SHOW_MS = 2300;

function readCharge(): { level: number; charging: boolean } | null {
  try {
    const s = LauncherKit?.getControlStatus?.();
    return s && typeof s.batteryLevel === 'number' ? { level: s.batteryLevel, charging: !!s.charging } : null;
  } catch {
    return null;
  }
}

/** Watches for the charger going in (not already in when the screen opened). */
class ChargeWatch {
  private was: boolean | null = null;
  /** The battery level when the charger has just gone in, else null. */
  check(): number | null {
    const now = readCharge();
    if (!now) return null;
    const started = this.was === false && now.charging;
    this.was = now.charging;
    return started ? now.level : null;
  }
  forget() {
    this.was = null;
  }
}

/**
 * The battery level for about two seconds after the charger goes in, else null. Newer builds say the moment the
 * charger is connected; older ones are checked every few seconds while the screen is in use.
 */
export function useChargeStart(enabled: boolean): number | null {
  const [level, setLevel] = useState<number | null>(null);
  const [watch] = useState(() => new ChargeWatch());
  useEffect(() => {
    if (!enabled) return;
    watch.check();
    const look = () => {
      if (AppState.currentState !== 'active') return;
      const l = watch.check();
      if (l != null) {
        haptic('medium');
        setLevel(l);
      }
    };
    const off = onStatusChanged(look);
    const id = setInterval(look, every(4000, 30000));
    // Plugged in while away: no animation for that on coming back, only for the next time.
    const sub = AppState.addEventListener('change', (s) => (s === 'active' ? watch.check() : watch.forget()));
    return () => {
      off();
      clearInterval(id);
      sub.remove();
    };
  }, [enabled, watch]);
  useEffect(() => {
    if (level == null) return;
    const t = setTimeout(() => setLevel(null), SHOW_MS);
    return () => clearTimeout(t);
  }, [level]);
  return level;
}

/**
 * A glass orb that fills with green (orange when low) up to the battery level, with a ring pulsing out, the bolt
 * and the percentage. About two seconds, then it fades. Touches pass straight through.
 */
export function ChargeAnimation({ level }: { level: number }) {
  const [fill] = useState(() => new Animated.Value(0));
  const [fade] = useState(() => new Animated.Value(0));
  const [pulse] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.spring(fill, { toValue: 1, useNativeDriver: true, speed: 4, bounciness: 6 }),
      Animated.timing(pulse, { toValue: 1, duration: 1300, useNativeDriver: true }),
    ]).start();
    const t = setTimeout(() => Animated.timing(fade, { toValue: 0, duration: 320, useNativeDriver: true }).start(), SHOW_MS - 400);
    return () => clearTimeout(t);
  }, [fade, fill, pulse]);
  const size = 156;
  const h = size * (Math.max(6, Math.min(100, level)) / 100);
  const color = level > 20 ? '#30D158' : '#FF9F0A';
  return (
    <Animated.View pointerEvents="none" style={[styles.wrap, { opacity: fade }]}>
      <Animated.View
        style={[
          styles.pulse,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderColor: color,
            opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.8, 0] }),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7] }) }],
          },
        ]}
      />
      <View style={[styles.orb, { width: size, height: size, borderRadius: size / 2, boxShadow: `0px 0px 40px ${color}88` }]}>
        <Animated.View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: h,
            backgroundColor: color,
            opacity: 0.88,
            transform: [{ translateY: fill.interpolate({ inputRange: [0, 1], outputRange: [h, 0] }) }],
          }}
        >
          {/* The liquid's bright surface. */}
          <View style={styles.surface} />
        </Animated.View>
        <Ionicons name="flash" size={30} color="#fff" style={styles.shadow} />
        <Text style={[styles.text, styles.shadow]}>{level}%</Text>
        <Text style={[styles.sub, styles.shadow]}>Charging</Text>
      </View>
    </Animated.View>
  );
}

/** The animation wherever a screen wants it: shown when the charger goes in. */
export function ChargeOnPlugIn({ enabled }: { enabled: boolean }) {
  const level = useChargeStart(enabled);
  return level != null ? <ChargeAnimation level={level} /> : null;
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
    zIndex: 1000,
    elevation: 1000,
  },
  pulse: { position: 'absolute', borderWidth: 3 },
  orb: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.55)',
  },
  surface: { height: 3, backgroundColor: 'rgba(255,255,255,0.6)' },
  text: { color: '#fff', fontSize: 32, fontWeight: '800' },
  sub: { color: 'rgba(255,255,255,0.9)', fontSize: 12, fontWeight: '600', marginTop: 1 },
  shadow: { textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 4 },
});
