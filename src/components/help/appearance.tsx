import { useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { setThemeMode, THEME_MODES, themeMode, type ThemeMode } from '../../pixel/scheme';
import { controlCenter } from '../../controlcenter/native';
import { Text } from '../../design/systemFont';
import { PANEL_BLURS, PANEL_CLEAR_MAX } from '../../settings/homeOptions';
import { useLauncherSettings } from '../../settings/LauncherSettings';
import { Segmented } from '../Segmented';
import { Slider } from '../Slider';
import { ACCENT, Card, DIM, FILL, Heading, INK } from './ui';

const NAMES: Record<ThemeMode, string> = { light: 'Light', dark: 'Dark', auto: 'Automatic' };
const BLUR_NAMES = { light: 'Light', medium: 'Medium', strong: 'Strong' } as const;

/** Light, dark, or as the phone's own dark theme is. */
export function Appearance() {
  const [mode, setMode] = useState(themeMode);
  const { settings, update } = useLauncherSettings();
  return (
    <>
      <Heading>Appearance</Heading>
      <Card>
        <View style={{ paddingVertical: 10 }}>
          <Segmented
            options={THEME_MODES}
            value={mode}
            label={(m) => NAMES[m]}
            onChange={(next) => {
              setThemeMode(next);
              setMode(next);
            }}
          />
        </View>
        {controlCenter && (
          <View style={{ paddingVertical: 10, gap: 8 }}>
            <Text style={{ color: DIM, fontSize: 13 }}>Blur behind Control Center and Notifications</Text>
            <Segmented options={PANEL_BLURS} value={settings.panelBlur} label={(b) => BLUR_NAMES[b]} onChange={(panelBlur) => update({ panelBlur })} />
            <Text style={{ color: DIM, fontSize: 13 }}>See-through Control Center and Notifications</Text>
            <Slider
              accessibilityLabel="See-through panels"
              value={settings.panelClear / PANEL_CLEAR_MAX}
              onChange={(v) => update({ panelClear: Math.round(v * PANEL_CLEAR_MAX * 100) / 100 })}
              icon={(shown) => <Ionicons name="water" size={18} color={shown > 0.12 ? '#FFFFFF' : DIM} />}
              trackColor={FILL}
              fillColor={ACCENT}
              style={{ height: 40, borderRadius: 20 }}
              showValue
              valueColor={INK}
            />
          </View>
        )}
      </Card>
    </>
  );
}
