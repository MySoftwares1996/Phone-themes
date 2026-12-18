import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { md, useLightScheme } from '../pixel/md';

/**
 * A flat tonal surface, as on Pixel's Quick Settings. `tone` "white" is the lit state (the primary colour);
 * "green" is the tinted "on" state some toggles use; "dim" is a quiet surface.
 */
export function Frost({
  radius,
  tone = 'smoke',
  style,
  children,
}: {
  radius: number;
  tone?: 'smoke' | 'white' | 'green' | 'dim';
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  useLightScheme(); // redraw when the light or dark scheme changes
  const bg =
    tone === 'white' ? md.primary : tone === 'green' ? md.primaryContainer : tone === 'dim' ? md.surfaceContainer : md.surfaceContainerHighest;
  return <View style={[{ borderRadius: radius, overflow: 'hidden', backgroundColor: bg }, style]}>{children}</View>;
}
