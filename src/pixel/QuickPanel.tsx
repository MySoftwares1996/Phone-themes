import type { ComponentProps } from 'react';

import { ControlCenter } from '../components/ControlCenter';
import { usePixel } from './md';
import { PixelQuickSettings } from './PixelQuickSettings';

/** The controls panel of the chosen design: Pixel's Quick Settings, or the iPhone-style control centre. */
export function QuickPanel(props: ComponentProps<typeof ControlCenter>) {
  const pixel = usePixel();
  return pixel ? <PixelQuickSettings {...props} /> : <ControlCenter {...props} />;
}
