import { useEffect } from 'react';
import { BackHandler } from 'react-native';

import { useLatest } from '../hooks/useLatest';
import { controlCenter } from './native';

/** How many have a step to go back; the last to come goes first. */
export const steps = { now: 0 };

/** While `active`, Back runs `back` instead of closing the panel at once. [name] is said in the log when it takes a Back. */
export function useStepBack(active: boolean, back: () => void, name = 'a step') {
  const newest = useLatest(back);
  useEffect(() => {
    if (!active) return;
    steps.now += 1;
    controlCenter?.setPanelBack?.(true);
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      console.log(`Back: taken by ${name} of the centre (${steps.now} with a step)`);
      newest();
      // Said again: a Back nobody does anything about lets the next one close the panel.
      controlCenter?.setPanelBack?.(true);
      return true;
    });
    return () => {
      sub.remove();
      steps.now -= 1;
      controlCenter?.setPanelBack?.(steps.now > 0);
    };
  }, [active, newest, name]);
}
