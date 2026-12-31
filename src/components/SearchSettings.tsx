import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState, type ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { flip, openControl, standing } from '../controlcenter/flip';
import { controlCenter, type PhoneState } from '../controlcenter/native';
import { usePhoneState } from '../controlcenter/phoneState';
import { CONTROLS, offered, type Control } from '../controlcenter/tiles';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';
import { ALSO, meant, MOST_PAGES, MOST_SWITCHES } from '../searchSettings';
import type { SettingsPage } from './help/nav';
import { ownSettings, type OwnSetting } from './help/search';
import { found } from './searchLook';
import { ToggleFace } from './Toggle';

type Found = { controls: Control[]; pages: OwnSetting[] };

/** The phone's own switches and pages, and this app's, that are meant by what was typed. `busy`: apps or people were found. */
export function settingsFor(query: string, busy: boolean): Found {
  const own = controlCenter ? CONTROLS.filter((c) => c.kind !== 'action' && offered(c.id)) : [];
  return {
    controls: meant(own, query, (c) => c.name, (c) => ALSO[c.id] ?? '', busy).slice(0, MOST_SWITCHES),
    pages: meant(ownSettings(), query, (e) => e.title, (e) => e.words, busy).slice(0, MOST_PAGES),
  };
}

/** Android needs a moment for what it lets no app switch: until then the switch shows what was asked of it. */
const HOPED_MS = 6000;

const ON = (on: boolean) => (on ? 'On' : 'Off');
/** What it is joined to, for those that join something. */
function about(id: string, on: boolean, state: PhoneState) {
  const name = id === 'wifi' ? state.wifiName : id === 'bluetooth' ? state.bluetoothName : id === 'mobileData' ? state.operator : null;
  return on && name ? `On · ${name}` : ON(on);
}

function Line({ icon, tint, title, note, first, on, onPress }: {
  icon: ComponentProps<typeof Ionicons>['name'];
  tint: string;
  title: string;
  note?: string;
  first: boolean;
  /** A switch; without it the row leads to a page. */
  on?: boolean;
  onPress: () => void;
}) {
  const isSwitch = on !== undefined;
  return (
    <Pressable
      accessibilityRole={isSwitch ? 'switch' : 'button'}
      accessibilityLabel={title}
      accessibilityState={isSwitch ? { checked: on } : undefined}
      onPress={onPress}
      style={({ pressed }) => [found.row, !first && found.next, pressed && found.pressed]}
    >
      <View style={[styles.sign, { backgroundColor: tint }]}>
        <Ionicons name={icon} size={21} color="#FFFFFF" />
      </View>
      <View style={found.words}>
        <Text numberOfLines={1} style={found.name}>{title}</Text>
        {!!note && <Text numberOfLines={1} style={found.about}>{note}</Text>}
      </View>
      {isSwitch ? <ToggleFace value={on} /> : <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.55)" />}
    </Pressable>
  );
}

function PhoneControls({ controls, onOpened }: { controls: Control[]; onOpened: () => void }) {
  const state = usePhoneState();
  const [hoped, setHoped] = useState<{ id: string; on: boolean } | null>(null);
  useEffect(() => {
    if (!hoped) return;
    const timer = setTimeout(() => setHoped(null), HOPED_MS);
    return () => clearTimeout(timer);
  }, [hoped]);
  if (!state) return null;
  return controls.map((c, i) => {
    const is = standing(c.id, state);
    const on = hoped?.id === c.id ? hoped.on : is;
    const look = { icon: c.icon, tint: c.color, title: c.name, first: i === 0 };
    if (on === null) return <Line key={c.id} {...look} note="Phone settings" onPress={() => openControl(c.id) && onOpened()} />;
    return <Line key={c.id} {...look} note={about(c.id, on, state)} on={on} onPress={() => flip(c.id, { ...state, [c.id]: on }) && setHoped({ id: c.id, on: !on })} />;
  });
}

/** The settings found: a switch is switched here, the rest leads to its page. */
export function SettingsHits({ controls, pages, onOpened, onPage }: Found & { onOpened: () => void; onPage: (page: SettingsPage) => void }) {
  return (
    <View style={found.card}>
      <Text style={found.heading}>Settings</Text>
      {controls.length > 0 && <PhoneControls controls={controls} onOpened={onOpened} />}
      {pages.map((e, i) => (
        <Line key={e.title} icon={e.icon} tint={e.tint} title={e.title} note={e.where ?? 'Phone Themes'} first={i === 0 && !controls.length} onPress={() => onPage(e.page)} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  sign: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
