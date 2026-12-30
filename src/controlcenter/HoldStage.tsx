import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type ReactNode } from 'react';
import { Modal, PanResponder, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Slider } from '../components/Slider';
import { Text } from '../design/systemFont';
import { useHolding } from './HoldPopup';
import { Soft } from './Soft';
import { LIT } from './TileViews';
import type { IconName } from './tiles';

/** On a screen lower than this (one that lies on its side) what stands on the stage goes beside each other. */
const LOW = 520;

/** A press-and-hold screen, as on an iPhone: everything else dimmed, one large control in the middle. */
export function HoldStage({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  useHolding();
  const low = useWindowDimensions().height < LOW;
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={styles.scrim} onPress={onClose} />
      <View style={[styles.stage, low && styles.across]} pointerEvents="box-none">
        {children}
      </View>
    </Modal>
  );
}

export type StageButton = { label: string; icon: IconName; state: string; on: boolean; onPress: () => void };

/** A tall bar to slide, its sign above it and up to three round buttons underneath. */
export function StageBar({ label, icon, value, onChange, onEnd, buttons }: {
  label: string;
  icon: IconName;
  value: number;
  onChange: (v: number) => void;
  onEnd: () => void;
  buttons: StageButton[];
}) {
  const { height } = useWindowDimensions();
  return (
    <>
      <Ionicons name={icon} size={34} color="#FFFFFF" />
      <Slider
        accessibilityLabel={label}
        orientation="vertical"
        value={value}
        onChange={onChange}
        onEnd={onEnd}
        icon={() => null}
        trackColor="rgba(255,255,255,0.3)"
        fillColor={LIT}
        style={[styles.bar, height < LOW && styles.lowBar, { height: Math.round(Math.min(410, height * (height < LOW ? 0.62 : 0.46))) }]}
      />
      <View style={styles.row}>
        {buttons.map((b) => (
          <Soft key={b.label} accessibilityRole="button" accessibilityLabel={b.label} accessibilityState={{ selected: b.on }} accessibilityHint={b.state} onPress={b.onPress} style={styles.button}>
            <View style={[styles.circle, b.on && styles.circleOn]}>
              <Ionicons name={b.icon} size={26} color={b.on ? '#0D2440' : '#FFFFFF'} />
            </View>
            <Text numberOfLines={2} style={styles.name}>{b.label}</Text>
            <Text numberOfLines={2} style={styles.state}>{b.state}</Text>
          </Soft>
        ))}
      </View>
    </>
  );
}

/** How far a finger moves for one step of the torch. */
const STEP = 60;

/**
 * The torch's card: a beam, and above it a line for each strength. Slide up for brighter and down to switch off, or
 * tap a line or the torch itself. `steps` names the strengths, weakest first; one only where the phone has no others.
 */
export function TorchStage({ at, steps, onChange }: {
  /** 0 off, else the strength shining, counted from 1. */
  at: number;
  steps: string[];
  onChange: (step: number) => void;
}) {
  const [now] = useState(() => ({ at, count: steps.length, onChange }));
  useEffect(() => {
    Object.assign(now, { at, count: steps.length, onChange });
  });
  const [pan] = useState(() => {
    let from = 0;
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dy) > 8,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        from = now.at;
      },
      onPanResponderMove: (_, g) => {
        const to = Math.max(0, Math.min(now.count, from + Math.round(-g.dy / STEP)));
        if (to !== now.at) {
          now.at = to;
          now.onChange(to);
        }
      },
    });
  });
  const name = at === 0 ? 'Off' : steps.length > 1 ? steps[at - 1] : 'On';
  const low = useWindowDimensions().height < LOW;
  return (
    <>
      <View {...pan.panHandlers} style={[styles.card, low && styles.lowCard]}>
        {steps.length > 1 &&
          [...steps].reverse().map((step, i) => {
            const level = steps.length - i;
            return (
              <Soft key={step} accessibilityRole="button" accessibilityLabel={step} accessibilityState={{ selected: at === level }} onPress={() => onChange(level)} style={styles.arc}>
                <View style={[styles.line, { width: 70 + level * 44, opacity: at >= level ? 1 : 0.3 }]} />
              </Soft>
            );
          })}
        <LinearGradient pointerEvents="none" colors={['rgba(255,255,255,0.02)', 'rgba(255,255,255,0.75)']} style={[styles.beam, low && styles.lowBeam, { opacity: at ? 0.35 + (0.65 * at) / steps.length : 0 }]} />
        <Soft accessibilityRole="button" accessibilityLabel="Torch" accessibilityState={{ selected: at > 0 }} onPress={() => onChange(at ? 0 : steps.length)}>
          <Ionicons name="flashlight" size={72} color={at ? '#FFFFFF' : 'rgba(255,255,255,0.45)'} />
        </Soft>
      </View>
      <View style={styles.told}>
        <Text style={styles.torchName}>{`Torch · ${name}`}</Text>
        <Text style={styles.state}>{steps.length > 1 ? 'Slide up for brighter, down to switch off' : 'Tap the torch to switch it'}</Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(18,18,40,0.92)' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 26, padding: 16 },
  across: { flexDirection: 'row' },
  bar: { width: 140, borderRadius: 70 },
  lowBar: { width: 104, borderRadius: 52 },
  row: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  button: { width: 104, alignItems: 'center', gap: 4 },
  circle: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' },
  circleOn: { backgroundColor: LIT },
  name: { color: '#FFFFFF', fontSize: 13, fontWeight: '700', textAlign: 'center' },
  state: { color: 'rgba(255,255,255,0.75)', fontSize: 13, textAlign: 'center' },
  card: { width: 290, alignItems: 'center', gap: 8, paddingVertical: 30, borderRadius: 56, backgroundColor: '#07070C' },
  lowCard: { gap: 2, paddingVertical: 14, borderRadius: 40 },
  lowBeam: { height: 40 },
  told: { alignItems: 'center', gap: 26, flexShrink: 1 },
  arc: { alignSelf: 'stretch', alignItems: 'center', minHeight: 30, justifyContent: 'center' },
  line: { height: 6, borderRadius: 3, backgroundColor: '#FFFFFF' },
  beam: { width: 190, height: 110, borderTopLeftRadius: 95, borderTopRightRadius: 95, borderBottomLeftRadius: 30, borderBottomRightRadius: 30 },
  torchName: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
});
