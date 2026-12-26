import { LayoutAnimation } from 'react-native';

import { reduceMotion } from './motionPrefs';
import { motion } from './tokens';

/** Call just before a change that moves things: what stays glides to its new place, what comes or goes fades. */
export function ease() {
  if (reduceMotion()) return;
  LayoutAnimation.configureNext?.(LayoutAnimation.create(motion.base, 'easeInEaseOut', 'opacity'));
}
