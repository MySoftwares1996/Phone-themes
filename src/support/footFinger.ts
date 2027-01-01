import { Platform } from 'react-native';

import { tune } from './tune';

/**
 * A finger that goes up from the foot and that the phone keeps for itself was heard by the theme's access alone until it was lifted
 * (`HomeEdge.listen`). From Android 15 on Android keeps the fingers of every "device" apart: it never heard the end of that one, so
 * the next touch went to the phone's launcher instead of the screen, and a tap on a card of the recent apps did nothing (1 Jan).
 * There the phone follows the finger to its end now; what it shows lies under the theme's cover all the same.
 */
export const leaveFinger = () => tune({ listen: Platform.OS === 'android' && Number(Platform.Version) >= 35 ? false : undefined });
