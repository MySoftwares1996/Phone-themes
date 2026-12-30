import { SOFT_SCROLL } from '../design/softScroll';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { PopIn } from '../design/PopIn';
import { useEffect, type ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';

import { Toggle } from '../components/Toggle';
import { Text } from '../design/systemFont';
import { space } from '../design/tokens';
import { COLUMN } from './lying';

/** True while something pressed and held is open: the panel behind it takes no swipes. */
export const holding = { now: false };

export function useHolding() {
  useEffect(() => {
    holding.now = true;
    return () => {
      holding.now = false;
    };
  }, []);
}

/** The dark glass pop-up that opens when something is pressed and held. */
export function HoldPopup({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useHolding();
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={styles.scrim} onPress={onClose} />
      <View style={styles.wrap} pointerEvents="box-none">
        <PopIn style={styles.box}>
          <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>
            {title}
          </Text>
          <ScrollView {...SOFT_SCROLL} style={styles.scroll} contentContainerStyle={styles.body}>
            {children}
          </ScrollView>
        </PopIn>
      </View>
    </Modal>
  );
}

export function PopupSwitch({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={styles.row}>
      <Text style={styles.text}>{label}</Text>
      <Toggle label={label} value={value} onValueChange={onChange} />
    </View>
  );
}

export function PopupLabel({ children }: { children: ReactNode }) {
  return <Text style={styles.label}>{children}</Text>;
}

export function PopupChoices<T extends number>({ options, value, label, onChange }: { options: readonly T[]; value: number; label: (v: T) => string; onChange: (v: T) => void }) {
  return (
    <View style={styles.choices}>
      {options.map((o) => (
        <Pressable
          key={o}
          accessibilityRole="button"
          accessibilityState={{ selected: o === value }}
          onPress={() => onChange(o)}
          style={[styles.choice, o === value && styles.chosen]}
        >
          <Text numberOfLines={1} style={[styles.choiceText, o === value && styles.chosenText]}>
            {label(o)}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function PopupLink({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={styles.link}>
      <Text style={styles.linkText}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.55)' },
  wrap: { flex: 1, justifyContent: 'center', padding: space.xxl },
  box: { width: '100%', maxWidth: COLUMN, alignSelf: 'center', maxHeight: '85%', padding: space.lg, gap: space.md, borderRadius: 28, backgroundColor: '#2B4A61', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
  title: { color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
  scroll: { flexGrow: 0 },
  body: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, minHeight: 44 },
  text: { flex: 1, color: '#FFFFFF', fontSize: 15 },
  label: { color: '#BCD6E8', fontSize: 13 },
  choices: { flexDirection: 'row', gap: 6 },
  choice: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: '#1C3649' },
  chosen: { backgroundColor: '#E8F8FF' },
  choiceText: { color: '#FFFFFF', fontSize: 13 },
  chosenText: { color: '#10283A', fontWeight: '700' },
  link: { minHeight: 40, justifyContent: 'center' },
  linkText: { color: '#8FD0FF', fontSize: 14, fontWeight: '600' },
});
