import { BlurView } from 'expo-blur';
import { useEffect, useState, type ComponentProps } from 'react';

/**
 * Frosted glass: what lies behind it, blurred. On Android expo-blur learns what that is only once it is drawn, and begins
 * then without any strength: all behind it stayed as sharp as before. So the strength is said once more a moment later.
 */
export function Frost({ intensity = 50, ...rest }: ComponentProps<typeof BlurView>) {
  const [told, setTold] = useState(false);
  useEffect(() => {
    const next = requestAnimationFrame(() => setTold(true));
    return () => cancelAnimationFrame(next);
  }, []);
  return <BlurView {...rest} intensity={told ? intensity : Math.max(0, intensity - 1)} />;
}
