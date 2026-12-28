import { useEffect, useState, type ReactNode } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';

import { slide } from './slide';

/** How every new page, box and card arrives: it rises a little and fades in. Still, with "Remove animations". */
/** `still`: already there, for one that slides in from the side. */
export function Appear({ style, children, still }: { style?: StyleProp<ViewStyle>; children: ReactNode; still?: boolean }) {
  const [at] = useState(() => new Animated.Value(still ? 1 : 0));
  useEffect(() => slide(at, 1), [at]);
  const translateY = at.interpolate({ inputRange: [0, 1], outputRange: [18, 0] });
  return <Animated.View style={[style, { opacity: at, transform: [{ translateY }] }]}>{children}</Animated.View>;
}
