import { useEffect } from 'react';
import { BackHandler } from 'react-native';

import { controlCenter } from './native';

/** While `active`, Back runs `back` instead of closing the panel. */
export function useStepBack(active: boolean, back: () => void) {
  useEffect(() => {
    if (!active) return;
    controlCenter?.setPanelBack?.(true);
    const sub = BackHandler.addEventListener('hardwareBackPress', () => (back(), true));
    return () => {
      sub.remove();
      controlCenter?.setPanelBack?.(false);
    };
  }, [active, back]);
}
