import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { md, mdDark, useLightScheme } from '../pixel/md';

/**
 * A flat Material surface (Pixel): no sheen or rim. A tinted (active) pane is the primary container.
 * Put it over the wallpaper or a sheet.
 */
export function Glass({
  radius,
  tint,
  intensity = 1,
  style,
  children,
  themed,
}: {
  radius: number;
  tint?: string;
  /** 0..1.5: how frosted (opaque) the pane looks. */
  intensity?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  /** Follow the light or dark scheme (for screens whose text follows it too). Otherwise always dark, as it
   * sits on the wallpaper with white text. */
  themed?: boolean;
}) {
  useLightScheme(); // redraw when the light or dark scheme changes
  const c = themed ? md : mdDark;
  return (
    <View
      style={[
        { borderRadius: radius, overflow: 'hidden', backgroundColor: tint ? c.primaryContainer : intensity < 0.6 ? c.surfaceContainer : c.surfaceContainerHigh },
        style,
      ]}
    >
      {children}
    </View>
  );
}
