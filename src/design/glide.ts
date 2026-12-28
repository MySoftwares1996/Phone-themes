import { Easing } from 'react-native';

import { motion } from './tokens';

/** The one curve everything moves on: it sets off quickly and settles slowly. */
export const glide = Easing.bezier?.(...motion.curve);
