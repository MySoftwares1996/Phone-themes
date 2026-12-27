import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { LauncherKit } from '../../../modules/launcher-kit';
import { controlCenter } from '../../controlcenter/native';
import { SoftPressable as Pressable } from '../../design/SoftPressable';
import { TextInput } from '../../design/systemFont';
import { themed } from '../../pixel/md';
import { Card, CARD, DIM, INK, Row, TINTS } from './ui';

export type SettingsPage = 'home' | 'lock' | 'themes' | 'check' | 'about' | 'save' | 'control' | 'alerts' | 'history' | 'reminders';

type Entry = { title: string; words: string; page: SettingsPage | null; icon: ComponentProps<typeof Ionicons>['name'] };

/** What Settings holds and the words a person might type for it. `null` is the first page. */
const ENTRIES: Entry[] = [
  { title: 'Appearance', words: 'light dark automatic mode see-through glass clear transparent', page: null, icon: 'contrast' },
  { title: 'Themes', words: 'colours colors wallpaper photo background style', page: 'themes', icon: 'color-palette' },
  { title: 'Home screen', words: 'icons grid dock widgets search bar font hidden apps drawer library work', page: 'home', icon: 'home' },
  { title: 'Charging animation', words: 'charging charge battery plug', page: null, icon: 'battery-charging' },
  { title: 'Lock screen', words: 'clock font colour color wallpaper shuffle notifications torch camera emergency', page: 'lock', icon: 'lock-closed' },
  { title: 'Control Center', words: 'switches rules volume', page: 'control', icon: 'options' },
  { title: 'Notification options', words: 'large time stack hide message words muted apps', page: 'alerts', icon: 'notifications' },
  { title: 'Notification history', words: 'past old notifications', page: 'history', icon: 'time' },
  { title: 'Reminders', words: 'remind reminder alarm', page: 'reminders', icon: 'alarm' },
  { title: 'Bank mode', words: 'banking bank accessibility security', page: null, icon: 'business' },
  { title: 'Swipe from the top', words: 'swipe top gesture anywhere', page: null, icon: 'arrow-down' },
  { title: 'Switch parts on or off', words: 'disable enable notification control center app drawer dialer', page: null, icon: 'power' },
  { title: 'Phone check', words: 'permissions battery default accessibility access fix', page: 'check', icon: 'checkmark' },
  { title: 'Save and restore', words: 'backup copy export import', page: 'save', icon: 'save' },
  { title: 'Version and updates', words: 'about update restart', page: 'about', icon: 'layers' },
];

/** What this phone and build have; a page that is not there is not offered. */
type Has = { lock: boolean; control: boolean; charging?: boolean };
const ALL: Has = { lock: true, control: true, charging: true };

/** The entries whose name or words hold every word typed. */
export function findSettings(query: string, has: Has = ALL): Entry[] {
  const typed = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!typed.length) return [];
  return ENTRIES.filter(
    (e) =>
      (e.page !== 'lock' || has.lock) &&
      (has.control || !['control', 'alerts', 'history', 'reminders'].includes(e.page ?? '')) &&
      (e.title !== 'Charging animation' || has.charging !== false) &&
      typed.every((w) => `${e.title} ${e.words}`.toLowerCase().includes(w)),
  );
}

export function SettingsSearch({ query, onChange }: { query: string; onChange: (query: string) => void }) {
  return (
    <View style={styles.box}>
      <Ionicons name="search" size={18} color={DIM} />
      <TextInput
        accessibilityLabel="Search settings"
        placeholder="Search settings"
        placeholderTextColor={DIM}
        value={query}
        onChangeText={onChange}
        autoCorrect={false}
        returnKeyType="search"
        style={styles.input}
      />
      {!!query && (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} onPress={() => onChange('')}>
          <Ionicons name="close-circle" size={18} color={DIM} />
        </Pressable>
      )}
    </View>
  );
}

export function SettingsFound({ query, onOpen }: { query: string; onOpen: (page: SettingsPage | null) => void }) {
  const found = findSettings(query, {
    lock: !!LauncherKit?.supportsLockScreen?.(),
    control: !!controlCenter,
    charging: !!LauncherKit?.supportsChargingAnimation?.(),
  });
  return (
    <Card icons>
      {found.length ? (
        found.map((e) => <Row key={e.title} title={e.title} icon={e.icon} tint={TINTS.blue} onPress={() => onOpen(e.page)} chevron />)
      ) : (
        <Row title="Nothing found" />
      )}
    </Card>
  );
}

const styles = themed(() => StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: CARD, borderRadius: 16, paddingHorizontal: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  input: { flex: 1, color: INK, fontSize: 16, paddingVertical: 11 },
}));
