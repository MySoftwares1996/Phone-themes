import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { View } from 'react-native';

import { LauncherKit } from '../../../modules/launcher-kit';
import { controlCenter } from '../../controlcenter/native';
import { SoftPressable as Pressable } from '../../design/SoftPressable';
import { Text } from '../../design/systemFont';
import { space } from '../../design/tokens';
import type { useOtaUpdates } from '../../hooks/useOtaUpdates';
import { isLockOn } from '../../lockscreen/config';
import { themed } from '../../pixel/md';
import { setThemeMode, THEME_MODES, themeMode, type ThemeMode } from '../../pixel/scheme';
import { PANEL_BLURS, PANEL_CLEAR_MAX } from '../../settings/homeOptions';
import { useLauncherSettings } from '../../settings/LauncherSettings';
import { ReportSheet } from '../../support/ReportSheet';
import { Slider } from '../Slider';
import { useCharging } from './charging';
import type { SettingsPage } from './search';
import { CARD, DIM, EDGE, FILL, INK, Orb, Orbs, TINTS } from './ui';

const MODE_NAMES: Record<ThemeMode, string> = { light: 'Light', dark: 'Dark', auto: 'Automatic' };
const MODE_ICONS = { light: 'sunny', dark: 'moon', auto: 'contrast' } as const;
const BLUR_NAMES = { light: 'Light', medium: 'Medium', strong: 'Strong' } as const;
const CHECKED = {
  idle: '',
  checking: 'Checking for updates…',
  'up-to-date': 'You have the latest version.',
  downloaded: 'Update downloaded.',
  error: 'Could not check. Are you online?',
};

/** Light, dark or automatic, and beside it how strong the panels' blur is and how see-through they are. */
function Looks() {
  const [mode, setMode] = useState(themeMode);
  const { settings, update } = useLauncherSettings();
  const step = PANEL_BLURS.indexOf(settings.panelBlur);
  const word = (title: string, dark: boolean) => <Text style={[styles.sliderName, dark && styles.onFill]}>{title}</Text>;
  return (
    <View style={styles.looks}>
      <View style={styles.modes}>
        <View style={styles.modeRow}>
          {THEME_MODES.map((m) => (
            <Pressable
              key={m}
              accessibilityRole="button"
              accessibilityLabel={`${MODE_NAMES[m]} colours`}
              accessibilityState={{ selected: mode === m }}
              hitSlop={4}
              onPress={() => {
                setThemeMode(m);
                setMode(m);
              }}
              style={[styles.mode, mode === m && styles.modeOn]}
            >
              <Ionicons name={MODE_ICONS[m]} size={20} color={mode === m ? '#13223A' : INK} />
            </Pressable>
          ))}
        </View>
        <Text style={styles.modeName}>{MODE_NAMES[mode]}</Text>
      </View>
      {controlCenter && (
        <>
          <Slider
            orientation="vertical"
            accessibilityLabel={`Blur behind Control Center and Notifications, ${BLUR_NAMES[settings.panelBlur]}`}
            value={(step + 1) / PANEL_BLURS.length}
            onChange={(v) => {
              const panelBlur = PANEL_BLURS[Math.min(PANEL_BLURS.length - 1, Math.floor(v * PANEL_BLURS.length))];
              if (panelBlur !== settings.panelBlur) update({ panelBlur });
            }}
            icon={() => word('Blur', true)}
            trackColor={FILL}
            fillColor="#E8FBFF"
            style={styles.slider}
          />
          <Slider
            orientation="vertical"
            accessibilityLabel="See-through panels"
            value={settings.panelClear / PANEL_CLEAR_MAX}
            onChange={(v) => update({ panelClear: Math.round(v * PANEL_CLEAR_MAX * 100) / 100 })}
            icon={(shown) => word('Clear', shown > 0.3)}
            trackColor={FILL}
            fillColor="#E8FBFF"
            style={styles.slider}
          />
        </>
      )}
    </View>
  );
}

/** Settings' first page: everything on one board, as the Control Center lays out its switches. */
export function Board({
  updates,
  needed,
  saved,
  onOpen,
  onAddWidgets,
}: {
  updates: ReturnType<typeof useOtaUpdates>;
  /** Things Phone check still wants. */
  needed: number;
  /** When a copy was last saved, in words. */
  saved: string;
  onOpen: (page: SettingsPage) => void;
  onAddWidgets: () => void;
}) {
  const charging = useCharging();
  const [report, setReport] = useState(false);
  const lock = !!LauncherKit?.supportsLockScreen?.();
  const needs = charging.animation?.needs || charging.reminder?.needs;
  const checked = updates.manual && updates.manual !== 'idle' ? CHECKED[updates.manual] : '';
  const pill = (label: string, name: string, onPress: () => void, lit = false) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.pill, lit && styles.pillLit]}>
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.pillText}>{name}</Text>
    </Pressable>
  );
  return (
    <View style={styles.board}>
      <Looks />
      <Orbs>
        <Orb label="Themes" icon="color-palette" onPress={() => onOpen('themes')} />
        <Orb label="Home screen" name="Home" icon="home" onPress={() => onOpen('home')} />
        {lock && <Orb label="Lock screen" name="Lock" icon="lock-closed" on={isLockOn()} onPress={() => onOpen('lock')} />}
        {controlCenter && <Orb label="Control Center" name="Controls" icon="options" onPress={() => onOpen('control')} />}
        {charging.animation && (
          <Orb toggle label="Charging animation" name="Charging" icon="flash" on={charging.animation.on} tint={charging.animation.needs ? '#FF9F0A' : TINTS.green} onPress={charging.animation.press} />
        )}
        {charging.reminder && (
          <Orb toggle label="Remind me at 80%" name="80% note" icon="battery-half" on={charging.reminder.on} tint={charging.reminder.needs ? '#FF9F0A' : TINTS.green} onPress={charging.reminder.press} />
        )}
        <Orb label="Add widgets" name="Widgets" icon="add" onPress={onAddWidgets} />
        <Orb label="Phone check" name={needed ? `${needed} to fix` : 'All good'} icon={needed ? 'alert' : 'checkmark'} on={!!needed} tint={TINTS.orange} onPress={() => onOpen('check')} />
      </Orbs>
      {needs && <Text style={styles.note}>Orange needs one more step: tap it, then turn on “Phone Themes swipe and lock screen” under Accessibility.</Text>}
      <View style={styles.strip}>
        {pill('Save and restore', 'Save', () => onOpen('save'))}
        {updates.supported &&
          (updates.isUpdatePending
            ? pill('Restart to update', 'Restart', updates.apply, true)
            : pill('Check for updates', updates.busy ? 'Checking…' : 'Update', () => !updates.busy && updates.checkNow()))}
        {pill('Version and updates', 'About', () => onOpen('about'))}
        {pill('Report a problem', 'Report', () => setReport(true))}
      </View>
      <Text style={styles.note}>{checked || (saved === 'Not saved' ? 'No copy of your set-up saved yet' : `Set-up saved: ${saved}`)}</Text>
      <ReportSheet visible={report} onClose={() => setReport(false)} />
    </View>
  );
}

const styles = themed(() => ({
  board: { gap: space.lg },
  looks: { flexDirection: 'row', gap: 10, height: 140, padding: 10, borderRadius: 30, borderWidth: 1, borderColor: EDGE, backgroundColor: CARD },
  modes: { flexGrow: 1, minWidth: 148, alignItems: 'center', justifyContent: 'center', gap: space.md, borderRadius: 22, backgroundColor: CARD },
  modeRow: { flexDirection: 'row', gap: 6 },
  mode: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: FILL },
  modeOn: { backgroundColor: '#FFFFFF' },
  modeName: { color: INK, fontSize: 13, fontWeight: '600' },
  slider: { width: 66, height: '100%', borderRadius: 22 },
  sliderName: { color: INK, fontSize: 12, fontWeight: '700' },
  onFill: { color: '#13223A' },
  strip: { flexDirection: 'row', gap: 6, padding: 6, borderRadius: 28, borderWidth: 1, borderColor: EDGE, backgroundColor: CARD },
  pill: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, paddingHorizontal: 4 },
  pillLit: { backgroundColor: TINTS.green },
  pillText: { color: INK, fontSize: 13, fontWeight: '600' },
  note: { color: DIM, fontSize: 12, textAlign: 'center', paddingHorizontal: space.md },
}));
