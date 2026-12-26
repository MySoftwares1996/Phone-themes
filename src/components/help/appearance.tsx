import { useState } from 'react';
import { View } from 'react-native';

import { setThemeMode, THEME_MODES, themeMode, type ThemeMode } from '../../pixel/scheme';
import { Segmented } from '../Segmented';
import { Card, Heading } from './ui';

const NAMES: Record<ThemeMode, string> = { light: 'Light', dark: 'Dark', auto: 'Automatic' };

/** Light, dark, or as the phone's own dark theme is. */
export function Appearance() {
  const [mode, setMode] = useState(themeMode);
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
      </Card>
    </>
  );
}
