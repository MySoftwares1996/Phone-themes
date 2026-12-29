import { useEffect } from 'react';
import { BackHandler } from 'react-native';

import { useLatest } from '../hooks/useLatest';
import { controlCenter } from './native';

/** How many have a step to go back; the last to come goes first. */
const steps = { now: 0 };

/** While `active`, Back runs `back` instead of closing the panel at once. */
export function useStepBack(active: boolean, back: () => void) {
  const newest = useLatest(back);
  useEffect(() => {
    if (!active) return;
    steps.now += 1;
    controlCenter?.setPanelBack?.(true);
    const sub = BackHandler.addEventListener('hardwareBackPress', () => (newest(), true));
    return () => {
      sub.remove();
      steps.now -= 1;
      controlCenter?.setPanelBack?.(steps.now > 0);
    };
  }, [active, newest]);
}
